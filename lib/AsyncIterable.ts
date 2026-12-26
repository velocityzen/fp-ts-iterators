/**
 * Async streams that can be pulled in parallel, and the folds that run them.
 *
 * In functional jargon, this module provides a monadic interface over
 * `AsyncIterable<A>`.
 *
 * @since 1.0.0
 */
import { Alt1 } from "fp-ts/lib/Alt.js";
import { Alternative1 } from "fp-ts/lib/Alternative.js";
import { Applicative1 } from "fp-ts/lib/Applicative.js";
import {
  Apply1,
  apFirst as apFirst_,
  apS as apS_,
  apSecond as apSecond_,
} from "fp-ts/lib/Apply.js";
import * as chainable from "fp-ts/lib/Chain.js";
import { Compactable1 } from "fp-ts/lib/Compactable.js";
import { Either } from "fp-ts/lib/Either.js";
import { Eq } from "fp-ts/lib/Eq.js";
import { Filterable1 } from "fp-ts/lib/Filterable.js";
import {
  FilterableWithIndex1,
  PredicateWithIndex,
  RefinementWithIndex,
} from "fp-ts/lib/FilterableWithIndex.js";
import { FromIO1 } from "fp-ts/lib/FromIO.js";
import { FromTask1 } from "fp-ts/lib/FromTask.js";
import {
  Functor1,
  bindTo as bindTo_,
  flap as flap_,
  let as let_,
} from "fp-ts/lib/Functor.js";
import { FunctorWithIndex1 } from "fp-ts/lib/FunctorWithIndex.js";
import { IO } from "fp-ts/lib/IO.js";
import { Monad1 } from "fp-ts/lib/Monad.js";
import { MonadIO1 } from "fp-ts/lib/MonadIO.js";
import { MonadTask1 } from "fp-ts/lib/MonadTask.js";
import { Monoid } from "fp-ts/lib/Monoid.js";
import * as O from "fp-ts/lib/Option.js";
import { Pointed1 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import { ReadonlyNonEmptyArray } from "fp-ts/lib/ReadonlyNonEmptyArray.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import { Separated } from "fp-ts/lib/Separated.js";
import * as T from "fp-ts/lib/Task.js";
import { Unfoldable1 } from "fp-ts/lib/Unfoldable.js";
import { Zero1, guard as guard_ } from "fp-ts/lib/Zero.js";
import {
  LazyArg,
  constTrue,
  constant,
  flow,
  identity,
  pipe,
} from "fp-ts/lib/function.js";
import {
  assertLimit,
  getAsyncIteratorNextTask,
  collect,
  foldError,
  reduceInOrderLimited,
  reduceUntilWithIndexLimitedLazy,
} from "./internalReduce.js";
import * as I from "./Iterable.js";
import { consume, fromPull, restartable } from "./internalProtocol.js";
import {
  fromAsyncIterator,
  inOrder,
  pullChunks,
  pullFilterMap,
  settle,
} from "./internalPull.js";
import { Queue, WithRoom, type Readable } from "./internalQueue.js";
import { splitAsync } from "./internalSplit.js";
import {
  asUnit as asUnit_,
  as as as_,
  chunkSize,
  dual,
  tap as tap_,
  toCount,
} from "./internal.js";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export const URI = "AsyncIterable";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export type URI = typeof URI;

declare module "fp-ts/lib/HKT" {
  interface URItoKind<A> {
    readonly [URI]: AsyncIterable<A>;
  }
}

/**
 * Return a `AsyncIterable` with elements initialized with `f(i)`.
 *
 * Iterable stops when f return O.none
 *
 * @category constructors
 * @since 1.0.0
 */
export const makeByWithIndex = <A>(
  f: (i: number) => O.Option<A>,
): AsyncIterable<A> => {
  let i = 0;
  return fromPull(async () => f(i++));
};

/**
 * @category constructors
 * @since 1.0.0
 */
export const makeBy = <A>(f: () => O.Option<A>): AsyncIterable<A> =>
  makeByWithIndex(() => f());

/**
 * Return a `AsyncIterable` with elements initialized with `f(i)`.
 *
 * Iterable stops when f return O.none
 *
 * @category constructors
 * @since 1.0.0
 */
export const makeByTaskWithIndex = <A>(
  f: (i: number) => T.Task<O.Option<A>>,
): AsyncIterable<A> => {
  let i = 0;
  return fromPull(async () => await f(i++)());
};

/**
 * @category constructors
 * @since 1.0.0
 */
export const makeByTask = <A>(f: () => T.Task<O.Option<A>>): AsyncIterable<A> =>
  makeByTaskWithIndex(() => f());

/**
 * @category constructors
 * @since 1.0.0
 */
export const unfold = <A, B>(
  b: B,
  f: (b: B) => O.Option<readonly [A, B]>,
): AsyncIterable<A> => {
  let bb: B = b;
  return fromPull(async () => {
    const mt = f(bb);
    if (O.isNone(mt)) {
      return O.none;
    }

    const [a, next] = mt.value;
    bb = next;
    return O.some(a);
  });
};

/**
 * Builds an `AsyncIterable` by running `f` on a seed until it returns `None`.
 * Steps run one at a time, in pull order, even when pulls start in parallel,
 * and the unfold ends after a step rejects.
 *
 * @category constructors
 * @since 1.0.0
 */
export const unfoldTask = <A, B>(
  b: B,
  f: (b: B) => T.Task<O.Option<readonly [A, B]>>,
): AsyncIterable<A> => {
  // The seed for the next step, or None once the unfold has ended. Every pull
  // chains its step on this, so steps run one at a time in pull order even
  // when pulls start in parallel (MM-1125).
  let seed: Promise<O.Option<B>> = Promise.resolve(O.some(b));

  return fromPull(() => {
    const step = seed.then((maybeB): Promise<O.Option<readonly [A, B]>> =>
      O.isSome(maybeB) ? f(maybeB.value)() : Promise.resolve(O.none),
    );
    seed = step.then(
      O.map(([, next]) => next),
      () => O.none,
    );
    return step.then(O.map(([a]) => a));
  });
};

/**
 * Every consumer built from it (a combinator or a fold) gets its own copy,
 * so one such source can start any number of pipelines.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIterable: <A>(fa: Iterable<A>) => AsyncIterable<A> = (fa) =>
  restartable(() => {
    const iterator = fa[Symbol.iterator]();
    return fromPull(async () => {
      const next = iterator.next();
      return next.done === true ? O.none : O.some(next.value);
    });
  });

/**
 * The `Some` value, or nothing for `None`.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromOption: <A>(fa: O.Option<A>) => AsyncIterable<A> = (fa) =>
  fromIterable(I.fromOption(fa));

/**
 * The `Right` value, or nothing for a `Left`.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromEither: <E, A>(fa: Either<E, A>) => AsyncIterable<A> = (fa) =>
  fromIterable(I.fromEither(fa));

/**
 * Converts a standard async iterable, such as an async generator, a Node
 * stream or another library's iterable, into one this library can pull.
 *
 * The library's own iterables yield one element per `[Symbol.asyncIterator]()`
 * call, so they can be pulled in parallel. A standard one is read through a
 * single iterator instead: its `next()` calls are queued, and it is never
 * closed with `return()`, so stopping early leaves it open. The result can be
 * pulled in parallel and is single-use, like the source.
 *
 * Use it for every async iterable that comes from outside the library.
 *
 * @category conversions
 * @since 1.0.0
 */
export function fromAsyncIterable<A>(fa: AsyncIterable<A>): AsyncIterable<A> {
  return fromAsyncIterator(() => fa[Symbol.asyncIterator]());
}

/**
 * Converts an async generator function into an iterable this library can
 * pull. Every consumer built from it (a combinator or a fold) calls `fa` once
 * and reads that generator to the end, as `fromAsyncIterable` does.
 *
 * @category conversions
 * @since 1.0.0
 */
export function fromAsyncGenerator<A>(
  fa: LazyArg<AsyncGenerator<A>>,
): AsyncIterable<A> {
  return restartable(() => fromAsyncIterator(fa));
}

/**
 * Converts an iterable of this library into a standard async generator, for
 * `for await` and other code outside the library. It pulls one element at a
 * time, in order, and finishes when the source ends.
 *
 * @category conversions
 * @since 1.0.0
 */
export async function* toAsyncGenerator<A>(
  fa: AsyncIterable<A>,
): AsyncGenerator<A> {
  const next = getAsyncIteratorNextTask(fa);

  for (;;) {
    const a = await next();
    if (O.isNone(a)) {
      return;
    }
    yield a.value;
  }
}

/**
 * Every consumer built from it (a combinator or a fold) gets its own copy,
 * so one such source can start any number of pipelines.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromLazyArg: <A>(fa: LazyArg<A>) => AsyncIterable<A> = (fa) =>
  restartable(() => {
    let isDone = false;
    return fromPull(async () => {
      if (isDone) {
        return O.none;
      }
      isDone = true;
      return O.some(fa());
    });
  });

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIO: <A>(fa: IO<A>) => AsyncIterable<A> = fromLazyArg;

/**
 * Every consumer built from it (a combinator or a fold) gets its own copy,
 * so one such source can start any number of pipelines.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromTask: <A>(fa: T.Task<A>) => AsyncIterable<A> = (fa) =>
  restartable(() => {
    let isDone = false;
    return fromPull(async () => {
      if (isDone) {
        return O.none;
      }
      isDone = true;
      return O.some(await fa());
    });
  });

/**
 * Every consumer built from it (a combinator or a fold) gets its own copy,
 * so one such source can start any number of pipelines.
 *
 * @category constructors
 * @since 1.0.0
 */
export const of: Pointed1<URI>["of"] = (a) => fromLazyArg(constant(a));

/**
 * @category instances
 * @since 1.0.0
 */
export const Pointed: Pointed1<URI> = { URI, of };

/**
 * @category mapping
 * @since 1.0.0
 */
export const mapWithIndex =
  <A, B>(f: (i: number, a: A) => B) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const pull = consume(fa);
    let started = 0;
    return fromPull(() => {
      // the element's position in the source: this read starts now
      const i = started++;
      return pull().then((maybeA) =>
        O.isSome(maybeA) ? O.some(f(i, maybeA.value)) : O.none,
      );
    });
  };

/**
 * @category mapping
 * @since 1.0.0
 */
export const map = <A, B>(f: (a: A) => B) => mapWithIndex((_i, a: A) => f(a));

/**
 * @category instances
 * @since 1.0.0
 */
export const Functor: Functor1<URI> = {
  URI,
  map: (fa, f) => map(f)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FunctorWithIndex: FunctorWithIndex1<URI, number> = {
  ...Functor,
  mapWithIndex: (fa, f) => mapWithIndex(f)(fa),
};

/**
 * Maps every value to the specified constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const as: {
  <A>(a: A): <_>(self: AsyncIterable<_>) => AsyncIterable<A>;
  <_, A>(self: AsyncIterable<_>, a: A): AsyncIterable<A>;
} = dual(2, as_(Functor));

/**
 * Maps every value to the void constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const asUnit: <_>(self: AsyncIterable<_>) => AsyncIterable<void> =
  asUnit_(Functor);

/**
 * @category mapping
 * @since 1.0.0
 */
export const flap = flap_(Functor);

// One value per iterator, like every iterable in this library: `f` applied
// to each of `values`, in order. Each pull claims its index before it waits,
// so concurrent pulls never share one.
function applyToEach<A, B>(
  values: LazyArg<Promise<ReadonlyArray<A>>>,
  f: (a: A) => B,
): AsyncIterable<B> {
  let index = 0;
  return fromPull(async () => {
    const i = index++;
    const as = await values();
    return i < as.length ? O.some(f(as[i])) : O.none;
  });
}

/**
 * Applies every function to every value, functions first, like `Array.ap`:
 * the same as `flatMap((f) => map(f)(fa))`. `fa` is read to the end once,
 * when the first function arrives, because every function needs all of its
 * values. Nothing is read from `fa` when there are no functions.
 *
 * @category apply
 * @since 1.0.0
 */
export const ap =
  <A>(fa: AsyncIterable<A>) =>
  <B>(fab: AsyncIterable<(a: A) => B>): AsyncIterable<B> => {
    let values: Promise<ReadonlyArray<A>> | undefined;
    const getValues = () => (values ??= toArraySeq<A>()(fa)());

    return pipe(
      fab,
      flatMap((f) => applyToEach(getValues, f)),
    );
  };

/**
 * Like `ap`, for functions that return a `Task`.
 *
 * @category apply
 * @since 1.0.0
 */
export const apTask =
  <A>(fa: AsyncIterable<A>) =>
  <B>(fab: AsyncIterable<(a: A) => T.Task<B>>): AsyncIterable<B> =>
    pipe(
      fab,
      ap(fa),
      flatMapTask((task) => task),
    );

/**
 * @category instances
 * @since 1.0.0
 */
export const Apply: Apply1<URI> = {
  ...Functor,
  ap: (fab, fa) => ap(fa)(fab),
};

/**
 * @category apply
 * @since 1.0.0
 */
export const apFirst = apFirst_(Apply);

/**
 * @category apply
 * @since 1.0.0
 */
export const apSecond = apSecond_(Apply);

/**
 * @category instances
 * @since 1.0.0
 */
export const Applicative: Applicative1<URI> = {
  ...Pointed,
  ...Apply,
};

/**
 * Options for combinators and folds that can keep source order under
 * parallel pulls, at some cost.
 *
 * - keepOrder: hand out values in source order. Off by default: values come
 *   as their reads finish.
 *
 * @category model
 * @since 1.0.0
 */
export interface OrderOptions {
  readonly keepOrder?: boolean;
}

/**
 * Reads the inner iterable `f` returns for each element.
 *
 * With one pull at a time the values come in source order: each inner
 * iterable's values in order, then the next one's. Under parallel pulls they
 * come as their reads finish, so values from neighbouring inner iterables can
 * come interleaved. With `{ keepOrder: true }` they come in source order
 * whatever the parallel limit: later inner iterables are read ahead and their
 * values held until they are due, at most one for every waiting pull. That
 * costs little with a few parallel pulls and up to about half again with
 * dozens.
 *
 * An inner iterable gets one read at a time at first and one more for every
 * value it brings, so whatever the limit it is read at most about twice its
 * length times. An error from the source, from `f` or from an inner iterable
 * rejects one pull, and the stream goes on.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap =
  <A, B>(f: (a: A) => AsyncIterable<B>, options?: OrderOptions) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> =>
    options?.keepOrder === true ? flatMapInOrder(f, fa) : flatMapAsRead(f, fa);

// An inner iterable of `flatMapAsRead`.
interface OpenInner<B> extends Readable {
  readonly pull: T.Task<O.Option<B>>;
}

// flatMap, handing out values as their reads finish
function flatMapAsRead<A, B>(
  f: (a: A) => AsyncIterable<B>,
  fa: AsyncIterable<A>,
): AsyncIterable<B> {
  const nextOuter = getAsyncIteratorNextTask(fa);
  // inner iterables with room for one more read, oldest first. Pulls past an
  // inner's end come back empty, so `allowed` starts at one read in flight and
  // grows by one for every value it brings: its reads double while it has
  // values, and when it ends at most about its length are wasted, not one for
  // every waiting pull (MM-1167).
  const withRoom = new WithRoom<OpenInner<B>>();
  // inner iterables opened, and those of them not yet seen to end
  let opened = 0;
  let open = 0;
  // values read before any pull asked for them
  const buffer = new Queue<B>();
  // errors no pull has been told about yet
  const errors = new Queue<unknown>();
  // pulls waiting for a value, oldest first
  const waiting = new Queue<{
    resolve: (b: O.Option<B>) => void;
    reject: (error: unknown) => void;
  }>();
  let isOuterDone = false;
  // reads in flight, on the source and on inner iterables
  let reading = 0;

  function readOuter() {
    reading++;
    nextOuter().then(
      (maybeA) => {
        reading--;
        if (O.isNone(maybeA)) {
          isOuterDone = true;
        } else {
          try {
            const pull = getAsyncIteratorNextTask(f(maybeA.value));
            open++;
            withRoom.add({
              pull,
              order: opened++,
              reading: 0,
              allowed: 1,
              isListed: false,
            });
          } catch (error) {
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

  function readInner(inner: OpenInner<B>) {
    reading++;
    inner.reading++;
    inner.pull().then(
      (maybeB) => {
        reading--;
        inner.reading--;
        if (O.isSome(maybeB)) {
          // a read may bring a value after a later one found the end
          if (inner.allowed > 0) {
            inner.allowed++;
          }
          buffer.push(maybeB.value);
        } else if (inner.allowed > 0) {
          inner.allowed = 0;
          open--;
        }
        withRoom.add(inner);
        settle();
      },
      (error: unknown) => {
        reading--;
        inner.reading--;
        withRoom.add(inner);
        errors.push(error);
        settle();
      },
    );
  }

  // Answers waiting pulls with errors and buffered values, keeps one read in
  // flight for every pull still waiting (on the oldest inner iterable with
  // room, or else on the source), and answers the rest with None once there
  // is nothing left to read. Runs after every pull and every read, so a
  // waiting pull never depends on a later pull to settle.
  function settle() {
    while (waiting.length > 0 && errors.length > 0) {
      waiting.shift().reject(errors.shift());
    }

    while (waiting.length > 0 && buffer.length > 0) {
      waiting.shift().resolve(O.some(buffer.shift()));
    }

    while (reading < waiting.length) {
      const inner = withRoom.oldest();
      if (inner !== undefined) {
        readInner(inner);
      } else if (!isOuterDone) {
        readOuter();
      } else {
        break;
      }
    }

    if (reading === 0 && isOuterDone && open === 0) {
      while (waiting.length > 0) {
        waiting.shift().resolve(O.none);
      }
    }
  }

  function next(): Promise<O.Option<B>> {
    return new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      settle();
    });
  }

  return fromPull(next);
}

// What one read of an inner iterable brought: a value, its end, or an error.
type InnerRead<B> =
  O.Option<B> | { readonly _tag: "Failed"; readonly error: unknown };

interface Inner<B> extends Readable {
  readonly _tag: "Inner";
  readonly pull: T.Task<O.Option<B>>;
  // reads started, so the next read's position, and the next position to
  // hand out
  started: number;
  delivered: number;
  // the first position that came back empty
  end: number;
  // what reads brought, from the next position to hand out on
  readonly reads: (InnerRead<B> | undefined)[];
}

// One source element, in source order: being read, failed to read or to map,
// the end of the source, or an inner iterable.
type FlatMapSlot<B> =
  | { readonly _tag: "Pending" }
  | { readonly _tag: "Failed"; readonly error: unknown }
  | { readonly _tag: "End" }
  | Inner<B>;

// flatMap, handing out values in source order
function flatMapInOrder<A, B>(
  f: (a: A) => AsyncIterable<B>,
  fa: AsyncIterable<A>,
): AsyncIterable<B> {
  const nextOuter = getAsyncIteratorNextTask(fa);
  // one for every source element read or being read, oldest first, until
  // its values are all handed out. Boxed, so a read can fill in its slot.
  const slots = new Queue<{ slot: FlatMapSlot<B> }>();
  // how many there were so far
  let opened = 0;
  // inner iterables with room for one more read, oldest first
  const withRoom = new WithRoom<Inner<B>>();
  // pulls waiting for a value, oldest first
  const waiting = new Queue<{
    resolve: (b: O.Option<B>) => void;
    reject: (error: unknown) => void;
  }>();
  let isOuterDone = false;
  // reads in flight, on the source and on inner iterables
  let reading = 0;
  // values and errors read but not yet handed out
  let held = 0;

  function readOuter() {
    const box: { slot: FlatMapSlot<B> } = { slot: { _tag: "Pending" } };
    const order = opened++;
    slots.push(box);
    reading++;
    nextOuter().then(
      (maybeA) => {
        reading--;
        if (O.isNone(maybeA)) {
          isOuterDone = true;
          box.slot = { _tag: "End" };
        } else {
          try {
            const inner: Inner<B> = {
              _tag: "Inner",
              pull: getAsyncIteratorNextTask(f(maybeA.value)),
              order,
              reading: 0,
              allowed: 1,
              isListed: false,
              started: 0,
              delivered: 0,
              end: Infinity,
              reads: [],
            };
            box.slot = inner;
            withRoom.add(inner);
          } catch (error) {
            held++;
            box.slot = { _tag: "Failed", error };
          }
        }
        settle();
      },
      (error: unknown) => {
        reading--;
        held++;
        box.slot = { _tag: "Failed", error };
        settle();
      },
    );
  }

  function readInner(inner: Inner<B>) {
    const at = inner.started++;
    reading++;
    inner.reading++;
    inner.pull().then(
      (maybeB) => {
        reading--;
        inner.reading--;
        if (O.isNone(maybeB)) {
          inner.allowed = 0;
        } else if (inner.allowed > 0) {
          inner.allowed++;
        }
        record(inner, at, maybeB);
        withRoom.add(inner);
        settle();
      },
      (error: unknown) => {
        reading--;
        inner.reading--;
        record(inner, at, { _tag: "Failed", error });
        withRoom.add(inner);
        settle();
      },
    );
  }

  function record(inner: Inner<B>, at: number, read: InnerRead<B>) {
    // reads past the end come back empty; anything else there is dropped
    if (at >= inner.end) {
      return;
    }

    const i = at - inner.delivered;

    if (read._tag === "None") {
      inner.end = at;
      inner.reads.splice(i + 1).forEach((later) => {
        if (later !== undefined && later._tag !== "None") {
          held--;
        }
      });
    } else {
      held++;
    }

    inner.reads[i] = read;
  }

  // Hands out what was read, in source order. Then keeps the oldest slot
  // read, one read for every waiting pull as far as its ramp allows, and
  // reads ahead while reads in flight and values held are fewer than the
  // waiting pulls. Answers every waiting pull with None once the source's
  // end is due. Runs after every pull and every read, so a waiting pull
  // never depends on a later pull to settle.
  function settle() {
    while (waiting.length > 0 && slots.length > 0) {
      const head = slots.peek().slot;

      if (head._tag === "Failed") {
        slots.shift();
        held--;
        waiting.shift().reject(head.error);
      } else if (head._tag === "Inner") {
        const read = head.reads[0];
        if (read === undefined) {
          break;
        }

        head.reads.shift();
        head.delivered++;
        if (read._tag === "None") {
          slots.shift();
        } else {
          held--;
          if (read._tag === "Some") {
            waiting.shift().resolve(read);
          } else {
            waiting.shift().reject(read.error);
          }
        }
      } else {
        break;
      }
    }

    if (waiting.length === 0) {
      return;
    }

    const head = slots.length > 0 ? slots.peek().slot : undefined;

    if (head?._tag === "End") {
      while (waiting.length > 0) {
        waiting.shift().resolve(O.none);
      }
      return;
    }

    if (head === undefined) {
      // no inner iterable is left, so this lets go of the ended ones: with
      // one pull at a time the loop below never does
      withRoom.oldest();
      if (!isOuterDone) {
        readOuter();
      }
    } else if (head._tag === "Inner") {
      while (reading < waiting.length && head.reading < head.allowed) {
        readInner(head);
      }

      // held values further on must not keep the oldest slot unread
      if (head.started === head.delivered) {
        readInner(head);
      }
    }

    while (reading + held < waiting.length) {
      const inner = withRoom.oldest();
      if (inner !== undefined) {
        readInner(inner);
      } else if (!isOuterDone) {
        readOuter();
      } else {
        break;
      }
    }
  }

  function next(): Promise<O.Option<B>> {
    return new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
      settle();
    });
  }

  return fromPull(next);
}

/**
 * Like `flatMap` for a function that returns a sync `Iterable`, without
 * turning each one into an `AsyncIterable`. Inner iterables are read lazily,
 * one element per pull, so they can be large or infinite. An error from the
 * source, from `f` or from an inner iterable rejects one pull, and the
 * stream goes on with the next element.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIterable =
  <A, B>(f: (a: A) => Iterable<B>) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const nextOuter = getAsyncIteratorNextTask(fa);
    // inner iterators not yet finished, oldest first
    const inners: Iterator<B>[] = [];
    // errors no pull has been told about yet
    const errors = new Queue<unknown>();
    // pulls waiting for a value, oldest first
    const waiting = new Queue<{
      resolve: (b: O.Option<B>) => void;
      reject: (error: unknown) => void;
    }>();
    let isOuterDone = false;
    let reading = 0;

    function startRead() {
      reading++;
      nextOuter().then(
        (maybeA) => {
          reading--;
          if (O.isNone(maybeA)) {
            isOuterDone = true;
          } else {
            try {
              inners.push(f(maybeA.value)[Symbol.iterator]());
            } catch (error) {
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

    // Answers waiting pulls with errors, then with values taken from the
    // inner iterators one at a time, keeps one outer read in flight for every
    // pull still waiting, and answers the rest with None once nothing is left.
    // Runs after every pull and every read, so a waiting pull never depends
    // on a later pull to settle.
    function settle() {
      while (waiting.length > 0 && errors.length > 0) {
        waiting.shift().reject(errors.shift());
      }

      while (waiting.length > 0 && inners.length > 0) {
        let result: IteratorResult<B>;
        try {
          result = inners[0].next();
        } catch (error) {
          inners.shift();
          waiting.shift().reject(error);
          continue;
        }

        if (result.done) {
          inners.shift();
        } else {
          waiting.shift().resolve(O.some(result.value));
        }
      }

      while (!isOuterDone && reading < waiting.length) {
        startRead();
      }

      if (isOuterDone && reading === 0) {
        while (waiting.length > 0) {
          waiting.shift().resolve(O.none);
        }
      }
    }

    function next(): Promise<O.Option<B>> {
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        settle();
      });
    }

    return fromPull(next);
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskWithIndex =
  <A, B>(f: (i: number, a: A) => T.Task<B>) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const pull = consume(fa);
    let started = 0;
    return fromPull(async () => {
      // the element's position in the source: this read starts now
      const i = started++;
      const maybeA = await pull();
      return O.isSome(maybeA) ? O.some(await f(i, maybeA.value)()) : O.none;
    });
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTask = <A, B>(f: (a: A) => T.Task<B>) =>
  flatMapTaskWithIndex((_i, a: A) => f(a));

/**
 * Same as [`flatMap`](#flatmap), but passing also the index to the iterating
 * function: the element's position in the source, whatever order parallel
 * pulls finish in.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapWithIndex =
  <A, B>(f: (i: number, a: A) => AsyncIterable<B>, options?: OrderOptions) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> =>
    pipe(fa, mapWithIndex(f), flatMap(identity, options));

/**
 * Runs the `IO` for each element and gives its result.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIO = <A, B>(f: (a: A) => IO<B>) => map((a: A) => f(a)());

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatten: <A>(
  mma: AsyncIterable<AsyncIterable<A>>,
) => AsyncIterable<A> = /*#__PURE__*/ flatMap(identity);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flattenIterable: <A>(
  mma: AsyncIterable<Iterable<A>>,
) => AsyncIterable<A> = /*#__PURE__*/ flatMapIterable(identity);

/**
 * @category instances
 * @since 1.0.0
 */
export const Chain: chainable.Chain1<URI> = {
  ...Apply,
  chain: (fab, fa) => flatMap(fa)(fab),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Unfoldable: Unfoldable1<URI> = {
  URI,
  unfold,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Monad: Monad1<URI> = {
  ...Pointed,
  ...Chain,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FromIO: FromIO1<URI> = {
  URI,
  fromIO,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FromTask: FromTask1<URI> = {
  URI,
  fromIO,
  fromTask,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const MonadIO: MonadIO1<URI> = {
  ...Monad,
  fromIO,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const MonadTask: MonadTask1<URI> = {
  ...MonadIO,
  fromTask,
};

/**
 * The iterable with no elements. Every consumer built from it gets its own
 * copy, like [`fromIterable`](#fromiterable)'s.
 *
 * @category constructors
 * @since 1.0.0
 */
export const zero = <A>(): AsyncIterable<A> => fromIterable<A>([]);

/**
 * Less strict version of [`alt`](#alt).
 *
 * The `W` suffix (short for **W**idening) means that the element types will
 * be merged.
 *
 * @category error handling
 * @since 1.0.0
 */
export const altW =
  <B>(that: LazyArg<AsyncIterable<B>>) =>
  <A>(fa: AsyncIterable<A>): AsyncIterable<A | B> => {
    const pullFirst = consume(fa);
    let pullSecond: T.Task<O.Option<B>> | undefined;
    let isFirstDone = false;
    let started = 0;
    // The pulls that have neither brought a value from `fa` nor become due to
    // read `that()`, oldest first, by number. The reads of `that()` start in
    // the order their pulls did, so a pull that finds the end leaves here the
    // function that starts its read, and waits for the ones before it. Only
    // pulls in flight are here: a promise chained from pull to pull settles
    // slower than parallel pulls finish, and piles up.
    const undecided = new Map<number, (() => void) | undefined>();
    // reads of `that()` that are due and start in a later promise job
    let starting = 0;

    function readSecond(): Promise<O.Option<B>> {
      starting--;
      pullSecond ??= consume(that());
      return pullSecond();
    }

    // Starts the reads of `that()` that wait for no earlier pull.
    function startDue() {
      for (const [i, start] of undecided) {
        if (start === undefined) {
          return;
        }
        undecided.delete(i);
        starting++;
        start();
      }
    }

    function fromSecond(i: number): Promise<O.Option<B>> {
      // set up before `startDue`, which can start this read and later ones
      const second = new Promise<void>((resolve) => {
        undecided.set(i, resolve);
      }).then(readSecond);
      startDue();
      return second;
    }

    function decided(i: number) {
      undecided.delete(i);
      if (isFirstDone) {
        startDue();
      }
    }

    return fromPull((): Promise<O.Option<A | B>> => {
      if (pullSecond !== undefined && undecided.size === 0 && starting === 0) {
        // `fa` has ended, and every earlier pull has started its read
        return pullSecond();
      }

      const i = started++;
      if (isFirstDone) {
        // no more reads of `fa`
        return fromSecond(i);
      }

      undecided.set(i, undefined);
      return pullFirst().then(
        (maybeA): Promise<O.Option<A | B>> | O.Option<A | B> => {
          if (O.isNone(maybeA)) {
            isFirstDone = true;
            return fromSecond(i);
          }
          decided(i);
          return maybeA;
        },
        (error: unknown) => {
          decided(i);
          throw error;
        },
      );
    });
  };

/**
 * Hands out every element of `fa`, then every element of `that()`, as
 * `ReadonlyArray.alt` concatenates. `that` is called once, when a pull first
 * finds the end of `fa`.
 *
 * Under parallel pulls a pull that finds the end of `fa` reads `that()`
 * instead, and the reads of `that()` start in the order their pulls did, so
 * a parallel fold with `keepOrder` gives the elements of `fa`, then those of
 * `that()`, for sources read directly.
 *
 * @category error handling
 * @since 1.0.0
 */
export const alt: <A>(
  that: LazyArg<AsyncIterable<A>>,
) => (fa: AsyncIterable<A>) => AsyncIterable<A> = altW;

/**
 * @category instances
 * @since 1.0.0
 */
export const Alt: Alt1<URI> = {
  ...Functor,
  alt: (fa, that) => alt(that)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Zero: Zero1<URI> = {
  URI,
  zero,
};

/**
 * One element, `undefined`, when `b` holds, and none when it doesn't: in Do
 * notation, `flatMap(() => guard(b))` keeps the rest only where `b` holds.
 *
 * @category do notation
 * @since 1.0.0
 */
export const guard: (b: boolean) => AsyncIterable<void> = /*#__PURE__*/ guard_(
  Zero,
  Pointed,
);

/**
 * @category instances
 * @since 1.0.0
 */
export const Alternative: Alternative1<URI> = {
  ...Applicative,
  ...Alt,
  zero,
};

/**
 * Same as [`filter`](#filter), but passing also the index to the iterating function.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterWithIndex: {
  <A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: AsyncIterable<A>) => AsyncIterable<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: AsyncIterable<A>) => AsyncIterable<A>;
} =
  <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  (fa: AsyncIterable<A>): AsyncIterable<A> =>
    pullFilterMap(fa, (index, a) =>
      predicateWithIndex(index, a) ? O.some(a) : O.none,
    );

/**
 * @category filtering
 * @since 1.0.0
 */
export const filter: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: AsyncIterable<A>) => AsyncIterable<B>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>;
  <A>(predicate: Predicate<A>): (fa: AsyncIterable<A>) => AsyncIterable<A>;
} = <A>(predicate: Predicate<A>) => filterWithIndex<A>((_, a) => predicate(a));

/**
 * @category filtering
 * @since 1.0.0
 */
export interface PredicateTaskWithIndex<I, A> {
  (i: I, a: A): T.Task<boolean>;
}

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterTaskWithIndex: {
  <A>(
    predicateWithIndex: PredicateTaskWithIndex<number, A>,
  ): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>;
  <A>(
    predicateWithIndex: PredicateTaskWithIndex<number, A>,
  ): (fa: AsyncIterable<A>) => AsyncIterable<A>;
} =
  <A>(predicateWithIndex: PredicateTaskWithIndex<number, A>) =>
  (fa: AsyncIterable<A>) =>
    pullFilterMap(fa, async (index, a) =>
      (await predicateWithIndex(index, a)()) ? O.some(a) : O.none,
    );

/**
 * @category filtering
 * @since 1.0.0
 */
export interface PredicateTask<A> {
  (a: A): T.Task<boolean>;
}

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterTask: {
  <A>(
    predicate: PredicateTask<A>,
  ): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>;
  <A>(predicate: PredicateTask<A>): (fa: AsyncIterable<A>) => AsyncIterable<A>;
} = <A>(predicate: PredicateTask<A>) =>
  filterTaskWithIndex<A>((_, a) => predicate(a));

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapWithIndex =
  <A, B>(f: (i: number, a: A) => O.Option<B>) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> =>
    pullFilterMap(fa, f);

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMap = <A, B>(f: (a: A) => O.Option<B>) =>
  filterMapWithIndex<A, B>((_, a) => f(a));

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTaskWithIndex =
  <A, B>(f: (i: number, a: A) => T.Task<O.Option<B>>) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> =>
    pullFilterMap(fa, (index, a) => f(index, a)());

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTask = <A, B>(f: (a: A) => T.Task<O.Option<B>>) =>
  filterMapTaskWithIndex<A, B>((_, a) => f(a));

/**
 * Compacts an AsyncIterable of `Option`s discarding the `None` values and
 * keeping the `Some` values. It returns a new array containing the values of
 * the `Some` options.
 * @category filtering
 * @since 1.0.0
 */
export const compact: <A>(fa: AsyncIterable<O.Option<A>>) => AsyncIterable<A> =
  /*#__PURE__*/ filterMap(identity);

/**
 * @category filtering
 * @since 1.0.0
 */
export const rights = <E, A>(
  fa: AsyncIterable<Either<E, A>>,
): AsyncIterable<A> =>
  pullFilterMap(fa, (_, a) => (a._tag === "Right" ? O.some(a.right) : O.none));

/**
 * @category filtering
 * @since 1.0.0
 */
export const lefts = <E, A>(
  fa: AsyncIterable<Either<E, A>>,
): AsyncIterable<E> =>
  pullFilterMap(fa, (_, a) => (a._tag === "Left" ? O.some(a.left) : O.none));

/**
 * Splits the iterable in two with one read of it: `left` gets the values `f`
 * gives as `Left`, `right` those it gives as `Right`. The index is the order
 * the element's read of the source started in, its position in the source
 * for a source read directly.
 *
 * Both halves pull from the one read. A pull on a half takes the oldest
 * element read for it, or reads the source until one comes; elements it
 * reads for the other half wait in a buffer until that half takes them. A
 * half that is read far ahead of the other, or the other never read, keeps
 * the other's elements in memory. A half ends once the source has ended and
 * no read of it is still running. An error from the source or from `f`
 * rejects one pull, of whichever half has waited longest, and the halves go
 * on.
 *
 * With one pull at a time across both halves, each half has its elements in
 * source order. With parallel pulls they come as their reads finish, as with
 * [`filter`](#filter).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMapWithIndex =
  <A, B, C>(f: (i: number, a: A) => Either<B, C>) =>
  (fa: AsyncIterable<A>): Separated<AsyncIterable<B>, AsyncIterable<C>> => {
    const [left, right] = splitAsync(fa, (i, a: A) => {
      const bc = f(i, a);
      return bc._tag === "Left"
        ? [O.some(bc.left), O.none]
        : [O.none, O.some(bc.right)];
    });
    return { left, right };
  };

/**
 * Splits the iterable in two with one read of it. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMap = <A, B, C>(f: (a: A) => Either<B, C>) =>
  partitionMapWithIndex<A, B, C>((_, a) => f(a));

/**
 * Splits the iterable in two with one read of it: `left` gets the elements
 * that fail the predicate, `right` those that pass. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionWithIndex: {
  <A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: AsyncIterable<A>) => Separated<AsyncIterable<A>, AsyncIterable<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(
    fb: AsyncIterable<B>,
  ) => Separated<AsyncIterable<B>, AsyncIterable<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: AsyncIterable<A>) => Separated<AsyncIterable<A>, AsyncIterable<A>>;
} =
  <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  (fa: AsyncIterable<A>): Separated<AsyncIterable<A>, AsyncIterable<A>> => {
    const [left, right] = splitAsync(fa, (i, a: A) =>
      predicateWithIndex(i, a) ? [O.none, O.some(a)] : [O.some(a), O.none],
    );
    return { left, right };
  };

/**
 * Splits the iterable in two with one read of it: `left` gets the elements
 * that fail the predicate, `right` those that pass. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partition: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: AsyncIterable<A>) => Separated<AsyncIterable<A>, AsyncIterable<B>>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(
    fb: AsyncIterable<B>,
  ) => Separated<AsyncIterable<B>, AsyncIterable<B>>;
  <A>(
    predicate: Predicate<A>,
  ): (fa: AsyncIterable<A>) => Separated<AsyncIterable<A>, AsyncIterable<A>>;
} = <A>(predicate: Predicate<A>) =>
  partitionWithIndex<A>((_, a) => predicate(a));

/**
 * Splits an iterable of `Either`s into its `Left` and its `Right` values,
 * with one read of it. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const separate: <A, B>(
  fa: AsyncIterable<Either<A, B>>,
) => Separated<AsyncIterable<A>, AsyncIterable<B>> =
  /*#__PURE__*/ partitionMap(identity);

/**
 * @category instances
 * @since 1.0.0
 */
export const Compactable: Compactable1<URI> = {
  URI,
  compact,
  separate,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Filterable: Filterable1<URI> = {
  ...Functor,
  ...Compactable,
  filter: <A>(fa: AsyncIterable<A>, predicate: Predicate<A>) =>
    filter(predicate)(fa),
  filterMap: (fa, f) => filterMap(f)(fa),
  partition: <A>(fa: AsyncIterable<A>, predicate: Predicate<A>) =>
    partition(predicate)(fa),
  partitionMap: (fa, f) => partitionMap(f)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FilterableWithIndex: FilterableWithIndex1<URI, number> = {
  ...Filterable,
  ...FunctorWithIndex,
  filterWithIndex: <A>(
    fa: AsyncIterable<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => filterWithIndex(predicateWithIndex)(fa),
  filterMapWithIndex: (fa, f) => filterMapWithIndex(f)(fa),
  partitionWithIndex: <A>(
    fa: AsyncIterable<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => partitionWithIndex(predicateWithIndex)(fa),
  partitionMapWithIndex: (fa, f) => partitionMapWithIndex(f)(fa),
};

/**
 * Creates a new `AsyncIterable` removing duplicate elements, keeping the first occurrence of an element, based on a `Eq<A>`.
 *
 * Each element is compared with every unique one kept so far, so this is
 * quadratic. When the elements have a key a `Set` can compare, `uniqBy` is
 * linear.
 *
 * @category filtering
 * @since 1.0.0
 */
export const uniq =
  <A>(E: Eq<A>) =>
  (fa: AsyncIterable<A>): AsyncIterable<A> => {
    const uniques: Array<A> = [];

    return pullFilterMap(fa, (_, a) => {
      if (uniques.some((o) => E.equals(o, a))) {
        return O.none;
      }
      uniques.push(a);
      return O.some(a);
    });
  };

/**
 * Creates a new `AsyncIterable` removing duplicate elements, keeping the first
 * occurrence, where two elements are duplicates when `key` gives them the
 * same key. Keys are compared as a `Set` compares them (SameValueZero: by
 * value for primitives, by reference for objects), so this is linear.
 *
 * Under parallel pulls, "first" is the first to arrive.
 *
 * @category filtering
 * @since 1.0.0
 */
export const uniqBy =
  <A>(key: (a: A) => unknown) =>
  (fa: AsyncIterable<A>): AsyncIterable<A> => {
    const next = getAsyncIteratorNextTask(fa);
    const seen = new Set<unknown>();

    return fromPull(async () => {
      // skip duplicates in a loop, so a long run of them can't nest
      for (;;) {
        const a = await next();
        if (O.isNone(a)) {
          return a;
        }

        const k = key(a.value);
        if (!seen.has(k)) {
          seen.add(k);
          return a;
        }
      }
    });
  };

/**
 * Keeps the first `n` elements. `n` is rounded toward zero, and below 1
 * keeps none (`NaN` included): the first `n` pulls read the source, and every later
 * pull ends without reading it.
 *
 * @category combinators
 * @since 1.0.0
 */
export const takeLeft =
  (n: number) =>
  <A>(fa: AsyncIterable<A>): AsyncIterable<A> => {
    const count = toCount(n);
    const pull = consume(fa);
    let started = 0;

    return fromPull(() =>
      started++ < count ? pull() : Promise.resolve(O.none),
    );
  };

/**
 * Drops the first `n` elements, as `ReadonlyArray.dropLeft` does. `n` is
 * rounded toward zero, and below 1 drops none (`NaN` included): the elements at the first `n` positions of the
 * source, whatever order parallel pulls finish in.
 *
 * @category combinators
 * @since 1.0.0
 */
export const dropLeft =
  (n: number) =>
  <A>(fa: AsyncIterable<A>): AsyncIterable<A> => {
    const count = toCount(n);
    return pullFilterMap(fa, (i, a) => (i < count ? O.none : O.some(a)));
  };

/**
 * Keeps the elements up to the first that fails the predicate.
 *
 * It decides by source position: each pull claims the next position, and an
 * element is given out only once every earlier position is known to pass,
 * so parallel pulls keep the same elements as one pull at a time, and a pull
 * waits for the earlier ones. Once an element fails, every later pull ends
 * without reading the source. An error from the source or the predicate
 * rejects its pull and decides nothing.
 *
 * @category combinators
 * @since 1.0.0
 */
export const takeLeftWhile: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: AsyncIterable<A>) => AsyncIterable<B>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>;
  <A>(predicate: Predicate<A>): (fa: AsyncIterable<A>) => AsyncIterable<A>;
} =
  <A>(predicate: Predicate<A>) =>
  (fa: AsyncIterable<A>): AsyncIterable<A> => {
    const pull = consume(fa);
    const enter = inOrder();
    let isTaking = true;

    return fromPull(async () => {
      if (!isTaking) {
        return O.none;
      }

      // claim the next position, then wait for the earlier ones
      const read = settle(pull());
      const [before, leave] = enter();
      try {
        await before;
        const result = await read;
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- another pull can change it while this one waits
        if (!isTaking) {
          return O.none;
        }
        if (!result.ok) {
          throw result.error;
        }
        if (O.isSome(result.value) && predicate(result.value.value)) {
          return result.value;
        }
        isTaking = false;
        return O.none;
      } finally {
        leave();
      }
    });
  };

/**
 * Drops the elements up to the first that fails the predicate, and keeps
 * that one and every one after it.
 *
 * It decides by source position, as [`takeLeftWhile`](#takeleftwhile) does:
 * an element that passes is dropped only once every earlier position is
 * known to pass, so parallel pulls keep the same elements as one pull at a
 * time. Once an element fails, later pulls read the source directly. An error
 * from the source or the predicate rejects its pull and decides nothing.
 *
 * @category combinators
 * @since 1.0.0
 */
export const dropLeftWhile: {
  // first, so an untyped predicate gets its type from the pipe; it keeps
  // `A`, since elements after the first failure can pass or fail
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: AsyncIterable<A>) => AsyncIterable<A>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>;
  <A>(predicate: Predicate<A>): (fa: AsyncIterable<A>) => AsyncIterable<A>;
} =
  <A>(predicate: Predicate<A>) =>
  (fa: AsyncIterable<A>): AsyncIterable<A> => {
    const pull = consume(fa);
    const enter = inOrder();
    let isDropping = true;

    return fromPull(async () => {
      // drop in a loop, so a long run of dropped elements can't nest
      for (;;) {
        if (!isDropping) {
          return pull();
        }

        // claim the next position, then wait for the earlier ones
        const read = settle(pull());
        const [before, leave] = enter();
        try {
          await before;
          const result = await read;
          if (!result.ok) {
            throw result.error;
          }
          const maybeA = result.value;
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- another pull can change it while this one waits
          if (!isDropping || O.isNone(maybeA) || !predicate(maybeA.value)) {
            isDropping = false;
            return maybeA;
          }
        } finally {
          leave();
        }
      }
    });
  };

/**
 * Pairs the elements of both iterables by position, through `f`, as
 * `ReadonlyArray.zipWith` does, until either ends. Each pull reads both
 * sides at once, so the k-th pull pairs the k-th elements, whatever order
 * parallel pulls finish in; once either side ends, later pulls end without
 * reading. An error from either side rejects its pull, and the other side's
 * element of that pull is dropped.
 *
 * @category combinators
 * @since 1.0.0
 */
export const zipWith =
  <A, B, C>(fb: AsyncIterable<B>, f: (a: A, b: B) => C) =>
  (fa: AsyncIterable<A>): AsyncIterable<C> => {
    const pullA = consume(fa);
    const pullB = consume(fb);
    let isDone = false;

    return fromPull(async () => {
      if (isDone) {
        return O.none;
      }

      const [a, b] = await Promise.all([pullA(), pullB()]);
      if (O.isNone(a) || O.isNone(b)) {
        isDone = true;
        return O.none;
      }
      return O.some(f(a.value, b.value));
    });
  };

/**
 * Pairs the elements of both iterables by position, until either ends. See
 * [`zipWith`](#zipwith).
 *
 * @category combinators
 * @since 1.0.0
 */
export const zip =
  <B>(fb: AsyncIterable<B>) =>
  <A>(fa: AsyncIterable<A>): AsyncIterable<readonly [A, B]> =>
    zipWith(fb, (a: A, b: B): readonly [A, B] => [a, b])(fa);

/**
 * The running results of a reduce: `b`, then `f(b, a)` after each element,
 * as `ReadonlyArray.scanLeft` gives.
 *
 * The first pull gives `b`; each later one claims the next position, and
 * `f` runs in position order, so parallel pulls give the same results as one
 * pull at a time, and a pull waits for the earlier ones. An error from the
 * source or from `f` rejects its pull and leaves the result as it was.
 *
 * @category combinators
 * @since 1.0.0
 */
export const scanLeft =
  <A, B>(b: B, f: (b: B, a: A) => B) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const pull = consume(fa);
    const enter = inOrder();
    let out = b;
    let isFirst = true;
    let isDone = false;

    return fromPull(async () => {
      if (isFirst) {
        isFirst = false;
        return O.some(b);
      }
      if (isDone) {
        return O.none;
      }

      // claim the next position, then wait for the earlier ones
      const read = settle(pull());
      const [before, leave] = enter();
      try {
        await before;
        const result = await read;
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- another pull can change it while this one waits
        if (isDone) {
          return O.none;
        }
        if (!result.ok) {
          throw result.error;
        }
        if (O.isNone(result.value)) {
          isDone = true;
          return O.none;
        }
        out = f(out, result.value.value);
        return O.some(out);
      } finally {
        leave();
      }
    });
  };

/**
 * Groups the elements into arrays of `n`, as `ReadonlyArray.chunksOf` does;
 * the last can be shorter. `n` is rounded toward zero, and below 1 (`NaN`
 * included) counts as 1.
 *
 * Each pull claims the next chunk, and chunk `k` holds the elements at
 * positions `k * n` to `k * n + n - 1`, in order, whatever order parallel
 * pulls finish in. The source is read one element at a time for every pull
 * waiting for its chunk, so a fold's limit bounds the reads in flight. An
 * error from a read rejects its chunk's pull, once the rest of the chunk is
 * read; wrap the source with `AsyncIterableEither.tryCatch` first to keep the
 * error and the rest of the chunk as values.
 *
 * @category combinators
 * @since 1.0.0
 */
export const chunksOf =
  (n: number) =>
  <A>(fa: AsyncIterable<A>): AsyncIterable<ReadonlyNonEmptyArray<A>> =>
    pullChunks(fa, chunkSize(n));

/**
 * The elements of `first`, then those of `second`. Under parallel pulls,
 * `second` is read in the order the pulls started, as with [`alt`](#alt).
 *
 * @category combinators
 * @since 1.0.0
 */
export const concatW =
  <B>(second: AsyncIterable<B>) =>
  <A>(first: AsyncIterable<A>): AsyncIterable<A | B> =>
    altW(() => second)(first);

/**
 * The elements of `first`, then those of `second`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const concat: <A>(
  second: AsyncIterable<A>,
) => (first: AsyncIterable<A>) => AsyncIterable<A> = concatW;

/**
 * The elements of `init`, then `end`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const appendW =
  <B>(end: B) =>
  <A>(init: AsyncIterable<A>): AsyncIterable<A | B> =>
    concatW(of(end))(init);

/**
 * The elements of `init`, then `end`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const append: <A>(
  end: A,
) => (init: AsyncIterable<A>) => AsyncIterable<A> = appendW;

/**
 * `head`, then the elements of `tail`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const prependW =
  <B>(head: B) =>
  <A>(tail: AsyncIterable<A>): AsyncIterable<A | B> =>
    concatW(tail)(of(head));

/**
 * `head`, then the elements of `tail`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const prepend: <A>(
  head: A,
) => (tail: AsyncIterable<A>) => AsyncIterable<A> = prependW;

/**
 * `a`, `n` times: `n` is rounded down, below 1 (`NaN` included) gives
 * nothing, and `Infinity` repeats forever. Like
 * [`fromIterable`](#fromiterable), it can start any number of pipelines.
 *
 * @category constructors
 * @since 1.0.0
 */
export const replicate = <A>(n: number, a: A): AsyncIterable<A> =>
  fromIterable(I.replicate(n, a));

/**
 * @category mapping
 * @since 1.0.0
 */
export function transform<A, B>(
  transform: (a: A) => O.Option<B>,
  flush?: () => B,
) {
  return (fa: AsyncIterable<A>): AsyncIterable<B> => {
    let isFlushed = false;

    return pullFilterMap(
      fa,
      (_, a) => transform(a),
      () => {
        if (isFlushed || !flush) {
          return O.none;
        }
        isFlushed = true;
        return O.some(flush());
      },
    );
  };
}

/**
 * @category mapping
 * @since 1.0.0
 */
export function transformTask<A, B>(
  transform: (a: A) => T.Task<O.Option<B>>,
  flush?: () => T.Task<B>,
) {
  return (fa: AsyncIterable<A>): AsyncIterable<B> => {
    let isFlushed = false;

    return pullFilterMap(
      fa,
      (_, a) => transform(a)(),
      () => {
        if (isFlushed || !flush) {
          return O.none;
        }
        isFlushed = true;
        return flush()().then((b) => O.some(b));
      },
    );
  };
}

/**
 * Composes computations in sequence, using the return value of one computation to determine the next computation and
 * keeping only the result of the first.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tap: {
  <A, _>(
    self: AsyncIterable<A>,
    f: (a: A) => AsyncIterable<_>,
  ): AsyncIterable<A>;
  <A, _>(
    f: (a: A) => AsyncIterable<_>,
  ): (self: AsyncIterable<A>) => AsyncIterable<A>;
} = /*#__PURE__*/ dual(2, tap_(Chain));

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapTask: {
  <A, _>(f: (a: A) => T.Task<_>): (self: AsyncIterable<A>) => AsyncIterable<A>;
  <A, _>(self: AsyncIterable<A>, f: (a: A) => T.Task<_>): AsyncIterable<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _>(self: AsyncIterable<A>, f: (a: A) => T.Task<_>): AsyncIterable<A> =>
    pipe(
      self,
      flatMapTask((a: A) => () => f(a)().then(() => a)),
    ),
);

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapIO: {
  <A, _>(f: (a: A) => IO<_>): (self: AsyncIterable<A>) => AsyncIterable<A>;
  <A, _>(self: AsyncIterable<A>, f: (a: A) => IO<_>): AsyncIterable<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _>(self: AsyncIterable<A>, f: (a: A) => IO<_>): AsyncIterable<A> =>
    pipe(
      self,
      map((a: A) => {
        f(a)();
        return a;
      }),
    ),
);

/**
 * Every consumer built from it (a combinator or a fold) gets its own copy,
 * so one such source can start any number of pipelines.
 *
 * @category do notation
 * @since 1.0.0
 */
export const Do: AsyncIterable<object> = /*#__PURE__*/ of({});

/**
 * @category do notation
 * @since 1.0.0
 */
export const bind = chainable.bind(Chain);

/**
 * @category do notation
 * @since 1.0.0
 */
export const bindTo = bindTo_(Functor);
const _let = let_(Functor);
export {
  /**
   * @category do notation
   * @since 1.0.0
   */
  _let as let,
};

/**
 * @category do notation
 * @since 1.0.0
 */
export const apS = /*#__PURE__*/ apS_(Apply);

/**
 * Collects the values into an Iterable, pulling up to `limit` at a time. See
 * [`toArrayPar`](#toarraypar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export function toIterablePar<A>(limit: number, options?: OrderOptions) {
  return flow(toArrayPar<A>(limit, options), T.map(I.fromReadonlyArray));
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toIterableSeq<A>() {
  return toIterablePar<A>(1);
}

/**
 * Collects the values into an Array, pulling up to `limit` at a time.
 *
 * By default the values come as their pulls finish. With
 * `{ keepOrder: true }` they come in the order their pulls started, whatever
 * order the pulls finish in, which costs a little. For a source read
 * directly, through one-to-one combinators such as `map` and `flatMapTask`,
 * or through `flatMap` with `keepOrder`, that is the source order, the same
 * as `toArraySeq`. Combinators that skip or expand elements as their reads
 * finish (`filter`, `flatMapIterable`, `flatMap` without `keepOrder`) can
 * hand out elements in a different order under parallel pulls.
 *
 * @category folding
 * @since 1.0.0
 */
export function toArrayPar<A>(limit: number, options?: OrderOptions) {
  return flow(
    collect<A>(limit, constTrue, options?.keepOrder),
    T.map(({ values }) => values),
  );
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toArraySeq<A>() {
  return toArrayPar<A>(1);
}

/**
 * Pulls up to `limit` elements at a time and reduces them.
 *
 * By default `f` sees them as their pulls finish, which with a limit above 1
 * need not be source order. With `{ keepOrder: true }` it sees them in the
 * order their pulls started, which is the source order for a source read
 * directly or through one-to-one combinators, so the result is
 * [`reduceWithIndexSeq`](#reducewithindexseq)'s. A value that finishes ahead
 * of an earlier one waits for it.
 *
 * The index is the order the element's pull started in, its position in the
 * source for a source read directly.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceWithIndexPar<A, B>(
  b: B,
  f: (i: number, b: B, a: A) => B,
  limit: number,
  options?: OrderOptions,
): (fa: AsyncIterable<A>) => T.Task<B> {
  return options?.keepOrder === true
    ? reduceInOrderLimited(limit, () => b, f)
    : reduceUntilWithIndexLimitedLazy(limit, constTrue, () => b, f);
}

/**
 * Pulls up to `limit` elements at a time and reduces them. See
 * [`reduceWithIndexPar`](#reducewithindexpar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export function reducePar<A, B>(
  b: B,
  f: (b: B, a: A) => B,
  limit: number,
  options?: OrderOptions,
): (fa: AsyncIterable<A>) => T.Task<B> {
  return reduceWithIndexPar<A, B>(b, (_, b, a) => f(b, a), limit, options);
}

/**
 * Reduces the elements in source order, one pull at a time.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceWithIndexSeq<A, B>(
  b: B,
  f: (i: number, b: B, a: A) => B,
): (fa: AsyncIterable<A>) => T.Task<B> {
  return reduceWithIndexPar(b, f, 1);
}

/**
 * Reduces the elements in source order, one pull at a time.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceSeq<A, B>(
  b: B,
  f: (b: B, a: A) => B,
): (fa: AsyncIterable<A>) => T.Task<B> {
  return reducePar(b, f, 1);
}

/**
 * Pulls up to `limit` elements at a time and combines them, as
 * [`foldMapPar`](#foldmappar) does, in the order their pulls finish unless
 * `{ keepOrder: true }` is given. The index is the order the element's pull
 * started in, its position in the source for a source read directly.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexPar =
  <M>(M: Monoid<M>, limit: number, options?: OrderOptions) =>
  <A>(f: (i: number, a: A) => M): ((fa: AsyncIterable<A>) => T.Task<M>) =>
    reduceWithIndexPar<A, M>(
      M.empty,
      (i, b, a) => M.concat(b, f(i, a)),
      limit,
      options,
    );

/**
 * Combines the elements in source order, one pull at a time.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexSeq =
  <M>(M: Monoid<M>) =>
  <A>(f: (i: number, a: A) => M): ((fa: AsyncIterable<A>) => T.Task<M>) =>
    foldMapWithIndexPar(M, 1)(f);

/**
 * Pulls up to `limit` elements at a time and combines them.
 *
 * By default they combine as their pulls finish, which with a limit above 1
 * need not be source order, so the result is [`foldMapSeq`](#foldmapseq)'s
 * only when `M.concat` is commutative. Number addition is not quite: past
 * `Number.MAX_SAFE_INTEGER` it rounds, and the order can show in the sum.
 *
 * With `{ keepOrder: true }` they combine in the order their pulls started,
 * which is the source order for a source read directly or through one-to-one
 * combinators, so the result is `foldMapSeq`'s for any monoid. A value that
 * finishes ahead of an earlier one waits for it.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapPar: <M>(
  M: Monoid<M>,
  limit: number,
  options?: OrderOptions,
) => <A>(f: (a: A) => M) => (fa: AsyncIterable<A>) => T.Task<M> = (
  M,
  limit,
  options,
) => {
  const foldMapWithIndexM = foldMapWithIndexPar(M, limit, options);
  return (f) => foldMapWithIndexM((_, a) => f(a));
};

/**
 * @category folding
 * @since 1.0.0
 */
export const foldMapSeq: <M>(
  M: Monoid<M>,
) => <A>(f: (a: A) => M) => (fa: AsyncIterable<A>) => T.Task<M> = (M) => {
  const foldMapWithIndexM = foldMapWithIndexPar(M, 1);
  return (f) => foldMapWithIndexM((_, a) => f(a));
};

/**
 * The first element `f` gives a `Some` for, by source position, pulling up
 * to `limit` elements at a time; `None` if there is none.
 *
 * Once an element is found, no new pull starts; the pulls in flight finish,
 * since an earlier position can still be found, and `f` runs only for
 * positions before the best found so far. The position is the order a pull
 * started in, so the result is [`findFirstMapSeq`](#findfirstmapseq)'s for a
 * source read directly or through one-to-one combinators.
 *
 * @category folding
 * @since 1.0.0
 */
export function findFirstMapPar<A, B>(
  f: (a: A) => O.Option<B>,
  limit: number,
): (fa: AsyncIterable<A>) => T.Task<O.Option<B>> {
  assertLimit(limit);

  return (fa) => () => {
    // the found element with the lowest position so far
    let found: { readonly i: number; readonly b: B } | undefined;

    return reduceUntilWithIndexLimitedLazy<A, undefined>(
      limit,
      () => found === undefined,
      () => undefined,
      (i, _, a) => {
        if (found === undefined || i < found.i) {
          const b = f(a);
          if (O.isSome(b)) {
            found = { i, b: b.value };
          }
        }
        return undefined;
      },
    )(fa)().then(() => (found === undefined ? O.none : O.some(found.b)));
  };
}

/**
 * The first element `f` gives a `Some` for, one pull at a time, reading no
 * further; `None` if there is none.
 *
 * @category folding
 * @since 1.0.0
 */
export function findFirstMapSeq<A, B>(
  f: (a: A) => O.Option<B>,
): (fa: AsyncIterable<A>) => T.Task<O.Option<B>> {
  return findFirstMapPar(f, 1);
}

/**
 * The first element that passes the predicate, by source position, pulling
 * up to `limit` elements at a time; `None` if there is none. See
 * [`findFirstMapPar`](#findfirstmappar).
 *
 * @category folding
 * @since 1.0.0
 */
export function findFirstPar<A, B extends A>(
  refinement: Refinement<A, B>,
  limit: number,
): (fa: AsyncIterable<A>) => T.Task<O.Option<B>>;
export function findFirstPar<A>(
  predicate: Predicate<A>,
  limit: number,
): <B extends A>(fb: AsyncIterable<B>) => T.Task<O.Option<B>>;
export function findFirstPar<A>(
  predicate: Predicate<A>,
  limit: number,
): (fa: AsyncIterable<A>) => T.Task<O.Option<A>>;
export function findFirstPar<A>(
  predicate: Predicate<A>,
  limit: number,
): (fa: AsyncIterable<A>) => T.Task<O.Option<A>> {
  return findFirstMapPar((a: A) => (predicate(a) ? O.some(a) : O.none), limit);
}

/**
 * The first element that passes the predicate, one pull at a time, reading
 * no further; `None` if there is none.
 *
 * @category folding
 * @since 1.0.0
 */
export function findFirstSeq<A, B extends A>(
  refinement: Refinement<A, B>,
): (fa: AsyncIterable<A>) => T.Task<O.Option<B>>;
export function findFirstSeq<A>(
  predicate: Predicate<A>,
): <B extends A>(fb: AsyncIterable<B>) => T.Task<O.Option<B>>;
export function findFirstSeq<A>(
  predicate: Predicate<A>,
): (fa: AsyncIterable<A>) => T.Task<O.Option<A>>;
export function findFirstSeq<A>(
  predicate: Predicate<A>,
): (fa: AsyncIterable<A>) => T.Task<O.Option<A>> {
  return findFirstPar(predicate, 1);
}

/**
 * Whether an element passes the predicate, pulling up to `limit` elements
 * at a time. Once one passes, no new pull starts, and the fold resolves when
 * the pulls in flight finish.
 *
 * @category folding
 * @since 1.0.0
 */
export function somePar<A>(
  predicate: Predicate<A>,
  limit: number,
): (fa: AsyncIterable<A>) => T.Task<boolean> {
  assertLimit(limit);

  return (fa) => () => {
    let found = false;

    return reduceUntilWithIndexLimitedLazy<A, undefined>(
      limit,
      () => !found,
      () => undefined,
      (_, __, a) => {
        if (!found && predicate(a)) {
          found = true;
        }
        return undefined;
      },
    )(fa)().then(() => found);
  };
}

/**
 * Whether an element passes the predicate, one pull at a time, reading no
 * further than the first that does.
 *
 * @category folding
 * @since 1.0.0
 */
export function someSeq<A>(
  predicate: Predicate<A>,
): (fa: AsyncIterable<A>) => T.Task<boolean> {
  return somePar(predicate, 1);
}

/**
 * Whether every element passes the predicate, pulling up to `limit`
 * elements at a time. Once one fails, no new pull starts, and the fold
 * resolves when the pulls in flight finish.
 *
 * @category folding
 * @since 1.0.0
 */
export function everyPar<A>(
  predicate: Predicate<A>,
  limit: number,
): (fa: AsyncIterable<A>) => T.Task<boolean> {
  const failsOne = somePar((a: A) => !predicate(a), limit);
  return (fa) => T.map((fails: boolean) => !fails)(failsOne(fa));
}

/**
 * Whether every element passes the predicate, one pull at a time, reading no
 * further than the first that doesn't.
 *
 * @category folding
 * @since 1.0.0
 */
export function everySeq<A>(
  predicate: Predicate<A>,
): (fa: AsyncIterable<A>) => T.Task<boolean> {
  return everyPar(predicate, 1);
}

/**
 * The first element, with one pull; `None` if there is none. A failed read
 * rejects, as the other folds do.
 *
 * @category folding
 * @since 1.0.0
 */
export const head =
  <A>(fa: AsyncIterable<A>): T.Task<O.Option<A>> =>
  () =>
    consume(fa)().catch((cause: unknown) => {
      throw foldError(cause);
    });
