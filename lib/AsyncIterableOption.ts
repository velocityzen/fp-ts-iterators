/**
 * Streams of `Option` values, and folds that stop at a `None`.
 *
 * ```ts
 * export interface AsyncIterableOption<A> extends AsyncIterable<Option<A>> {}
 * ```
 *
 * `AsyncIterableOption<A>` represents an asynchronous stream that yields optional values of type `A`.
 * If you want to represent an asynchronous stream that never fails, please see `AsyncIterable`.
 *
 * @since 1.0.0
 */
import { Alt1 } from "fp-ts/lib/Alt.js";
import { Applicative1 } from "fp-ts/lib/Applicative.js";
import {
  Apply1,
  apFirst as apFirst_,
  apS as apS_,
  apSecond as apSecond_,
} from "fp-ts/lib/Apply.js";
import * as chainable from "fp-ts/lib/Chain.js";
import { Compactable1 } from "fp-ts/lib/Compactable.js";
import { Either, isLeft, left, right } from "fp-ts/lib/Either.js";
import { Filterable1 } from "fp-ts/lib/Filterable.js";
import {
  FilterableWithIndex1,
  PredicateWithIndex,
  RefinementWithIndex,
} from "fp-ts/lib/FilterableWithIndex.js";
import {
  FromEither1,
  fromEitherK as fromEitherK_,
} from "fp-ts/lib/FromEither.js";
import { FromIO1, fromIOK as fromIOK_ } from "fp-ts/lib/FromIO.js";
import { FromTask1, fromTaskK as fromTaskK_ } from "fp-ts/lib/FromTask.js";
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
import { MonadThrow1 } from "fp-ts/lib/MonadThrow.js";
import { Monoid } from "fp-ts/lib/Monoid.js";
import * as O from "fp-ts/lib/Option.js";
import { Option } from "fp-ts/lib/Option.js";
import * as OT from "fp-ts/lib/OptionT.js";
import { Pointed1 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import { Separated } from "fp-ts/lib/Separated.js";
import * as T from "fp-ts/lib/Task.js";
import { Task } from "fp-ts/lib/Task.js";
import * as TE from "fp-ts/lib/TaskEither.js";
import { TaskEither } from "fp-ts/lib/TaskEither.js";
import * as TO from "fp-ts/lib/TaskOption.js";
import { LazyArg, flow, identity, pipe } from "fp-ts/lib/function.js";
import * as AI from "./AsyncIterable.js";
import { AsyncIterableEither } from "./AsyncIterableEither.js";
import type { IterableOption } from "./IterableOption.js";
import { collect, reduceUntil } from "./internalReduce.js";
import { Route, splitAsync } from "./internalSplit.js";
import * as I from "./Iterable.js";
import { asUnit as asUnit_, as as as_, dual, tap as tap_ } from "./internal.js";
import { flatMap as flatMap_ } from "./internalOption.js";
import { consume, fromPull } from "./internalProtocol.js";
import { pullFilterMap } from "./internalPull.js";
import { TaskOption } from "fp-ts/lib/TaskOption.js";
import { Zero1, guard as guard_ } from "fp-ts/lib/Zero.js";

/**
 * @category model
 * @since 1.0.0
 */
export interface AsyncIterableOption<A> extends AsyncIterable<Option<A>> {}

/**
 * @category type lambdas
 * @since 1.0.0
 */
export const URI = "AsyncIterableOption";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export type URI = typeof URI;

declare module "fp-ts/lib/HKT" {
  interface URItoKind<A> {
    readonly [URI]: AsyncIterableOption<A>;
  }
}

/**
 * @category constructors
 * @since 1.0.0
 */
export const some: <A>(a: A) => AsyncIterableOption<A> = OT.some(AI.Pointed);

/**
 * @category constructors
 * @since 1.0.0
 */
export const of: <A>(a: A) => AsyncIterableOption<A> = some;

/**
 * @category constructors
 * @since 1.0.0
 */

export const zero: <A>() => AsyncIterableOption<A> = <A>() =>
  AI.of<Option<A>>(O.none);

/**
 * @category constructors
 * @since 1.0.0
 */
export const none: () => AsyncIterableOption<never> = /*#__PURE__*/ zero;

/**
 * @category constructors
 * @since 1.0.0
 */
export const someIterable: <A>(fa: Iterable<A>) => AsyncIterableOption<A> = (
  fa,
) => AI.fromIterable(pipe(fa, I.map(O.some)));

/**
 * @category constructors
 * @since 1.0.0
 */
export const someAsyncIterable: <A>(
  fa: AsyncIterable<A>,
) => AsyncIterableOption<A> = AI.map(O.some);

/**
 * @category constructors
 * @since 1.0.0
 */
export const someTask: <A>(a: Task<A>) => AsyncIterableOption<A> = (a) =>
  AI.fromTask(pipe(a, T.map(O.some)));

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromPredicate: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (a: A) => AsyncIterableOption<B>;
  <A>(predicate: Predicate<A>): <B extends A>(b: B) => AsyncIterableOption<B>;
  <A>(predicate: Predicate<A>): (a: A) => AsyncIterableOption<A>;
} = OT.fromPredicate(AI.Pointed);

// -------------------------------------------------------------------------------------
// conversions
// -------------------------------------------------------------------------------------

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromEither: <A>(fa: Either<unknown, A>) => AsyncIterableOption<A> =
  OT.fromEither(AI.Pointed);

/**
 * @category instances
 * @since 1.0.0
 */
export const FromEither: FromEither1<URI> = {
  URI,
  fromEither,
};

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromOption: <A>(fa: Option<A>) => AsyncIterableOption<A> = AI.of;

/**
 * Reads an `IterableOption` as an `AsyncIterableOption`, element for
 * element, `None`s included.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIterableOption: <A>(
  fa: IterableOption<A>,
) => AsyncIterableOption<A> = AI.fromIterable;

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromOptionK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => Option<B>,
) => (...a: A) => AsyncIterableOption<B> = /*#__PURE__*/ OT.fromOptionK(
  AI.Pointed,
);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromEitherK: <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => Either<E, B>,
) => (...a: A) => AsyncIterableOption<B> =
  /*#__PURE__*/ fromEitherK_(FromEither);

/**
 * @category constructors
 * @since 1.0.0
 */
export const someIO: <A>(fa: IO<A>) => AsyncIterableOption<A> = (fa) =>
  AI.fromIO(() => pipe(fa(), O.some));

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIO: <A>(fa: IO<A>) => AsyncIterableOption<A> = someIO;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIterable: <A>(fa: Iterable<A>) => AsyncIterableOption<A> =
  someIterable;

/**
 * Lifts an iterable of this library into an `AsyncIterableOption`. Convert an
 * async iterable from outside the library with `AsyncIterable.fromAsyncIterable`
 * first.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromAsyncIterable: <A>(
  fa: AsyncIterable<A>,
) => AsyncIterableOption<A> = someAsyncIterable;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromAsyncIterableEither = <E, A>(
  fa: AsyncIterableEither<E, A>,
): AsyncIterableOption<A> => pipe(fa, AI.map(O.fromEither));

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromTask: <A>(fa: Task<A>) => AsyncIterableOption<A> = someTask;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromTaskEither: <_, A>(
  fa: TaskEither<_, A>,
) => AsyncIterableOption<A> = (fa) =>
  AI.fromTask(pipe(fa, T.map(O.fromEither)));

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromTaskEitherK = <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => TaskEither<E, B>,
): ((...a: A) => AsyncIterableOption<B>) => flow(f, fromTaskEither);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromTaskOption: <A>(
  fa: TO.TaskOption<A>,
) => AsyncIterableOption<A> = (fa) => AI.fromTask(fa);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromTaskOptionK = <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => TaskOption<B>,
): ((...a: A) => AsyncIterableOption<B>) => flow(f, fromTaskOption);

/**
 * @category pattern matching
 * @since 1.0.0
 */
export const match: <B, A>(
  onNone: () => B,
  onSome: (a: A) => B,
) => (ma: AsyncIterableOption<A>) => AsyncIterable<B> = OT.match(AI.Functor);

/**
 * Less strict version of [`match`](#match).
 *
 * The `W` suffix (short for **W**idening) means that the handler return types will be merged.
 *
 * @category pattern matching
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const matchW: <B, A, C>(
  onNone: () => B,
  onSome: (a: A) => C,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => (ma: AsyncIterableOption<A>) => AsyncIterable<B | C> = match as any;

/**
 * The `E` suffix (short for **E**ffect) means that the handlers return an effect (`Task`).
 *
 * @category pattern matching
 * @since 1.0.0
 */
export function matchE<A, B>(
  onNone: () => T.Task<B>,
  onSome: (a: A) => Task<B>,
) {
  return AI.flatMapTask<Option<A>, B>(O.match(onNone, onSome));
}

/**
 * Less strict version of [`matchE`](#matche).
 *
 * The `W` suffix (short for **W**idening) means that the handler return types will be merged.
 *
 * @category pattern matching
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const matchEW: <B, C, A>(
  onNone: () => Task<B>,
  onSome: (a: A) => Task<C>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => (fa: AsyncIterableOption<A>) => AsyncIterable<B | C> = matchE as any;

/**
 * @category error handling
 * @since 1.0.0
 */
export function getOrElse<A>(
  onNone: LazyArg<A>,
): (fa: AsyncIterableOption<A>) => AsyncIterable<A> {
  return AI.map(O.getOrElse(onNone));
}

/**
 * Less strict version of [`getOrElse`](#getorelse).
 *
 * The `W` suffix (short for **W**idening) means that the handler return type will be merged.
 *
 * @category error handling
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const getOrElseW: <B>(
  onNone: LazyArg<B>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => <A>(ma: AsyncIterableOption<A>) => AsyncIterable<A | B> = getOrElse as any;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromNullable: <A>(a: A) => AsyncIterableOption<NonNullable<A>> =
  OT.fromNullable(AI.Pointed);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromNullableK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => B | null | undefined,
) => (...a: A) => AsyncIterableOption<NonNullable<B>> =
  /*#__PURE__*/ OT.fromNullableK(AI.Pointed);

/**
 * @category interop
 * @since 1.0.0
 */
export function tryCatch<A>(fa: AsyncIterable<A>): AsyncIterableOption<A> {
  const pull = consume(fa);

  return fromPull(() =>
    pull().then(
      (maybeA) => (O.isSome(maybeA) ? O.some(O.some(maybeA.value)) : O.none),
      () => O.some(O.none),
    ),
  );
}

/**
 * `map` can be used to turn functions `(a: A) => B` into functions `(fa: F<A>) => F<B>` whose argument and return types
 * use the type constructor `F` to represent some computational context.
 *
 * @category mapping
 * @since 1.0.0
 */
export const map: <A, B>(
  f: (a: A) => B,
) => (fa: AsyncIterableOption<A>) => AsyncIterableOption<B> = OT.map(
  AI.Functor,
);

/**
 * Same as [`map`](#map), but passing also the index to the iterating
 * function: the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category mapping
 * @since 1.0.0
 */
export const mapWithIndex =
  <A, B>(f: (i: number, a: A) => B) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> =>
    pipe(
      fa,
      AI.mapWithIndex((i, oa: Option<A>) =>
        O.isNone(oa) ? oa : O.some(f(i, oa.value)),
      ),
    );

/**
 * @since 1.0.0
 * @category apply
 */
export const ap: <A>(
  fa: AsyncIterableOption<A>,
) => <B>(fab: AsyncIterableOption<(a: A) => B>) => AsyncIterableOption<B> =
  OT.ap(AI.Apply);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap: {
  <A, B>(
    f: (a: A) => AsyncIterableOption<B>,
  ): (ma: AsyncIterableOption<A>) => AsyncIterableOption<B>;
  <A, B>(
    ma: AsyncIterableOption<A>,
    f: (a: A) => AsyncIterableOption<B>,
  ): AsyncIterableOption<B>;
} = dual(2, flatMap_(AI.Monad));

/**
 * Same as [`flatMap`](#flatmap), but passing also the index to the iterating
 * function: the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapWithIndex =
  <A, B>(f: (i: number, a: A) => AsyncIterableOption<B>) =>
  (ma: AsyncIterableOption<A>): AsyncIterableOption<B> =>
    pipe(
      ma,
      AI.flatMapWithIndex((i, oa: Option<A>): AsyncIterable<Option<B>> =>
        O.isNone(oa) ? AI.of(oa) : f(i, oa.value),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIterable =
  <A, B>(f: (a: A) => Iterable<B>) =>
  (ma: AsyncIterableOption<A>): AsyncIterableOption<B> =>
    pipe(
      ma,
      AI.flatMapIterable((o) =>
        O.isNone(o) ? I.of(o) : pipe(o.value, f, I.map(O.some)),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapEither =
  <E, A, B>(f: (a: A) => Either<E, B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(pipe(a, O.flatMap(flow(f, O.fromEither))));
    });
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapOption =
  <A, B>(f: (a: A) => Option<B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(pipe(a, O.flatMap(f)));
    });
  };

/**
 * The index is the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskWithIndex =
  <A, B>(f: (i: number, a: A) => T.Task<B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> =>
    pipe(
      fa,
      AI.flatMapTaskWithIndex((i, oa: Option<A>): T.Task<Option<B>> =>
        O.isNone(oa) ? T.of(oa) : pipe(f(i, oa.value), T.map(O.some)),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTask = <A, B>(f: (a: A) => T.Task<B>) =>
  flatMapTaskWithIndex((_, a: A) => f(a));

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskEither =
  <E, A, B>(f: (a: A) => TE.TaskEither<E, B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(O.isNone(a) ? a : O.fromEither(await f(a.value)()));
    });
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskOption =
  <A, B>(f: (a: A) => TO.TaskOption<B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(O.isNone(a) ? a : await f(a.value)());
    });
  };

/**
 * Turns each `Some` into a `Some` of `f`'s result, or `None` where `f` gives
 * `null` or `undefined`.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapNullable =
  <A, B>(f: (a: A) => B | null | undefined) =>
  (self: AsyncIterableOption<A>): AsyncIterableOption<NonNullable<B>> =>
    pipe(
      self,
      AI.map((oa: Option<A>): Option<NonNullable<B>> =>
        O.isNone(oa) ? oa : O.fromNullable(f(oa.value)),
      ),
    );

/**
 * Runs the `IO` for each `Some` and gives its result.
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
  mma: AsyncIterableOption<AsyncIterableOption<A>>,
) => AsyncIterableOption<A> = flatMap(identity);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flattenIterable: <A>(
  mma: AsyncIterableOption<Iterable<A>>,
) => AsyncIterableOption<A> = flatMapIterable(identity);

/**
 * Same as [`filter`](#filter), but passing also the index to the iterating
 * function.
 *
 * The index is the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterWithIndex: {
  <A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: AsyncIterableOption<B>) => AsyncIterableOption<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<A>;
} =
  <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<A> =>
    pullFilterMap(fa, (i, oa) =>
      O.isNone(oa) || predicateWithIndex(i, oa.value) ? O.some(oa) : O.none,
    );

/**
 * Drops the `Some` values that fail the predicate. `None` values stay, so
 * the folds still stop at them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filter: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<B>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: AsyncIterableOption<B>) => AsyncIterableOption<B>;
  <A>(
    predicate: Predicate<A>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<A>;
} = <A>(predicate: Predicate<A>) => filterWithIndex<A>((_, a) => predicate(a));

/**
 * The index is the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterTaskWithIndex: {
  <A>(
    predicateWithIndex: AI.PredicateTaskWithIndex<number, A>,
  ): <B extends A>(fb: AsyncIterableOption<B>) => AsyncIterableOption<B>;
  <A>(
    predicateWithIndex: AI.PredicateTaskWithIndex<number, A>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<A>;
} =
  <A>(predicateWithIndex: AI.PredicateTaskWithIndex<number, A>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<A> =>
    pullFilterMap(fa, async (i, oa) =>
      O.isNone(oa) || (await predicateWithIndex(i, oa.value)())
        ? O.some(oa)
        : O.none,
    );

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterTask: {
  <A>(
    predicate: AI.PredicateTask<A>,
  ): <B extends A>(fb: AsyncIterableOption<B>) => AsyncIterableOption<B>;
  <A>(
    predicate: AI.PredicateTask<A>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<A>;
} = <A>(predicate: AI.PredicateTask<A>) =>
  filterTaskWithIndex<A>((_, a) => predicate(a));

/**
 * Same as [`filterMap`](#filtermap), but passing also the index to the
 * iterating function.
 *
 * The index is the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapWithIndex =
  <A, B>(f: (i: number, a: A) => Option<B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> =>
    pullFilterMap(fa, (i, oa): Option<Option<B>> =>
      O.isNone(oa) ? O.some(oa) : pipe(f(i, oa.value), O.map(O.some)),
    );

/**
 * Maps the `Some` values and drops those `f` gives `None` for. `None` values
 * stay, so the folds still stop at them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMap = <A, B>(f: (a: A) => Option<B>) =>
  filterMapWithIndex<A, B>((_, a) => f(a));

/**
 * The index is the element's position in the stream, `None`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTaskWithIndex =
  <A, B>(f: (i: number, a: A) => Task<Option<B>>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> =>
    pullFilterMap(fa, async (i, oa): Promise<Option<Option<B>>> =>
      O.isNone(oa) ? O.some(oa) : pipe(await f(i, oa.value)(), O.map(O.some)),
    );

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTask = <A, B>(f: (a: A) => Task<Option<B>>) =>
  filterMapTaskWithIndex<A, B>((_, a) => f(a));

/**
 * Unwraps the `Some(Some(a))` values and drops the `Some(None)` ones. `None`
 * values stay, so the folds still stop at them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const compact: <A>(
  fa: AsyncIterableOption<Option<A>>,
) => AsyncIterableOption<A> = /*#__PURE__*/ filterMap(identity);

/**
 * Splits the stream in two with one read of it: `left` gets the `Some`
 * values `f` gives as `Left`, `right` those it gives as `Right`. Each `None`
 * goes to both halves, so the folds of both stop at it, and `partition`
 * equals the two filters. The index is the element's position in the stream,
 * `None`s included.
 *
 * Both halves pull from the one read, as with
 * [`AsyncIterable.partitionMapWithIndex`](./AsyncIterable.ts.html#partitionmapwithindex):
 * elements a half reads for the other wait in a buffer until that half takes
 * them, so a half read far ahead of the other, or the other never read, keeps
 * the other's elements in memory.
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMapWithIndex =
  <A, B, C>(f: (i: number, a: A) => Either<B, C>) =>
  (
    fa: AsyncIterableOption<A>,
  ): Separated<AsyncIterableOption<B>, AsyncIterableOption<C>> => {
    const [lefts, rights] = splitAsync(
      fa,
      (i, oa): Route<Option<B>, Option<C>> => {
        if (O.isNone(oa)) {
          return [O.some(O.none), O.some(O.none)];
        }
        const bc = f(i, oa.value);
        return isLeft(bc)
          ? [O.some(O.some(bc.left)), O.none]
          : [O.none, O.some(O.some(bc.right))];
      },
    );
    return { left: lefts, right: rights };
  };

/**
 * Splits the stream in two with one read of it. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMap = <A, B, C>(f: (a: A) => Either<B, C>) =>
  partitionMapWithIndex<A, B, C>((_, a) => f(a));

/**
 * Splits the stream in two with one read of it: `left` gets the `Some`
 * values that fail the predicate, `right` those that pass, and both get each
 * `None`. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionWithIndex: {
  <A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (
    fa: AsyncIterableOption<A>,
  ) => Separated<AsyncIterableOption<A>, AsyncIterableOption<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(
    fb: AsyncIterableOption<B>,
  ) => Separated<AsyncIterableOption<B>, AsyncIterableOption<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (
    fa: AsyncIterableOption<A>,
  ) => Separated<AsyncIterableOption<A>, AsyncIterableOption<A>>;
} = <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  partitionMapWithIndex<A, A, A>((i, a) =>
    predicateWithIndex(i, a) ? right(a) : left(a),
  );

/**
 * Splits the stream in two with one read of it: `left` gets the `Some`
 * values that fail the predicate, `right` those that pass, and both get each
 * `None`. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partition: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (
    fa: AsyncIterableOption<A>,
  ) => Separated<AsyncIterableOption<A>, AsyncIterableOption<B>>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(
    fb: AsyncIterableOption<B>,
  ) => Separated<AsyncIterableOption<B>, AsyncIterableOption<B>>;
  <A>(
    predicate: Predicate<A>,
  ): (
    fa: AsyncIterableOption<A>,
  ) => Separated<AsyncIterableOption<A>, AsyncIterableOption<A>>;
} = <A>(predicate: Predicate<A>) =>
  partitionWithIndex<A>((_, a) => predicate(a));

/**
 * Splits a stream of `Some(Either)` values into the `Left` and the `Right`
 * values, with one read of it; each `None` goes to both halves. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const separate: <A, B>(
  fa: AsyncIterableOption<Either<A, B>>,
) => Separated<AsyncIterableOption<A>, AsyncIterableOption<B>> =
  /*#__PURE__*/ partitionMap(identity);

/**
 * @category instances
 * @since 1.0.0
 */
export const Pointed: Pointed1<URI> = { URI, of };

/**
 * @category instances
 * @since 1.0.0
 */
export const Functor: Functor1<URI> = {
  URI,
  map: (fa, f) => pipe(fa, map(f)),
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
  filter: <A>(fa: AsyncIterableOption<A>, predicate: Predicate<A>) =>
    filter(predicate)(fa),
  filterMap: (fa, f) => filterMap(f)(fa),
  partition: <A>(fa: AsyncIterableOption<A>, predicate: Predicate<A>) =>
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
    fa: AsyncIterableOption<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => filterWithIndex(predicateWithIndex)(fa),
  filterMapWithIndex: (fa, f) => filterMapWithIndex(f)(fa),
  partitionWithIndex: <A>(
    fa: AsyncIterableOption<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => partitionWithIndex(predicateWithIndex)(fa),
  partitionMapWithIndex: (fa, f) => partitionMapWithIndex(f)(fa),
};

/**
 * Maps the value to the specified constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const as: {
  <A>(a: A): <_>(self: AsyncIterableOption<_>) => AsyncIterableOption<A>;
  <_, A>(self: AsyncIterableOption<_>, a: A): AsyncIterableOption<A>;
} = dual(2, as_(Functor));

/**
 * Maps the `Some` value of this `TaskOption` to the void constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const asUnit: <_>(
  self: AsyncIterableOption<_>,
) => AsyncIterableOption<void> = asUnit_(Functor);

/**
 * @category mapping
 * @since 1.0.0
 */
export const flap = /*#__PURE__*/ flap_(Functor);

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
export const FromIO: FromIO1<URI> = {
  URI,
  fromIO,
};

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromIOK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => IO<B>,
) => (...a: A) => AsyncIterableOption<B> = /*#__PURE__*/ fromIOK_(FromIO);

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
 * @category lifting
 * @since 1.0.0
 */
export const fromTaskK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => T.Task<B>,
) => (...a: A) => AsyncIterableOption<B> = /*#__PURE__*/ fromTaskK_(FromTask);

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
export const throwError: MonadThrow1<URI>["throwError"] = none;

/**
 * @category instances
 * @since 1.0.0
 */
export const MonadThrow: MonadThrow1<URI> = {
  ...Monad,
  throwError,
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
 * Less strict version of [`alt`](#alt).
 *
 * The `W` suffix (short for **W**idening) means that the return types will be
 * merged.
 *
 * @category error handling
 * @since 1.0.0
 */
export const altW =
  <B>(second: LazyArg<AsyncIterableOption<B>>) =>
  <A>(first: AsyncIterableOption<A>): AsyncIterableOption<A | B> =>
    pipe(
      first,
      AI.flatMap((oa: Option<A>): AsyncIterable<Option<A | B>> =>
        O.isNone(oa) ? second() : AI.of(oa),
      ),
    );

/**
 * Replaces each `None` with the elements of `second()`: `second` is called
 * once for every `None`, and its elements, `None`s included, take the
 * `None`'s place. The `Some` values pass through.
 *
 * Under parallel pulls the elements come as their reads finish, as
 * `flatMap`'s do.
 *
 * @category error handling
 * @since 1.0.0
 */
export const alt: <A>(
  second: LazyArg<AsyncIterableOption<A>>,
) => (first: AsyncIterableOption<A>) => AsyncIterableOption<A> = altW;

/**
 * @category instances
 * @since 1.0.0
 */
export const Alt: Alt1<URI> = {
  ...Functor,
  alt: (fa, that) => alt(that)(fa),
};

/**
 * There is no `Alternative` instance: `alt` replaces each `None` while `ap`
 * pairs every function with every value, so `ap` does not distribute over
 * `alt` as the `Alternative` laws require.
 *
 * @category instances
 * @since 1.0.0
 */
export const Zero: Zero1<URI> = {
  URI,
  zero,
};

/**
 * `Some(undefined)` when `b` holds, and `None` when it doesn't.
 *
 * @category do notation
 * @since 1.0.0
 */
export const guard: (b: boolean) => AsyncIterableOption<void> =
  /*#__PURE__*/ guard_(Zero, Pointed);

/**
 * Composes computations in sequence, using the return value of one computation to determine the next computation and
 * keeping only the result of the first.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tap: {
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => AsyncIterableOption<_>,
  ): AsyncIterableOption<A>;
  <A, _>(
    f: (a: A) => AsyncIterableOption<_>,
  ): (self: AsyncIterableOption<A>) => AsyncIterableOption<A>;
} = /*#__PURE__*/ dual(2, tap_(Chain));

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapEither: {
  <A, E, _>(
    f: (a: A) => Either<E, _>,
  ): (self: AsyncIterableOption<A>) => AsyncIterableOption<A>;
  <A, E, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => Either<E, _>,
  ): AsyncIterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, E, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => Either<E, _>,
  ): AsyncIterableOption<A> =>
    pipe(
      self,
      AI.map(O.flatMap((a: A) => (isLeft(f(a)) ? O.none : O.some(a)))),
    ),
);

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapIO: {
  <A, _>(
    f: (a: A) => IO<_>,
  ): (self: AsyncIterableOption<A>) => AsyncIterableOption<A>;
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => IO<_>,
  ): AsyncIterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => IO<_>,
  ): AsyncIterableOption<A> =>
    pipe(
      self,
      map((a: A) => {
        f(a)();
        return a;
      }),
    ),
);

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapTask: {
  <A, _>(
    f: (a: A) => Task<_>,
  ): (self: AsyncIterableOption<A>) => AsyncIterableOption<A>;
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => Task<_>,
  ): AsyncIterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => Task<_>,
  ): AsyncIterableOption<A> =>
    pipe(
      self,
      flatMapTask((a: A) => () => f(a)().then(() => a)),
    ),
);

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapTaskEither: {
  <A, _E, _B>(
    f: (a: A) => TaskEither<_E, _B>,
  ): (self: AsyncIterableOption<A>) => AsyncIterableOption<A>;
  <A, _E, _B>(
    self: AsyncIterableOption<A>,
    f: (a: A) => TaskEither<_E, _B>,
  ): AsyncIterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _E, _B>(
    self: AsyncIterableOption<A>,
    f: (a: A) => TaskEither<_E, _B>,
  ): AsyncIterableOption<A> =>
    pipe(
      self,
      flatMapTaskEither(
        (a: A) => () =>
          f(a)().then((result): Either<_E, A> =>
            isLeft(result) ? result : right(a),
          ),
      ),
    ),
);

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapTaskOption: {
  <A, _>(
    f: (a: A) => TaskOption<_>,
  ): (self: AsyncIterableOption<A>) => AsyncIterableOption<A>;
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => TaskOption<_>,
  ): AsyncIterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _>(
    self: AsyncIterableOption<A>,
    f: (a: A) => TaskOption<_>,
  ): AsyncIterableOption<A> =>
    pipe(
      self,
      flatMapTaskOption((a: A) => () => f(a)().then(O.as(a))),
    ),
);

/**
 * @category do notation
 * @since 1.0.0
 */
export const Do: AsyncIterableOption<{}> = /*#__PURE__*/ of({});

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
 * Collects the `Some` values into an Iterable, stopping at the first `None`,
 * the way the `AsyncIterableEither` folds stop at the first `Left`.
 * See [`toArrayPar`](#toarraypar) for details, including the order and
 * `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export function toIterablePar<A>(limit: number, options?: AI.OrderOptions) {
  return flow(toArrayPar<A>(limit, options), T.map(I.fromReadonlyArray));
}

/**
 * Same as [`toIterablePar`](#toiterablepar).
 *
 * @deprecated Use [`toIterablePar`](#toiterablepar). Kept as an alias, to be removed in 2.0.0.
 * @category folding
 * @since 1.0.0
 */
export function toIterableLimited<A>(limit: number, options?: AI.OrderOptions) {
  return toIterablePar<A>(limit, options);
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toIterableSeq<A>() {
  return toIterablePar<A>(1);
}

/**
 * Collects the `Some` values into an Array, stopping at the first `None`,
 * the way the `AsyncIterableEither` folds stop at the first `Left`.
 * A `None` (for example an error caught by `tryCatch`) ends the fold, and
 * no new pull starts after it.
 *
 * By default values come as their pulls finish, and the fold stops at the
 * first `None` to arrive. With `{ keepOrder: true }` values come in the order
 * their pulls started, and "first" means first in that order, so for a source
 * read directly, or through one-to-one combinators, the result is the same as
 * `toArraySeq`: every value before the first `None`, in source order.
 *
 * To skip `None` values and keep going instead, collect with
 * `AsyncIterable.toArraySeq()` and apply `Array.compact`.
 *
 * @category folding
 * @since 1.0.0
 */
export function toArrayPar<A>(
  limit: number,
  options?: AI.OrderOptions,
): (fa: AsyncIterableOption<A>) => Task<Array<A>> {
  return flow(
    collect<Option<A>>(limit, O.isSome, options?.keepOrder),
    T.map(({ values }) =>
      values.flatMap((a) => (O.isSome(a) ? [a.value] : [])),
    ),
  );
}

/**
 * Same as [`toArrayPar`](#toarraypar).
 *
 * @deprecated Use [`toArrayPar`](#toarraypar). Kept as an alias, to be removed in 2.0.0.
 * @category folding
 * @since 1.0.0
 */
export function toArrayLimited<A>(limit: number, options?: AI.OrderOptions) {
  return toArrayPar<A>(limit, options);
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toArraySeq<A>() {
  return toArrayPar<A>(1);
}

/**
 * Pulls up to `limit` elements at a time and reduces the `Some` values,
 * stopping at the first `None`, the way the `AsyncIterableEither` folds stop
 * at the first `Left`.
 *
 * By default `f` sees values as their pulls finish, and the fold stops at
 * the first `None` to arrive. With `{ keepOrder: true }` `f` sees them in the
 * order their pulls started, and "first" means first in that order, so for a
 * source read directly, or through one-to-one combinators, the result is the
 * same as [`reduceWithIndexSeq`](#reducewithindexseq)'s.
 *
 * The index is the order the element's pull started in, its position in the
 * stream for a source read directly.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceWithIndexPar<A, B>(
  b: B,
  f: (i: number, b: B, a: A) => B,
  limit: number,
  options?: AI.OrderOptions,
): (fa: AsyncIterableOption<A>) => Task<B> {
  return flow(
    reduceUntil<Option<A>, B>(
      limit,
      O.isSome,
      () => b,
      (i, b, oa) => (O.isSome(oa) ? f(i, b, oa.value) : b),
      options?.keepOrder,
    ),
    T.map(({ b }) => b),
  );
}

/**
 * Pulls up to `limit` elements at a time and reduces the `Some` values,
 * stopping at the first `None`. See
 * [`reduceWithIndexPar`](#reducewithindexpar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export function reducePar<A, B>(
  b: B,
  f: (b: B, a: A) => B,
  limit: number,
  options?: AI.OrderOptions,
): (fa: AsyncIterableOption<A>) => Task<B> {
  return reduceWithIndexPar<A, B>(b, (_, b, a) => f(b, a), limit, options);
}

/**
 * Reduces the `Some` values in source order, one pull at a time, and stops
 * at the first `None`.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceWithIndexSeq<A, B>(
  b: B,
  f: (i: number, b: B, a: A) => B,
): (fa: AsyncIterableOption<A>) => Task<B> {
  return reduceWithIndexPar(b, f, 1);
}

/**
 * Reduces the `Some` values in source order, one pull at a time, and stops
 * at the first `None`.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceSeq<A, B>(
  b: B,
  f: (b: B, a: A) => B,
): (fa: AsyncIterableOption<A>) => Task<B> {
  return reducePar(b, f, 1);
}

/**
 * Pulls up to `limit` elements at a time and combines the `Some` values,
 * stopping at the first `None`. See
 * [`reduceWithIndexPar`](#reducewithindexpar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexPar =
  <M>(M: Monoid<M>, limit: number, options?: AI.OrderOptions) =>
  <A>(f: (i: number, a: A) => M): ((fa: AsyncIterableOption<A>) => Task<M>) =>
    reduceWithIndexPar<A, M>(
      M.empty,
      (i, b, a) => M.concat(b, f(i, a)),
      limit,
      options,
    );

/**
 * Pulls up to `limit` elements at a time and combines the `Some` values,
 * stopping at the first `None`. See
 * [`reduceWithIndexPar`](#reducewithindexpar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapPar =
  <M>(M: Monoid<M>, limit: number, options?: AI.OrderOptions) =>
  <A>(f: (a: A) => M): ((fa: AsyncIterableOption<A>) => Task<M>) =>
    foldMapWithIndexPar(M, limit, options)((_, a: A) => f(a));

/**
 * Combines the `Some` values in source order, one pull at a time, and stops
 * at the first `None`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexSeq =
  <M>(M: Monoid<M>) =>
  <A>(f: (i: number, a: A) => M): ((fa: AsyncIterableOption<A>) => Task<M>) =>
    foldMapWithIndexPar(M, 1)(f);

/**
 * Combines the `Some` values in source order, one pull at a time, and stops
 * at the first `None`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapSeq =
  <M>(M: Monoid<M>) =>
  <A>(f: (a: A) => M): ((fa: AsyncIterableOption<A>) => Task<M>) =>
    foldMapWithIndexPar(M, 1)((_, a: A) => f(a));
