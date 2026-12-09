import * as O from "fp-ts/lib/Option.js";
import { consume, fromPull } from "./internalProtocol.js";

/**
 * A first-in, first-out queue whose `shift` takes constant time.
 *
 * @internal
 */
export class Queue<A> {
  private items: Array<A | undefined> = [];
  private head = 0;

  get length(): number {
    return this.items.length - this.head;
  }

  push(a: A): void {
    this.items.push(a);
  }

  /** The oldest item. Call only when `length > 0`. */
  peek(): A {
    return this.items[this.head] as A;
  }

  /** Takes the oldest item. Call only when `length > 0`. */
  shift(): A {
    const a = this.items[this.head] as A;
    // let the item go
    this.items[this.head] = undefined;
    this.head++;
    if (this.head === this.items.length) {
      this.items = [];
      this.head = 0;
    } else if (this.head >= 1024 && this.head * 2 >= this.items.length) {
      this.items = this.items.slice(this.head);
      this.head = 0;
    }
    return a;
  }
}

/**
 * Where an element goes: to the first half, the second, both or neither.
 *
 * @internal
 */
export type Route<B, C> = readonly [O.Option<B>, O.Option<C>];

interface Waiting<X> {
  // the order the pull started in, across both halves
  order: number;
  resolve: (x: O.Option<X>) => void;
  reject: (error: unknown) => void;
}

interface Half<X> {
  // elements read before a pull of this half asked for them
  buffer: Queue<X>;
  // pulls of this half waiting for an element, oldest first
  waiting: Queue<Waiting<X>>;
}

/**
 * Splits one read of `fa` into two iterables. Each element goes where `route`
 * sends it; the index is the order its read started in.
 *
 * A pull on either half takes the half's oldest buffered element, or waits
 * while reads of `fa` run, one for every waiting pull: an element for the
 * other half is buffered for it, and the reads go on. A half ends only when
 * `fa` has ended and no read is in flight, since a read still in flight can
 * bring it an element. An error from `fa` or `route` rejects the oldest
 * waiting pull of either half, or the next pull to come, and the halves go
 * on.
 *
 * A half that is read far ahead of the other, or the other never read,
 * buffers the other's elements.
 *
 * @internal
 */
export function splitAsync<A, B, C>(
  fa: AsyncIterable<A>,
  route: (i: number, a: A) => Route<B, C>,
): readonly [AsyncIterable<B>, AsyncIterable<C>] {
  const pull = consume(fa);
  const first: Half<B> = { buffer: new Queue(), waiting: new Queue() };
  const second: Half<C> = { buffer: new Queue(), waiting: new Queue() };
  // errors no pull has been told about yet
  const errors = new Queue<unknown>();
  let started = 0;
  let pulls = 0;
  let reading = 0;
  let isDone = false;

  function read() {
    reading++;
    // the element's position in `fa`: this read starts now
    const i = started++;
    pull().then(
      (maybeA) => {
        reading--;
        if (O.isNone(maybeA)) {
          isDone = true;
        } else {
          try {
            const [b, c] = route(i, maybeA.value);
            if (O.isSome(b)) {
              first.buffer.push(b.value);
            }
            if (O.isSome(c)) {
              second.buffer.push(c.value);
            }
          } catch (error: unknown) {
            errors.push(error);
          }
        }
        settle();
      },
      (error: unknown) => {
        reading--;
        errors.push(error);
        settle();
      },
    );
  }

  function oldestWaiting(): Queue<Waiting<B>> | Queue<Waiting<C>> | undefined {
    if (first.waiting.length === 0) {
      return second.waiting.length === 0 ? undefined : second.waiting;
    }
    if (second.waiting.length === 0) {
      return first.waiting;
    }
    return first.waiting.peek().order < second.waiting.peek().order
      ? first.waiting
      : second.waiting;
  }

  function deliver<X>(half: Half<X>) {
    while (half.buffer.length > 0 && half.waiting.length > 0) {
      half.waiting.shift().resolve(O.some(half.buffer.shift()));
    }
  }

  function settle() {
    for (;;) {
      const waiting = errors.length > 0 ? oldestWaiting() : undefined;
      if (waiting === undefined) {
        break;
      }
      waiting.shift().reject(errors.shift());
    }

    deliver(first);
    deliver(second);

    if (isDone) {
      if (reading === 0) {
        // nothing more can come: the waiting pulls find the end
        while (first.waiting.length > 0) {
          first.waiting.shift().resolve(O.none);
        }
        while (second.waiting.length > 0) {
          second.waiting.shift().resolve(O.none);
        }
      }
      return;
    }

    // one read in flight for every waiting pull
    while (reading < first.waiting.length + second.waiting.length) {
      read();
    }
  }

  function half<X>(of: Half<X>): AsyncIterable<X> {
    return fromPull(
      () =>
        new Promise<O.Option<X>>((resolve, reject) => {
          of.waiting.push({ order: pulls++, resolve, reject });
          settle();
        }),
    );
  }

  return [half(first), half(second)];
}

interface SyncRead<A, B, C> {
  iterator: Iterator<A>;
  started: number;
  isDone: boolean;
  first: Queue<B>;
  second: Queue<C>;
  // whether each half has started iterating this read
  joined: [boolean, boolean];
}

/**
 * Splits one iteration of `fa` into two iterables, the way `splitAsync` does.
 *
 * Iterating a half joins the current iteration of `fa` if the half hasn't
 * iterated it yet, and starts a new one if it has, so each half sees every
 * element once per iteration, and iterating both halves once reads `fa`
 * once, even a single-use iterator.
 *
 * @internal
 */
export function splitSync<A, B, C>(
  fa: Iterable<A>,
  route: (i: number, a: A) => Route<B, C>,
): readonly [Iterable<B>, Iterable<C>] {
  let current: SyncRead<A, B, C> | undefined;

  function join(side: 0 | 1): SyncRead<A, B, C> {
    if (current === undefined || current.joined[side]) {
      current = {
        iterator: fa[Symbol.iterator](),
        started: 0,
        isDone: false,
        first: new Queue(),
        second: new Queue(),
        joined: [false, false],
      };
    }
    current.joined[side] = true;
    return current;
  }

  function* iterate<X>(
    read: SyncRead<A, B, C>,
    buffer: Queue<X>,
  ): Generator<X, void> {
    for (;;) {
      if (buffer.length > 0) {
        yield buffer.shift();
        continue;
      }
      if (read.isDone) {
        return;
      }
      const next = read.iterator.next();
      if (next.done === true) {
        read.isDone = true;
        continue;
      }
      const [b, c] = route(read.started++, next.value);
      if (O.isSome(b)) {
        read.first.push(b.value);
      }
      if (O.isSome(c)) {
        read.second.push(c.value);
      }
    }
  }

  return [
    {
      [Symbol.iterator]() {
        const read = join(0);
        return iterate(read, read.first);
      },
    },
    {
      [Symbol.iterator]() {
        const read = join(1);
        return iterate(read, read.second);
      },
    },
  ];
}
