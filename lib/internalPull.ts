import { LazyArg } from "fp-ts/lib/function.js";
import * as O from "fp-ts/lib/Option.js";
import { ReadonlyNonEmptyArray } from "fp-ts/lib/ReadonlyNonEmptyArray.js";
import { consume, fromPull } from "./internalProtocol.js";

/**
 * Pulls a standard async iterator one element per pull. Calls to `next()` are
 * queued, so concurrent pulls never overlap on the iterator, and it is never
 * closed with `return()`. After it ends or throws, every pull gets nothing.
 *
 * @internal
 */
export function fromAsyncIterator<A>(
  open: LazyArg<AsyncIterator<A>>,
): AsyncIterable<A> {
  let iterator: AsyncIterator<A> | undefined;
  let isDone = false;
  // pulls whose read has not finished yet
  let reading = 0;
  // the latest pull's read
  let last: Promise<O.Option<A>> = Promise.resolve(O.none);

  async function read(): Promise<O.Option<A>> {
    try {
      if (isDone) {
        return O.none;
      }

      iterator ??= open();

      try {
        const next = await iterator.next();
        if (next.done === true) {
          isDone = true;
          return O.none;
        }
        return O.some(next.value);
      } catch (error) {
        isDone = true;
        throw error;
      }
    } finally {
      reading--;
    }
  }

  function pull(): Promise<O.Option<A>> {
    // with no read in flight, read now; otherwise once the latest one
    // finishes, whether it fails or not
    reading++;
    const result = reading === 1 ? read() : last.then(read, read);
    last = result;
    return result;
  }

  return fromPull(pull);
}

/**
 * The core of every filtering combinator. Builds an iterable in this
 * library's protocol whose pulls each read `fa` one element at a time until
 * `step` keeps one. Every read takes the next index when it starts, which is
 * the element's position in the source whatever order parallel pulls finish
 * in. When the source ends, the pull yields what `onEnd` returns, if anything.
 *
 * Rejected elements are skipped in a loop, so a long run of them takes
 * constant memory (MM-1150).
 *
 * `step` and `onEnd` may return a `Promise`; plain values skip the `await`.
 *
 * @internal
 */
export function pullFilterMap<A, B>(
  fa: AsyncIterable<A>,
  step: (index: number, a: A) => O.Option<B> | Promise<O.Option<B>>,
  onEnd?: () => O.Option<B> | Promise<O.Option<B>>,
): AsyncIterable<B> {
  // a new consumer: restart the source once, then share it between pulls
  const pull = consume(fa);
  let i = 0;

  return fromPull(async () => {
    for (;;) {
      // the element's position in the source: this read starts now
      const index = i++;
      const maybeA = await pull();

      if (O.isNone(maybeA)) {
        return onEnd ? onEnd() : O.none;
      }

      const result = step(index, maybeA.value);
      const maybeB = result instanceof Promise ? await result : result;
      if (O.isSome(maybeB)) {
        return maybeB;
      }
    }
  });
}

/**
 * A read's outcome as a value, so a read can start before an earlier step is
 * waited for, and its failure waits without being unhandled.
 *
 * @internal
 */
export type Settled<A> =
  | { readonly ok: true; readonly value: A }
  | { readonly ok: false; readonly error: unknown };

/** @internal */
export function settle<A>(promise: Promise<A>): Promise<Settled<A>> {
  return promise.then(
    (value) => ({ ok: true, value }),
    (error: unknown) => ({ ok: false, error }),
  );
}

/**
 * Steps that finish in the order they entered: `enter()` gives a promise that
 * settles once every step entered before has left, and the function that
 * leaves. A step must always leave, or every later one waits forever.
 *
 * @internal
 */
export function inOrder(): () => readonly [Promise<void>, () => void] {
  let previous: Promise<void> = Promise.resolve();

  return () => {
    const before = previous;
    let leave!: () => void;
    previous = new Promise<void>((resolve) => {
      leave = resolve;
    });
    return [before, leave];
  };
}

interface WaitingChunk<A> {
  resolve: (chunk: O.Option<ReadonlyNonEmptyArray<A>>) => void;
  reject: (error: unknown) => void;
}

/**
 * Groups `fa` into chunks of `size` positions: chunk `k` holds positions
 * `k * size` to `k * size + size - 1`, in order, whatever order parallel pulls
 * finish in.
 *
 * Each pull claims the next chunk. Reads of `fa` start in position order, one
 * for every pull waiting for its chunk, so the reads in flight are as many as
 * the pulls. A chunk is given out once every one of its positions before the
 * end is read; the last one can be shorter. An error from a read rejects its
 * chunk's pull, once the rest of the chunk is read.
 *
 * @internal
 */
export function pullChunks<A>(
  fa: AsyncIterable<A>,
  size: number,
): AsyncIterable<ReadonlyNonEmptyArray<A>> {
  const pull = consume(fa);
  // positions read and not yet given out
  const known = new Map<number, Settled<A>>();
  // how many positions before the end each chunk has read
  const counts = new Map<number, number>();
  const waiting = new Map<number, WaitingChunk<A>>();
  let claimed = 0;
  let issued = 0;
  let reading = 0;
  // the position of the end, once a read finds it
  let end = Infinity;

  const chunkOf = (position: number) => Math.floor(position / size);

  function check(k: number) {
    const pending = waiting.get(k);
    if (pending === undefined) {
      return;
    }

    const from = k * size;
    const to = Math.min(from + size, end);
    if (to > from && (counts.get(k) ?? 0) < to - from) {
      return;
    }

    waiting.delete(k);
    counts.delete(k);
    const values: Array<A> = [];
    let failure: { error: unknown } | undefined;
    for (let position = from; position < to; position++) {
      const outcome = known.get(position);
      known.delete(position);
      if (outcome === undefined) {
        // every position before the end is read by now
        continue;
      }
      if (outcome.ok) {
        values.push(outcome.value);
      } else {
        failure ??= { error: outcome.error };
      }
    }

    if (failure !== undefined) {
      pending.reject(failure.error);
    } else {
      pending.resolve(
        values.length > 0
          ? O.some(values as unknown as ReadonlyNonEmptyArray<A>)
          : O.none,
      );
    }
  }

  function record(position: number, outcome: Settled<A>) {
    if (position >= end) {
      return;
    }
    known.set(position, outcome);
    const k = chunkOf(position);
    counts.set(k, (counts.get(k) ?? 0) + 1);
    check(k);
  }

  function didEnd(position: number) {
    if (position >= end) {
      return;
    }
    end = position;
    // only the positions before the end count
    const k = chunkOf(position);
    let count = 0;
    for (let at = k * size; at < position; at++) {
      if (known.has(at)) {
        count++;
      }
    }
    counts.set(k, count);
    [...waiting.keys()].forEach(check);
  }

  function pump() {
    // one read in flight for every waiting pull, within the claimed chunks
    while (reading < waiting.size && issued < end && issued < claimed * size) {
      const position = issued++;
      reading++;
      pull().then(
        (maybeA) => {
          reading--;
          if (O.isNone(maybeA)) {
            didEnd(position);
          } else {
            record(position, { ok: true, value: maybeA.value });
          }
          pump();
        },
        (error: unknown) => {
          reading--;
          record(position, { ok: false, error });
          pump();
        },
      );
    }
  }

  return fromPull(
    () =>
      new Promise<O.Option<ReadonlyNonEmptyArray<A>>>((resolve, reject) => {
        const k = claimed++;
        waiting.set(k, { resolve, reject });
        // a chunk past the end is complete already
        check(k);
        pump();
      }),
  );
}
