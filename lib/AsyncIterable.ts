/**
 * The AsyncIterable module provides tools for working with AsyncIterable<T> type in a functional way.
 *
 * In functional jargon, this module provides a monadic interface over AsyncIterable<T>.
 *
 * @since 1.0.0
 */
import { Applicative1 } from "fp-ts/lib/Applicative.js";
import {
  Apply1,
  apFirst as apFirst_,
  apS as apS_,
  apSecond as apSecond_,
} from "fp-ts/lib/Apply.js";
import * as A from "fp-ts/lib/Array.js";
import * as chainable from "fp-ts/lib/Chain.js";
import { Either } from "fp-ts/lib/Either.js";
import { Eq } from "fp-ts/lib/Eq.js";
import {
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
import { Monoid } from "fp-ts/lib/Monoid.js";
import * as O from "fp-ts/lib/Option.js";
import { Pointed1 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import * as T from "fp-ts/lib/Task.js";
import * as TO from "fp-ts/lib/TaskOption.js";
import { Unfoldable1 } from "fp-ts/lib/Unfoldable.js";
import {
  LazyArg,
  constTrue,
  constant,
  flow,
  identity,
  pipe,
} from "fp-ts/lib/function.js";
import * as AG from "./AsyncGenerator.js";
import {
  getAsyncIteratorNextTask,
  collectLimited,
  reduceUntilWithIndexLimitedLazy,
} from "./internalReduce.js";
import * as I from "./Iterable.js";
import { fromAsyncIterator, pullEach } from "./internalPull.js";
import { restart, restartable } from "./internalRestart.js";
import { asUnit as asUnit_, as as as_, dual, tap as tap_ } from "./internal.js";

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

  return {
    async *[Symbol.asyncIterator]() {
      const el = f(i++);
      if (O.isSome(el)) {
        yield el.value;
      }
    },
  };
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

  return {
    async *[Symbol.asyncIterator]() {
      const optionA = await f(i++)();
      if (O.isSome(optionA)) {
        yield optionA.value;
      }
    },
  };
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

  return {
    async *[Symbol.asyncIterator]() {
      const mt = f(bb);
      if (O.isSome(mt)) {
        const [a, b] = mt.value;
        bb = b;
        yield a;
      }
    },
  };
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

  return {
    async *[Symbol.asyncIterator]() {
      const step = seed.then((maybeB): Promise<O.Option<readonly [A, B]>> =>
        O.isSome(maybeB) ? f(maybeB.value)() : Promise.resolve(O.none),
      );
      seed = step.then(
        O.map(([, next]) => next),
        () => O.none,
      );

      const maybeAB = await step;
      if (O.isSome(maybeAB)) {
        yield maybeAB.value[0];
      }
    },
  };
};

/**
 * Every consumer built from it (a combinator or a fold) gets its own copy,
 * so one such source can start any number of pipelines.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIterable: <A>(fa: Iterable<A>) => AsyncIterable<A> = (fa) =>
  restartable(() => pipe(fa, AG.fromIterable, pullEach));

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
 * @since 0.7.0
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
 * @since 0.7.0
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
  restartable(() => AG.fromLazyArg(fa));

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
  restartable(() => AG.fromTask(fa));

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
  <A, B>(f: (index: number, a: A) => B) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const source = restart(fa);

    let i = 0;
    return {
      async *[Symbol.asyncIterator]() {
        // the element's position in the source: this read starts now
        const index = i++;
        for await (const a of source) {
          yield f(index, a);
        }
      },
    };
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

  return {
    async *[Symbol.asyncIterator]() {
      const i = index++;
      const as = await values();

      if (i < as.length) {
        yield f(as[i]);
      }
    },
  };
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
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap =
  <A, B>(f: (a: A) => AsyncIterable<B>) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const nextInner = pipe(fa, getAsyncIteratorNextTask, TO.map(f));
    // inner iterables still being read, oldest first
    const inners: T.Task<O.Option<B>>[] = [];
    // values read before any pull asked for them
    const buffer: B[] = [];
    // errors no pull has been told about yet
    const errors: unknown[] = [];
    // pulls waiting for a value, oldest first
    const waiting: {
      resolve: (b: O.Option<B>) => void;
      reject: (error: unknown) => void;
    }[] = [];
    let isOuterDone = false;
    let reading = 0;

    // Reads at most one value: from the oldest inner iterable, after taking
    // the next one from the outer source if there is none.
    async function read(): Promise<void> {
      if (!isOuterDone && inners.length === 0) {
        const maybeInner = await nextInner();

        if (O.isSome(maybeInner)) {
          inners.push(getAsyncIteratorNextTask(maybeInner.value));
        } else {
          isOuterDone = true;
        }
      }

      if (inners.length === 0) {
        return;
      }

      const inner = inners[0];
      const maybeB = await inner();

      if (O.isSome(maybeB)) {
        buffer.push(maybeB.value);
      } else {
        // another read may have seen this inner end already
        const i = inners.indexOf(inner);
        if (i !== -1) {
          inners.splice(i, 1);
        }
      }
    }

    function startRead() {
      reading++;
      read().then(
        () => {
          reading--;
          settle();
        },
        (error: unknown) => {
          reading--;
          errors.push(error);
          settle();
        },
      );
    }

    // Answers waiting pulls with errors and buffered values, keeps one read
    // in flight for every pull still waiting, and answers the rest with None
    // once there is nothing left to read. Runs after every pull and every
    // read, so a waiting pull never depends on a later pull to settle.
    function settle() {
      const failed = Math.min(waiting.length, errors.length);
      pipe(waiting.splice(0, failed), A.zip(errors.splice(0, failed))).forEach(
        ([pull, error]) => {
          pull.reject(error);
        },
      );

      const answered = Math.min(waiting.length, buffer.length);
      pipe(
        waiting.splice(0, answered),
        A.zip(buffer.splice(0, answered)),
      ).forEach(([pull, value]) => {
        pull.resolve(O.some(value));
      });

      while (reading < waiting.length && (!isOuterDone || inners.length > 0)) {
        startRead();
      }

      if (reading === 0 && isOuterDone && inners.length === 0) {
        waiting.splice(0).forEach((pull) => {
          pull.resolve(O.none);
        });
      }
    }

    function next(): Promise<O.Option<B>> {
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        settle();
      });
    }

    return {
      async *[Symbol.asyncIterator]() {
        const o = await next();
        if (O.isSome(o)) {
          yield o.value;
        }
      },
    };
  };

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
    const errors: unknown[] = [];
    // pulls waiting for a value, oldest first
    const waiting: {
      resolve: (b: O.Option<B>) => void;
      reject: (error: unknown) => void;
    }[] = [];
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
      const failed = Math.min(waiting.length, errors.length);
      pipe(waiting.splice(0, failed), A.zip(errors.splice(0, failed))).forEach(
        ([pull, error]) => {
          pull.reject(error);
        },
      );

      while (waiting.length > 0 && inners.length > 0) {
        let result: IteratorResult<B>;
        try {
          result = inners[0].next();
        } catch (error) {
          inners.shift();
          waiting.shift()?.reject(error);
          continue;
        }

        if (result.done) {
          inners.shift();
        } else {
          waiting.shift()?.resolve(O.some(result.value));
        }
      }

      while (!isOuterDone && reading < waiting.length) {
        startRead();
      }

      if (isOuterDone && reading === 0) {
        waiting.splice(0).forEach((pull) => {
          pull.resolve(O.none);
        });
      }
    }

    function next(): Promise<O.Option<B>> {
      return new Promise((resolve, reject) => {
        waiting.push({ resolve, reject });
        settle();
      });
    }

    return {
      async *[Symbol.asyncIterator]() {
        const o = await next();
        if (O.isSome(o)) {
          yield o.value;
        }
      },
    };
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskWithIndex =
  <A, B>(f: (index: number, a: A) => T.Task<B>) =>
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const source = restart(fa);

    let i = 0;

    return {
      async *[Symbol.asyncIterator]() {
        // the element's position in the source: this read starts now
        const index = i++;
        for await (const a of source) {
          yield await f(index, a)();
        }
      },
    };
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTask = <A, B>(f: (a: A) => T.Task<B>) =>
  flatMapTaskWithIndex((_i, a: A) => f(a));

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
  (fa: AsyncIterable<A>): AsyncIterable<A> => {
    const source = restart(fa);

    let i = 0;

    async function* next(): AsyncGenerator<A> {
      // the element's position in the source: this read starts now
      const index = i++;
      for await (const a of source) {
        if (predicateWithIndex(index, a)) {
          yield a;
        } else {
          yield* next();
        }
      }
    }

    return pullEach(next);
  };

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
  (fa: AsyncIterable<A>) => {
    const source = restart(fa);

    let i = 0;

    async function* next(): AsyncGenerator<A> {
      // the element's position in the source: this read starts now
      const index = i++;
      for await (const a of source) {
        if (await predicateWithIndex(index, a)()) {
          yield a;
        } else {
          yield* next();
        }
      }
    }

    return pullEach(next);
  };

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
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const source = restart(fa);

    let i = 0;

    async function* next(): AsyncGenerator<B> {
      // the element's position in the source: this read starts now
      const index = i++;
      for await (const a of source) {
        const optionB = f(index, a);
        if (O.isSome(optionB)) {
          yield optionB.value;
        } else {
          yield* next();
        }
      }
    }

    return pullEach(next);
  };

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
  (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const source = restart(fa);

    let i = 0;

    async function* next(): AsyncGenerator<B> {
      // the element's position in the source: this read starts now
      const index = i++;
      for await (const a of source) {
        const optionB = await f(index, a)();
        if (O.isSome(optionB)) {
          yield optionB.value;
        } else {
          yield* next();
        }
      }
    }

    return pullEach(next);
  };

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
): AsyncIterable<A> => {
  const source = restart(fa);

  async function* next(): AsyncGenerator<A> {
    for await (const a of source) {
      if (a._tag === "Right") {
        yield a.right;
      } else {
        yield* next();
      }
    }
  }

  return pullEach(next);
};

/**
 * @category filtering
 * @since 1.0.0
 */
export const lefts = <E, A>(
  fa: AsyncIterable<Either<E, A>>,
): AsyncIterable<E> => {
  const source = restart(fa);

  async function* next(): AsyncGenerator<E> {
    for await (const a of source) {
      if (a._tag === "Left") {
        yield a.left;
      } else {
        yield* next();
      }
    }
  }

  return pullEach(next);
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
    const source = restart(fa);

    const uniques: Array<A> = [];

    async function* next(): AsyncGenerator<A> {
      for await (const a of source) {
        if (uniques.every((o) => !E.equals(o, a))) {
          uniques.push(a);
          yield a;
        } else {
          yield* next();
        }
      }
    }

    return pullEach(next);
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
 * @since 0.7.0
 */
export const uniqBy =
  <A>(key: (a: A) => unknown) =>
  (fa: AsyncIterable<A>): AsyncIterable<A> => {
    const next = getAsyncIteratorNextTask(fa);
    const seen = new Set<unknown>();

    return {
      async *[Symbol.asyncIterator]() {
        // skip duplicates in a loop, so a long run of them can't nest
        for (;;) {
          const a = await next();
          if (O.isNone(a)) {
            return;
          }

          const k = key(a.value);
          if (!seen.has(k)) {
            seen.add(k);
            yield a.value;
            return;
          }
        }
      },
    };
  };

/**
 * @category mapping
 * @since 1.0.0
 */
export function transform<A, B>(
  transform: (a: A) => O.Option<B>,
  flush?: () => B,
) {
  return (fa: AsyncIterable<A>): AsyncIterable<B> => {
    const source = restart(fa);

    let isFlushed = false;

    async function* next(): AsyncGenerator<B> {
      for await (const a of source) {
        const b = transform(a);
        if (O.isSome(b)) {
          yield b.value;
        } else {
          yield* next();
        }
      }

      if (!isFlushed && flush) {
        isFlushed = true;
        yield flush();
      }
    }

    return pullEach(next);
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
    const source = restart(fa);

    let isFlushed = false;

    async function* next(): AsyncGenerator<B> {
      for await (const a of source) {
        const b = await transform(a)();
        if (O.isSome(b)) {
          yield b.value;
        } else {
          yield* next();
        }
      }

      if (!isFlushed && flush) {
        isFlushed = true;
        yield await flush()();
      }
    }

    return pullEach(next);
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
      flatMapTask((a: A) => pipe(f(a), T.as(a))),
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
 * the order of results does not corresponds to order of async iterator elements
 * @category folding
 * @since 1.0.0
 */
export function toIterableLimited<A>(limit: number) {
  return flow(
    reduceUntilWithIndexLimitedLazy<A, Array<A>>(
      limit,
      constTrue,
      () => A.zero<A>(),
      (_, b, a) => {
        b.push(a);
        return b;
      },
    ),
    T.map(I.fromReadonlyArray),
  );
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toIterablePar<A>(limit: number) {
  return toIterableLimited<A>(limit);
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toIterableSeq<A>() {
  return toIterableLimited<A>(1);
}

/**
 * Collects the values into an Array, pulling up to `limit` at a time.
 *
 * The values come in the order their pulls started, whatever order the pulls
 * finish in. For a source read directly, or through one-to-one combinators
 * such as `map` and `flatMapTask`, that is the source order, the same as
 * `toArraySeq`. Combinators that skip or expand elements (`filter`,
 * `flatMap`) can hand out elements in a different order under parallel pulls.
 *
 * @category folding
 * @since 1.0.0
 */
export function toArrayLimited<A>(limit: number) {
  return flow(
    collectLimited<A>(limit, constTrue),
    T.map(({ values }) => values),
  );
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toArrayPar<A>(limit: number) {
  return toArrayLimited<A>(limit);
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toArraySeq<A>() {
  return toArrayLimited<A>(1);
}

/**
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexPar =
  <M>(M: Monoid<M>, limit: number) =>
  <A>(f: (i: number, a: A) => M) =>
  (fa: AsyncIterable<A>): T.Task<M> =>
    pipe(
      fa,
      reduceUntilWithIndexLimitedLazy(
        limit,
        constTrue,
        () => M.empty,
        (i, b, a) => M.concat(b, f(i, a)),
      ),
    );

/**
 * @category folding
 * @since 1.0.0
 */
export const foldMapPar: <M>(
  M: Monoid<M>,
  limit: number,
) => <A>(f: (a: A) => M) => (fa: AsyncIterable<A>) => T.Task<M> = (
  M,
  limit,
) => {
  const foldMapWithIndexM = foldMapWithIndexPar(M, limit);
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
