/**
 * Iterables of `Option` values: the sync `AsyncIterableOption`, with folds
 * that stop at a `None`.
 *
 * ```ts
 * export interface IterableOption<A> extends Iterable<Option<A>> {}
 * ```
 *
 * `IterableOption<A>` is the synchronous counterpart of
 * `AsyncIterableOption`: an iterable whose elements are each `Some` value of
 * type `A` or `None`. A `None` is one element, and the iterable goes on after
 * it; the folds stop at the first one.
 *
 * Like `Iterable`, every combinator is lazy and reads its source again each
 * time it is iterated, so a single-use source, such as a generator, gives
 * its elements to the first read only.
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
import { MonadThrow1 } from "fp-ts/lib/MonadThrow.js";
import { Monoid } from "fp-ts/lib/Monoid.js";
import * as O from "fp-ts/lib/Option.js";
import { Option } from "fp-ts/lib/Option.js";
import * as OT from "fp-ts/lib/OptionT.js";
import { Pointed1 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import { Separated } from "fp-ts/lib/Separated.js";
import { Zero1, guard as guard_ } from "fp-ts/lib/Zero.js";
import { LazyArg, flow, identity, pipe } from "fp-ts/lib/function.js";
import * as I from "./Iterable.js";
import * as IE from "./IterableEither.js";
import { asUnit as asUnit_, as as as_, dual, tap as tap_ } from "./internal.js";
import { flatMap as flatMap_ } from "./internalOption.js";
import { Route, splitSync } from "./internalSplit.js";

/**
 * @category model
 * @since 1.0.0
 */
export interface IterableOption<A> extends Iterable<Option<A>> {}

/**
 * @category type lambdas
 * @since 1.0.0
 */
export const URI = "IterableOption";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export type URI = typeof URI;

declare module "fp-ts/lib/HKT" {
  interface URItoKind<A> {
    readonly [URI]: IterableOption<A>;
  }
}

// -------------------------------------------------------------------------------------
// constructors
// -------------------------------------------------------------------------------------

/**
 * @category constructors
 * @since 1.0.0
 */
export const some: <A>(a: A) => IterableOption<A> = OT.some(I.Pointed);

/**
 * @category constructors
 * @since 1.0.0
 */
export const of: <A>(a: A) => IterableOption<A> = some;

/**
 * One `None`.
 *
 * @category constructors
 * @since 1.0.0
 */
export const zero: <A>() => IterableOption<A> = <A>() =>
  I.of<Option<A>>(O.none);

/**
 * @category constructors
 * @since 1.0.0
 */
export const none: () => IterableOption<never> = /*#__PURE__*/ zero;

/**
 * Every element of the iterable, as a `Some`.
 *
 * @category constructors
 * @since 1.0.0
 */
export const someIterable: <A>(fa: Iterable<A>) => IterableOption<A> = I.map(
  O.some,
);

/**
 * One `Some`, from running the `IO` each time the iterable is read.
 *
 * @category constructors
 * @since 1.0.0
 */
export const someIO: <A>(fa: IO<A>) => IterableOption<A> = (fa) =>
  I.fromIO(() => O.some(fa()));

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromPredicate: {
  <A, B extends A>(refinement: Refinement<A, B>): (a: A) => IterableOption<B>;
  <A>(predicate: Predicate<A>): <B extends A>(b: B) => IterableOption<B>;
  <A>(predicate: Predicate<A>): (a: A) => IterableOption<A>;
} = OT.fromPredicate(I.Pointed);

// -------------------------------------------------------------------------------------
// conversions
// -------------------------------------------------------------------------------------

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromEither: <A>(fa: Either<unknown, A>) => IterableOption<A> =
  OT.fromEither(I.Pointed);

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
export const fromOption: <A>(fa: Option<A>) => IterableOption<A> = I.of;

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromOptionK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => Option<B>,
) => (...a: A) => IterableOption<B> = /*#__PURE__*/ OT.fromOptionK(I.Pointed);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromEitherK: <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => Either<E, B>,
) => (...a: A) => IterableOption<B> = /*#__PURE__*/ fromEitherK_(FromEither);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIO: <A>(fa: IO<A>) => IterableOption<A> = someIO;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIterable: <A>(fa: Iterable<A>) => IterableOption<A> =
  someIterable;

/**
 * Each `Right` becomes a `Some`, and each `Left` a `None`.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIterableEither = <E, A>(
  fa: IE.IterableEither<E, A>,
): IterableOption<A> => pipe(fa, I.map(O.fromEither));

/**
 * @category pattern matching
 * @since 1.0.0
 */
export const match: <B, A>(
  onNone: () => B,
  onSome: (a: A) => B,
) => (ma: IterableOption<A>) => Iterable<B> = OT.match(I.Functor);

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
) => (ma: IterableOption<A>) => Iterable<B | C> = match as any;

/**
 * The `E` suffix (short for **E**ffect) means that the handlers return an
 * `IO`, which runs for each element.
 *
 * @category pattern matching
 * @since 1.0.0
 */
export function matchE<A, B>(
  onNone: () => IO<B>,
  onSome: (a: A) => IO<B>,
): (ma: IterableOption<A>) => Iterable<B> {
  return I.map((oa: Option<A>) => O.match(onNone, onSome)(oa)());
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
  onNone: () => IO<B>,
  onSome: (a: A) => IO<C>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => (fa: IterableOption<A>) => Iterable<B | C> = matchE as any;

/**
 * @category error handling
 * @since 1.0.0
 */
export function getOrElse<A>(
  onNone: LazyArg<A>,
): (fa: IterableOption<A>) => Iterable<A> {
  return I.map(O.getOrElse(onNone));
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
) => <A>(ma: IterableOption<A>) => Iterable<A | B> = getOrElse as any;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromNullable: <A>(a: A) => IterableOption<NonNullable<A>> =
  OT.fromNullable(I.Pointed);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromNullableK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => B | null | undefined,
) => (...a: A) => IterableOption<NonNullable<B>> =
  /*#__PURE__*/ OT.fromNullableK(I.Pointed);

/**
 * Reads an iterable that can throw: each element becomes a `Some`, and a
 * throw from the source becomes a last `None`. The iterable ends there, as
 * with [`IterableEither.tryCatch`](./IterableEither.ts.html#trycatch).
 *
 * @category interop
 * @since 1.0.0
 */
export function tryCatch<A>(fa: Iterable<A>): IterableOption<A> {
  return pipe(
    fa,
    IE.tryCatch<null, A>(() => null),
    I.map(O.fromEither),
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
) => (fa: IterableOption<A>) => IterableOption<B> = OT.map(I.Functor);

/**
 * Same as [`map`](#map), but passing also the index to the iterating
 * function: the element's position in the iterable, `None`s included.
 *
 * @category mapping
 * @since 1.0.0
 */
export const mapWithIndex =
  <A, B>(f: (i: number, a: A) => B) =>
  (fa: IterableOption<A>): IterableOption<B> =>
    pipe(
      fa,
      I.mapWithIndex((i, oa: Option<A>) =>
        O.isNone(oa) ? oa : O.some(f(i, oa.value)),
      ),
    );

/**
 * @category apply
 * @since 1.0.0
 */
export const ap: <A>(
  fa: IterableOption<A>,
) => <B>(fab: IterableOption<(a: A) => B>) => IterableOption<B> = OT.ap(
  I.Apply,
);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap: {
  <A, B>(
    f: (a: A) => IterableOption<B>,
  ): (ma: IterableOption<A>) => IterableOption<B>;
  <A, B>(
    ma: IterableOption<A>,
    f: (a: A) => IterableOption<B>,
  ): IterableOption<B>;
} = dual(2, flatMap_(I.Monad));

/**
 * Same as [`flatMap`](#flatmap), but passing also the index to the iterating
 * function: the element's position in the iterable, `None`s included.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapWithIndex =
  <A, B>(f: (i: number, a: A) => IterableOption<B>) =>
  (ma: IterableOption<A>): IterableOption<B> =>
    pipe(
      ma,
      I.flatMapWithIndex((i, oa: Option<A>): Iterable<Option<B>> =>
        O.isNone(oa) ? I.of(oa) : f(i, oa.value),
      ),
    );

/**
 * Replaces each `Some` with the elements of `f`'s iterable, as `Some`s.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIterable =
  <A, B>(f: (a: A) => Iterable<B>) =>
  (ma: IterableOption<A>): IterableOption<B> =>
    pipe(
      ma,
      I.flatMap((o: Option<A>) =>
        O.isNone(o) ? I.of(o) : pipe(o.value, f, I.map(O.some)),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapEither =
  <E, A, B>(f: (a: A) => Either<E, B>) =>
  (fa: IterableOption<A>): IterableOption<B> =>
    pipe(fa, I.map(O.flatMap(flow(f, O.fromEither))));

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapOption =
  <A, B>(f: (a: A) => Option<B>) =>
  (fa: IterableOption<A>): IterableOption<B> =>
    pipe(fa, I.map(O.flatMap(f)));

/**
 * Turns each `Some` into a `Some` of `f`'s result, or `None` where `f` gives
 * `null` or `undefined`.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapNullable =
  <A, B>(f: (a: A) => B | null | undefined) =>
  (self: IterableOption<A>): IterableOption<NonNullable<B>> =>
    pipe(
      self,
      I.map((oa: Option<A>): Option<NonNullable<B>> =>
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
  mma: IterableOption<IterableOption<A>>,
) => IterableOption<A> = flatMap(identity);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flattenIterable: <A>(
  mma: IterableOption<Iterable<A>>,
) => IterableOption<A> = flatMapIterable(identity);

/**
 * Same as [`filter`](#filter), but passing also the index to the iterating
 * function: the element's position in the iterable, `None`s included.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterWithIndex: {
  <A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: IterableOption<A>) => IterableOption<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: IterableOption<B>) => IterableOption<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: IterableOption<A>) => IterableOption<A>;
} = <A>(
  predicateWithIndex: PredicateWithIndex<number, A>,
): ((fa: IterableOption<A>) => IterableOption<A>) =>
  I.filterWithIndex(
    (i, oa: Option<A>) => O.isNone(oa) || predicateWithIndex(i, oa.value),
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
  ): (fa: IterableOption<A>) => IterableOption<B>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: IterableOption<B>) => IterableOption<B>;
  <A>(predicate: Predicate<A>): (fa: IterableOption<A>) => IterableOption<A>;
} = <A>(predicate: Predicate<A>) => filterWithIndex<A>((_, a) => predicate(a));

/**
 * Same as [`filterMap`](#filtermap), but passing also the index to the
 * iterating function: the element's position in the iterable, `None`s
 * included.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapWithIndex =
  <A, B>(f: (i: number, a: A) => Option<B>) =>
  (fa: IterableOption<A>): IterableOption<B> =>
    pipe(
      fa,
      I.filterMapWithIndex((i, oa: Option<A>): Option<Option<B>> =>
        O.isNone(oa) ? O.some(oa) : pipe(f(i, oa.value), O.map(O.some)),
      ),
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
 * Unwraps the `Some(Some(a))` values and drops the `Some(None)` ones. `None`
 * values stay, so the folds still stop at them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const compact: <A>(fa: IterableOption<Option<A>>) => IterableOption<A> =
  /*#__PURE__*/ filterMap(identity);

/**
 * Splits the iterable in two with one read of it: `left` gets the `Some`
 * values `f` gives as `Left`, `right` those it gives as `Right`. Each `None`
 * goes to both halves, so the folds of both stop at it, and `partition`
 * equals the two filters. The index is the element's position in the
 * iterable, `None`s included.
 *
 * Both halves share the read, as with
 * [`Iterable.partitionMapWithIndex`](./Iterable.ts.html#partitionmapwithindex):
 * elements a half reads for the other wait in a buffer until that half takes
 * them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMapWithIndex =
  <A, B, C>(f: (i: number, a: A) => Either<B, C>) =>
  (fa: IterableOption<A>): Separated<IterableOption<B>, IterableOption<C>> => {
    const [lefts, rights] = splitSync(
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
 * Splits the iterable in two with one read of it. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMap = <A, B, C>(f: (a: A) => Either<B, C>) =>
  partitionMapWithIndex<A, B, C>((_, a) => f(a));

/**
 * Splits the iterable in two with one read of it: `left` gets the `Some`
 * values that fail the predicate, `right` those that pass, and both get each
 * `None`. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionWithIndex: {
  <A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: IterableOption<A>) => Separated<IterableOption<A>, IterableOption<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(
    fb: IterableOption<B>,
  ) => Separated<IterableOption<B>, IterableOption<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: IterableOption<A>) => Separated<IterableOption<A>, IterableOption<A>>;
} = <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  partitionMapWithIndex<A, A, A>((i, a) =>
    predicateWithIndex(i, a) ? right(a) : left(a),
  );

/**
 * Splits the iterable in two with one read of it: `left` gets the `Some`
 * values that fail the predicate, `right` those that pass, and both get each
 * `None`. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partition: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: IterableOption<A>) => Separated<IterableOption<A>, IterableOption<B>>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(
    fb: IterableOption<B>,
  ) => Separated<IterableOption<B>, IterableOption<B>>;
  <A>(
    predicate: Predicate<A>,
  ): (fa: IterableOption<A>) => Separated<IterableOption<A>, IterableOption<A>>;
} = <A>(predicate: Predicate<A>) =>
  partitionWithIndex<A>((_, a) => predicate(a));

/**
 * Splits an iterable of `Some(Either)` values into the `Left` and the
 * `Right` values, with one read of it; each `None` goes to both halves. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const separate: <A, B>(
  fa: IterableOption<Either<A, B>>,
) => Separated<IterableOption<A>, IterableOption<B>> =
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
  filter: <A>(fa: IterableOption<A>, predicate: Predicate<A>) =>
    filter(predicate)(fa),
  filterMap: (fa, f) => filterMap(f)(fa),
  partition: <A>(fa: IterableOption<A>, predicate: Predicate<A>) =>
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
    fa: IterableOption<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => filterWithIndex(predicateWithIndex)(fa),
  filterMapWithIndex: (fa, f) => filterMapWithIndex(f)(fa),
  partitionWithIndex: <A>(
    fa: IterableOption<A>,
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
  <A>(a: A): <_>(self: IterableOption<_>) => IterableOption<A>;
  <_, A>(self: IterableOption<_>, a: A): IterableOption<A>;
} = dual(2, as_(Functor));

/**
 * Maps each `Some` value to the void constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const asUnit: <_>(self: IterableOption<_>) => IterableOption<void> =
  asUnit_(Functor);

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
) => (...a: A) => IterableOption<B> = /*#__PURE__*/ fromIOK_(FromIO);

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
 * Less strict version of [`alt`](#alt).
 *
 * The `W` suffix (short for **W**idening) means that the return types will be
 * merged.
 *
 * @category error handling
 * @since 1.0.0
 */
export const altW =
  <B>(second: LazyArg<IterableOption<B>>) =>
  <A>(first: IterableOption<A>): IterableOption<A | B> =>
    pipe(
      first,
      I.flatMap((oa: Option<A>): Iterable<Option<A | B>> =>
        O.isNone(oa) ? second() : I.of(oa),
      ),
    );

/**
 * Replaces each `None` with the elements of `second()`: `second` is called
 * once for every `None`, and its elements, `None`s included, take the
 * `None`'s place. The `Some` values pass through.
 *
 * @category error handling
 * @since 1.0.0
 */
export const alt: <A>(
  second: LazyArg<IterableOption<A>>,
) => (first: IterableOption<A>) => IterableOption<A> = altW;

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
export const guard: (b: boolean) => IterableOption<void> = /*#__PURE__*/ guard_(
  Zero,
  Pointed,
);

/**
 * Composes computations in sequence, using the return value of one computation to determine the next computation and
 * keeping only the result of the first.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tap: {
  <A, _>(
    self: IterableOption<A>,
    f: (a: A) => IterableOption<_>,
  ): IterableOption<A>;
  <A, _>(
    f: (a: A) => IterableOption<_>,
  ): (self: IterableOption<A>) => IterableOption<A>;
} = /*#__PURE__*/ dual(2, tap_(Chain));

/**
 * Checks each `Some` with `f`: a `Left` turns it into `None`, a `Right`
 * keeps the value.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tapEither: {
  <A, E, _>(
    f: (a: A) => Either<E, _>,
  ): (self: IterableOption<A>) => IterableOption<A>;
  <A, E, _>(
    self: IterableOption<A>,
    f: (a: A) => Either<E, _>,
  ): IterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, E, _>(
    self: IterableOption<A>,
    f: (a: A) => Either<E, _>,
  ): IterableOption<A> =>
    pipe(self, I.map(O.flatMap((a: A) => (isLeft(f(a)) ? O.none : O.some(a))))),
);

/**
 * Runs the `IO` for each `Some`, keeping the value.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tapIO: {
  <A, _>(f: (a: A) => IO<_>): (self: IterableOption<A>) => IterableOption<A>;
  <A, _>(self: IterableOption<A>, f: (a: A) => IO<_>): IterableOption<A>;
} = /*#__PURE__*/ dual(
  2,
  <A, _>(self: IterableOption<A>, f: (a: A) => IO<_>): IterableOption<A> =>
    pipe(
      self,
      map((a: A) => {
        f(a)();
        return a;
      }),
    ),
);

// -------------------------------------------------------------------------------------
// do notation
// -------------------------------------------------------------------------------------

/**
 * @category do notation
 * @since 1.0.0
 */
export const Do: IterableOption<{}> = /*#__PURE__*/ of({});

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
export const apS = apS_(Apply);

// -------------------------------------------------------------------------------------
// folding
// -------------------------------------------------------------------------------------

/**
 * Reduces the `Some` values before the first `None`, in order; the iterable
 * is not read past it. The index is the element's position in the iterable.
 *
 * @category folding
 * @since 1.0.0
 */
export const reduceWithIndex =
  <A, B>(b: B, f: (i: number, b: B, a: A) => B) =>
  (fa: IterableOption<A>): B => {
    let i = 0;
    let out = b;
    for (const oa of fa) {
      if (O.isNone(oa)) {
        return out;
      }
      out = f(i++, out, oa.value);
    }
    return out;
  };

/**
 * Reduces the `Some` values before the first `None`, in order.
 *
 * @category folding
 * @since 1.0.0
 */
export const reduce = <A, B>(
  b: B,
  f: (b: B, a: A) => B,
): ((fa: IterableOption<A>) => B) =>
  reduceWithIndex<A, B>(b, (_, b, a) => f(b, a));

/**
 * Combines the `Some` values before the first `None`, in order.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndex =
  <M>(M: Monoid<M>) =>
  <A>(f: (i: number, a: A) => M): ((fa: IterableOption<A>) => M) =>
    reduceWithIndex<A, M>(M.empty, (i, b, a) => M.concat(b, f(i, a)));

/**
 * Combines the `Some` values before the first `None`, in order.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMap =
  <M>(M: Monoid<M>) =>
  <A>(f: (a: A) => M): ((fa: IterableOption<A>) => M) =>
    foldMapWithIndex(M)((_, a: A) => f(a));

/**
 * Collects the `Some` values before the first `None` into an Array, in
 * order; the iterable is not read past it.
 *
 * @category folding
 * @since 1.0.0
 */
export const toArray = <A>(fa: IterableOption<A>): Array<A> =>
  pipe(
    fa,
    reduce([] as Array<A>, (out, a) => {
      out.push(a);
      return out;
    }),
  );
