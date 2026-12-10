/**
 * Iterables of `Either` values: the sync `AsyncIterableEither`, with folds
 * that stop at a `Left`.
 *
 * ```ts
 * export interface IterableEither<E, A> extends Iterable<Either<E, A>> {}
 * ```
 *
 * `IterableEither<E, A>` is the synchronous counterpart of
 * `AsyncIterableEither`: an iterable whose elements are each either a value
 * of type `A` or an error of type `E`. An error is one element, and the
 * iterable goes on after it; the folds stop at the first one.
 *
 * Like `Iterable`, every combinator is lazy and reads its source again each
 * time it is iterated, so a single-use source, such as a generator, gives
 * its elements to the first read only.
 *
 * @since 1.0.0
 */
import { Alt2 } from "fp-ts/lib/Alt.js";
import { Applicative2 } from "fp-ts/lib/Applicative.js";
import {
  Apply2,
  apFirst as apFirst_,
  apS as apS_,
  apSecond as apSecond_,
} from "fp-ts/lib/Apply.js";
import { Bifunctor2 } from "fp-ts/lib/Bifunctor.js";
import * as chainable from "fp-ts/lib/Chain.js";
import { Compactable2 } from "fp-ts/lib/Compactable.js";
import * as E from "fp-ts/lib/Either.js";
import { Either } from "fp-ts/lib/Either.js";
import * as ET from "fp-ts/lib/EitherT.js";
import { Filterable2 } from "fp-ts/lib/Filterable.js";
import {
  FilterableWithIndex2,
  PredicateWithIndex,
  RefinementWithIndex,
} from "fp-ts/lib/FilterableWithIndex.js";
import {
  FromEither2,
  fromEitherK as fromEitherK_,
  fromOptionK as fromOptionK_,
  fromOption as fromOption_,
  fromPredicate as fromPredicate_,
} from "fp-ts/lib/FromEither.js";
import { FromIO2, fromIOK as fromIOK_ } from "fp-ts/lib/FromIO.js";
import {
  Functor2,
  bindTo as bindTo_,
  flap as flap_,
  let as let_,
} from "fp-ts/lib/Functor.js";
import { FunctorWithIndex2 } from "fp-ts/lib/FunctorWithIndex.js";
import { IO } from "fp-ts/lib/IO.js";
import { IOEither } from "fp-ts/lib/IOEither.js";
import { Monad2 } from "fp-ts/lib/Monad.js";
import { MonadIO2 } from "fp-ts/lib/MonadIO.js";
import { MonadThrow2 } from "fp-ts/lib/MonadThrow.js";
import { Monoid } from "fp-ts/lib/Monoid.js";
import * as O from "fp-ts/lib/Option.js";
import { Pointed2 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import { Separated } from "fp-ts/lib/Separated.js";
import { LazyArg, flow, identity, pipe } from "fp-ts/lib/function.js";
import * as I from "./Iterable.js";
import type { IterableOption } from "./IterableOption.js";
import { asUnit as asUnit_, as as as_, dual, tap as tap_ } from "./internal.js";
import {
  flatMap as flatMap_,
  mapBoth as mapBoth_,
  mapError as mapError_,
  tapError as tapError_,
} from "./internalEither.js";
import { Route, splitSync } from "./internalSplit.js";

/**
 * @category model
 * @since 1.0.0
 */
export interface IterableEither<E, A> extends Iterable<Either<E, A>> {}

/**
 * @category type lambdas
 * @since 1.0.0
 */
export const URI = "IterableEither";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export type URI = typeof URI;

declare module "fp-ts/lib/HKT" {
  interface URItoKind2<E, A> {
    readonly [URI]: IterableEither<E, A>;
  }
}

// -------------------------------------------------------------------------------------
// constructors
// -------------------------------------------------------------------------------------

/**
 * @category constructors
 * @since 1.0.0
 */
export const left: <E = never, A = never>(e: E) => IterableEither<E, A> =
  ET.left(I.Pointed);

/**
 * @category constructors
 * @since 1.0.0
 */
export const right: <E = never, A = never>(a: A) => IterableEither<E, A> =
  ET.right(I.Pointed);

/**
 * @category constructors
 * @since 1.0.0
 */
export const of: <E = never, A = never>(a: A) => IterableEither<E, A> = right;

/**
 * Every element of the iterable, as a `Right`.
 *
 * @category constructors
 * @since 1.0.0
 */
export const rightIterable: <E = never, A = never>(
  ma: Iterable<A>,
) => IterableEither<E, A> = ET.rightF(I.Functor);

/**
 * Every element of the iterable, as a `Left`.
 *
 * @category constructors
 * @since 1.0.0
 */
export const leftIterable: <E = never, A = never>(
  me: Iterable<E>,
) => IterableEither<E, A> = ET.leftF(I.Functor);

/**
 * One `Right`, from running the `IO` each time the iterable is read.
 *
 * @category constructors
 * @since 1.0.0
 */
export const rightIO: <E = never, A = never>(
  ma: IO<A>,
) => IterableEither<E, A> = flow(I.fromIO, rightIterable);

/**
 * One `Left`, from running the `IO` each time the iterable is read.
 *
 * @category constructors
 * @since 1.0.0
 */
export const leftIO: <E = never, A = never>(me: IO<E>) => IterableEither<E, A> =
  flow(I.fromIO, leftIterable);

// -------------------------------------------------------------------------------------
// conversions
// -------------------------------------------------------------------------------------

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIO: <A, E = never>(fa: IO<A>) => IterableEither<E, A> =
  rightIO;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIterable: <A, E = never>(
  fa: Iterable<A>,
) => IterableEither<E, A> = rightIterable;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromEither: <E, A>(fa: Either<E, A>) => IterableEither<E, A> =
  I.of;

/**
 * One element, from running the `IOEither` each time the iterable is read.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIOEither: <E, A>(fa: IOEither<E, A>) => IterableEither<E, A> =
  I.fromIO;

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromIOEitherK = <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => IOEither<E, B>,
): ((...a: A) => IterableEither<E, B>) => flow(f, fromIOEither);

/**
 * Each `Some` becomes a `Right`, and each `None` a `Left` of `onNone`.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIterableOption: <E>(
  onNone: LazyArg<E>,
) => <A>(fa: IterableOption<A>) => IterableEither<E, A> = (onNone) =>
  I.map(E.fromOption(onNone));

/**
 * @category pattern matching
 * @since 1.0.0
 */
export const match: <E, B, A>(
  onLeft: (e: E) => B,
  onRight: (a: A) => B,
) => (ma: IterableEither<E, A>) => Iterable<B> = ET.match(I.Functor);

/**
 * Less strict version of [`match`](#match).
 *
 * The `W` suffix (short for **W**idening) means that the handler return types will be merged.
 *
 * @category pattern matching
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const matchW: <E, B, A, C>(
  onLeft: (e: E) => B,
  onRight: (a: A) => C,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => (ma: IterableEither<E, A>) => Iterable<B | C> = match as any;

/**
 * The `E` suffix (short for **E**ffect) means that the handlers return an
 * `IO`, which runs for each element.
 *
 * @category pattern matching
 * @since 1.0.0
 */
export function matchE<E, A, B>(
  onLeft: (e: E) => IO<B>,
  onRight: (a: A) => IO<B>,
): (ma: IterableEither<E, A>) => Iterable<B> {
  return I.map((ea: Either<E, A>) => E.match(onLeft, onRight)(ea)());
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
export const matchEW: <E, B, A, C>(
  onLeft: (e: E) => IO<B>,
  onRight: (a: A) => IO<C>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => (ma: IterableEither<E, A>) => Iterable<B | C> = matchE as any;

/**
 * @category error handling
 * @since 1.0.0
 */
export function getOrElse<E, A>(
  onLeft: (e: E) => A,
): (ma: IterableEither<E, A>) => Iterable<A> {
  return match(onLeft, identity);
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
export const getOrElseW: <E, B>(
  onLeft: (e: E) => B,
) => <A>(ma: IterableEither<E, A>) => Iterable<A | B> =
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  getOrElse as any;

/**
 * Reads an iterable that can throw: each element becomes a `Right`, and a
 * throw from the source becomes a last `Left` of `onThrow`. The iterable
 * ends there, since an iterator that has thrown, such as a generator's, has
 * nothing more to give.
 *
 * @category interop
 * @since 1.0.0
 */
export function tryCatch<E, A>(onThrow: (cause: unknown) => E) {
  return (fa: Iterable<A>): IterableEither<E, A> => ({
    *[Symbol.iterator]() {
      const iterator = fa[Symbol.iterator]();
      let isOpen = true;
      try {
        for (;;) {
          let next: IteratorResult<A>;
          try {
            next = iterator.next();
          } catch (cause) {
            isOpen = false;
            yield E.left(onThrow(cause));
            return;
          }
          if (next.done === true) {
            isOpen = false;
            return;
          }
          yield E.right(next.value);
        }
      } finally {
        // the reader stopped early: let the source clean up
        if (isOpen) {
          iterator.return?.();
        }
      }
    },
  });
}

/**
 * @category interop
 * @since 1.0.0
 * alias for tryCatch(E.toError)
 */
export function tryCatchToError<A>() {
  return tryCatch<Error, A>(E.toError);
}

/**
 * @category conversions
 * @since 1.0.0
 */
export const toUnion: <E, A>(fa: IterableEither<E, A>) => Iterable<E | A> =
  ET.toUnion(I.Functor);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromNullable: <E>(
  e: E,
) => <A>(a: A) => IterableEither<E, NonNullable<A>> = ET.fromNullable(
  I.Pointed,
);

/**
 * Turns every `Left` into a `Right` and every `Right` into a `Left`.
 *
 * @category utils
 * @since 1.0.0
 */
export const swap: <E, A>(ma: IterableEither<E, A>) => IterableEither<A, E> =
  ET.swap(I.Functor);

/**
 * `map` can be used to turn functions `(a: A) => B` into functions `(fa: F<A>) => F<B>` whose argument and return types
 * use the type constructor `F` to represent some computational context.
 *
 * @category mapping
 * @since 1.0.0
 */
export const map: <A, B>(
  f: (a: A) => B,
) => <E>(fa: IterableEither<E, A>) => IterableEither<E, B> = ET.map(I.Functor);

/**
 * Same as [`map`](#map), but passing also the index to the iterating
 * function: the element's position in the iterable, `Left`s included.
 *
 * @category mapping
 * @since 1.0.0
 */
export const mapWithIndex =
  <A, B>(f: (i: number, a: A) => B) =>
  <E>(fa: IterableEither<E, A>): IterableEither<E, B> =>
    pipe(
      fa,
      I.mapWithIndex((i, ea: Either<E, A>) =>
        E.isLeft(ea) ? ea : E.right(f(i, ea.right)),
      ),
    );

/**
 * Returns an `IterableEither` whose failure and success channels have been mapped by the specified pair of functions, `f` and `g`.
 *
 * @category error handling
 * @since 1.0.0
 */
export const mapBoth: {
  <E, G, A, B>(
    f: (e: E) => G,
    g: (a: A) => B,
  ): (self: IterableEither<E, A>) => IterableEither<G, B>;

  <E, A, G, B>(
    self: IterableEither<E, A>,
    f: (e: E) => G,
    g: (a: A) => B,
  ): IterableEither<G, B>;
} = dual(3, mapBoth_(I.Functor));

/**
 * Returns an `IterableEither` with its error channel mapped using the specified function.
 *
 * @category error handling
 * @since 1.0.0
 */
export const mapError: {
  <E, G>(
    f: (e: E) => G,
  ): <A>(self: IterableEither<E, A>) => IterableEither<G, A>;
  <E, A, G>(self: IterableEither<E, A>, f: (e: E) => G): IterableEither<G, A>;
} = dual(2, mapError_(I.Functor));

/**
 * @category apply
 * @since 1.0.0
 */
export const ap: <E, A>(
  fa: IterableEither<E, A>,
) => <B>(fab: IterableEither<E, (a: A) => B>) => IterableEither<E, B> = ET.ap(
  I.Apply,
);

/**
 * Less strict version of [`ap`](#ap).
 *
 * The `W` suffix (short for **W**idening) means that the error types will be merged.
 *
 * @category apply
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const apW: <E2, A>(
  fa: IterableEither<E2, A>,
) => <E1, B>(
  fab: IterableEither<E1, (a: A) => B>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => IterableEither<E1 | E2, B> = ap as any;

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap: {
  <A, E2, B>(
    f: (a: A) => IterableEither<E2, B>,
  ): <E1>(ma: IterableEither<E1, A>) => IterableEither<E1 | E2, B>;
  <E1, A, E2, B>(
    ma: IterableEither<E1, A>,
    f: (a: A) => IterableEither<E2, B>,
  ): IterableEither<E1 | E2, B>;
} = dual(2, flatMap_(I.Monad));

/**
 * Same as [`flatMap`](#flatmap), but passing also the index to the iterating
 * function: the element's position in the iterable, `Left`s included.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapWithIndex =
  <A, E2, B>(f: (i: number, a: A) => IterableEither<E2, B>) =>
  <E1>(ma: IterableEither<E1, A>): IterableEither<E1 | E2, B> =>
    pipe(
      ma,
      I.flatMapWithIndex(
        (i, ea: Either<E1, A>): Iterable<Either<E1 | E2, B>> =>
          E.isLeft(ea) ? I.of(ea) : f(i, ea.right),
      ),
    );

/**
 * Replaces each `Right` with the elements of `f`'s iterable, as `Right`s.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIterable =
  <E, A, B>(f: (a: A) => Iterable<B>) =>
  (ma: IterableEither<E, A>): IterableEither<E, B> =>
    pipe(
      ma,
      I.flatMap((e: Either<E, A>) =>
        E.isLeft(e) ? I.of(e) : pipe(e.right, f, I.map(E.right<E, B>)),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapEither =
  <E1, E2, A, B>(f: (a: A) => Either<E2, B>) =>
  (fa: IterableEither<E1, A>): IterableEither<E1 | E2, B> =>
    pipe(
      fa,
      I.map((ea: Either<E1, A>) => pipe(ea, E.flatMap(f))),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapOption =
  <E, A, B>(f: (a: A) => O.Option<B>, onNone: LazyArg<E>) =>
  (fa: IterableEither<E, A>): IterableEither<E, B> =>
    pipe(
      fa,
      I.map((ea: Either<E, A>) => pipe(ea, E.flatMapOption(f, onNone))),
    );

/**
 * Turns each `Right` into a `Right` of `f`'s result, or a `Left` of
 * `onNullable` where `f` gives `null` or `undefined`.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapNullable =
  <A, B, E2>(f: (a: A) => B | null | undefined, onNullable: (a: A) => E2) =>
  <E1>(self: IterableEither<E1, A>): IterableEither<E1 | E2, NonNullable<B>> =>
    pipe(
      self,
      I.map((ea: Either<E1, A>): Either<E1 | E2, NonNullable<B>> => {
        if (E.isLeft(ea)) {
          return ea;
        }
        const b = f(ea.right);
        return b === null || b === undefined
          ? E.left(onNullable(ea.right))
          : E.right(b);
      }),
    );

/**
 * Runs the `IO` for each `Right` and gives its result.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIO = <A, B>(f: (a: A) => IO<B>) => map((a: A) => f(a)());

/**
 * Runs the `IOEither` for each `Right` and gives its result.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIOEither =
  <A, E2, B>(f: (a: A) => IOEither<E2, B>) =>
  <E1>(self: IterableEither<E1, A>): IterableEither<E1 | E2, B> =>
    pipe(
      self,
      I.map((ea: Either<E1, A>): Either<E1 | E2, B> =>
        E.isLeft(ea) ? ea : f(ea.right)(),
      ),
    );

/**
 * @category instances
 * @since 1.0.0
 */
export const Pointed: Pointed2<URI> = { URI, of };

/**
 * @category instances
 * @since 1.0.0
 */
export const Functor: Functor2<URI> = {
  URI,
  map: (fa, f) => map(f)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FunctorWithIndex: FunctorWithIndex2<URI, number> = {
  ...Functor,
  mapWithIndex: (fa, f) => mapWithIndex(f)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Bifunctor: Bifunctor2<URI> = {
  URI,
  bimap: (fa, f, g) => mapBoth(fa, f, g),
  mapLeft: (fa, f) => mapError(fa, f),
};

/**
 * Less strict version of [`orElse`](#orelse).
 *
 * The `W` suffix (short for **W**idening) means that the return types will be
 * merged.
 *
 * @category error handling
 * @since 1.0.0
 */
export const orElseW =
  <E1, E2, B>(onLeft: (e: E1) => IterableEither<E2, B>) =>
  <A>(ma: IterableEither<E1, A>): IterableEither<E2, A | B> =>
    pipe(
      ma,
      I.flatMap((ea: Either<E1, A>): Iterable<Either<E2, A | B>> =>
        E.isLeft(ea) ? onLeft(ea.left) : I.of(ea),
      ),
    );

/**
 * Replaces each `Left e` with the elements of `onLeft(e)`, the way
 * [`flatMap`](#flatmap) replaces each `Right`. The `Right` values pass
 * through, and so do the elements of `onLeft(e)`, `Left`s included.
 *
 * @category error handling
 * @since 1.0.0
 */
export const orElse: <E1, A, E2>(
  onLeft: (e: E1) => IterableEither<E2, A>,
) => (ma: IterableEither<E1, A>) => IterableEither<E2, A> = orElseW;

/**
 * Less strict version of [`alt`](#alt).
 *
 * The `W` suffix (short for **W**idening) means that the error and the return
 * types will be merged.
 *
 * @category error handling
 * @since 1.0.0
 */
export const altW =
  <E2, B>(that: LazyArg<IterableEither<E2, B>>) =>
  <E1, A>(fa: IterableEither<E1, A>): IterableEither<E2, A | B> =>
    orElseW<E1, E2, B>(() => that())(fa);

/**
 * Replaces each `Left` with the elements of `that()`: `that` is called once
 * for every `Left`. See [`orElse`](#orelse).
 *
 * @category error handling
 * @since 1.0.0
 */
export const alt: <E, A>(
  that: LazyArg<IterableEither<E, A>>,
) => (fa: IterableEither<E, A>) => IterableEither<E, A> = altW;

/**
 * @category instances
 * @since 1.0.0
 */
export const Alt: Alt2<URI> = {
  ...Functor,
  alt: (fa, that) => alt(that)(fa),
};

/**
 * Maps each error through an `IO`.
 *
 * @category error handling
 * @since 1.0.0
 */
export const orLeft =
  <E1, E2>(onLeft: (e: E1) => IO<E2>) =>
  <A>(fa: IterableEither<E1, A>): IterableEither<E2, A> =>
    pipe(
      fa,
      I.map((ea: Either<E1, A>): Either<E2, A> =>
        E.isLeft(ea) ? E.left(onLeft(ea.left)()) : ea,
      ),
    );

/**
 * Less strict version of [`filterOrElse`](#filterorelse).
 *
 * The `W` suffix (short for **W**idening) means that the error types will be
 * merged.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterOrElseW: {
  <A, B extends A, E2>(
    refinement: Refinement<A, B>,
    onFalse: (a: A) => E2,
  ): <E1>(ma: IterableEither<E1, A>) => IterableEither<E1 | E2, B>;
  <A, E2>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E2,
  ): <E1, B extends A>(mb: IterableEither<E1, B>) => IterableEither<E1 | E2, B>;
  <A, E2>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E2,
  ): <E1>(ma: IterableEither<E1, A>) => IterableEither<E1 | E2, A>;
} =
  <A, E2>(predicate: Predicate<A>, onFalse: (a: A) => E2) =>
  <E1>(ma: IterableEither<E1, A>): IterableEither<E1 | E2, A> =>
    pipe(
      ma,
      I.map((ea: Either<E1, A>): Either<E1 | E2, A> =>
        E.isLeft(ea) || predicate(ea.right) ? ea : E.left(onFalse(ea.right)),
      ),
    );

/**
 * Turns each `Right` that fails the predicate into a `Left` of `onFalse`.
 * Unlike [`filter`](#filter), which drops it, the element stays in the
 * iterable, so the folds stop at it.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterOrElse: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
    onFalse: (a: A) => E,
  ): (ma: IterableEither<E, A>) => IterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): <B extends A>(mb: IterableEither<E, B>) => IterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): (ma: IterableEither<E, A>) => IterableEither<E, A>;
} = filterOrElseW;

/**
 * Maps the value to the specified constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const as: {
  <A>(a: A): <E, _>(self: IterableEither<E, _>) => IterableEither<E, A>;
  <E, _, A>(self: IterableEither<E, _>, a: A): IterableEither<E, A>;
} = dual(2, as_(Functor));

/**
 * Maps the value to the void constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const asUnit: <E, _>(
  self: IterableEither<E, _>,
) => IterableEither<E, void> = asUnit_(Functor);

/**
 * @category mapping
 * @since 1.0.0
 */
export const flap = flap_(Functor);

/**
 * @category instances
 * @since 1.0.0
 */
export const Apply: Apply2<URI> = {
  ...Functor,
  ap: (fab, fa) => ap(fa)(fab),
};

/**
 * @category apply
 * @since 1.0.0
 */
export const apFirst = apFirst_(Apply);

/**
 * Less strict version of [`apFirst`](#apfirst).
 *
 * The `W` suffix (short for **W**idening) means that the error types will be merged.
 *
 * @category apply
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const apFirstW: <E2, B>(
  second: IterableEither<E2, B>,
) => <E1, A>(
  first: IterableEither<E1, A>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => IterableEither<E1 | E2, A> = apFirst as any;

/**
 * @category apply
 * @since 1.0.0
 */
export const apSecond = apSecond_(Apply);

/**
 * Less strict version of [`apSecond`](#apsecond).
 *
 * The `W` suffix (short for **W**idening) means that the error types will be merged.
 *
 * @category apply
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const apSecondW: <E2, B>(
  second: IterableEither<E2, B>,
) => <E1, A>(
  first: IterableEither<E1, A>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => IterableEither<E1 | E2, B> = apSecond as any;

/**
 * @category instances
 * @since 1.0.0
 */
export const Applicative: Applicative2<URI> = {
  ...Pointed,
  ...Apply,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Chain: chainable.Chain2<URI> = {
  ...Apply,
  chain: (fab, fa) => flatMap(fa)(fab),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FromIO: FromIO2<URI> = {
  URI,
  fromIO,
};

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromIOK: <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => IO<B>,
) => <E = never>(...a: A) => IterableEither<E, B> = fromIOK_(FromIO);

/**
 * @category instances
 * @since 1.0.0
 */
export const FromEither: FromEither2<URI> = {
  URI,
  fromEither,
};

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromEitherK: <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => Either<E, B>,
) => (...a: A) => IterableEither<E, B> = fromEitherK_(FromEither);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromOption: <E>(
  onNone: LazyArg<E>,
) => <A>(fa: O.Option<A>) => IterableEither<E, A> = fromOption_(FromEither);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromOptionK: <E>(
  onNone: LazyArg<E>,
) => <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => O.Option<B>,
) => (...a: A) => IterableEither<E, B> = fromOptionK_(FromEither);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromPredicate: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
    onFalse: (a: A) => E,
  ): (a: A) => IterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): <B extends A>(b: B) => IterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): (a: A) => IterableEither<E, A>;
} = fromPredicate_(FromEither);

/**
 * @category lifting
 * @since 1.0.0
 */
export const liftNullable =
  <A extends ReadonlyArray<unknown>, B, E>(
    f: (...a: A) => B | null | undefined,
    onNullable: (...a: A) => E,
  ) =>
  (...a: A): IterableEither<E, NonNullable<B>> => {
    const b = f(...a);
    return fromEither(
      b === null || b === undefined ? E.left(onNullable(...a)) : E.right(b),
    );
  };

/**
 * @category lifting
 * @since 1.0.0
 */
export const liftOption =
  <A extends ReadonlyArray<unknown>, B, E>(
    f: (...a: A) => O.Option<B>,
    onNone: (...a: A) => E,
  ) =>
  (...a: A): IterableEither<E, B> => {
    const b = f(...a);
    return fromEither(O.isSome(b) ? E.right(b.value) : E.left(onNone(...a)));
  };

/**
 * @category instances
 * @since 1.0.0
 */
export const Monad: Monad2<URI> = {
  ...Pointed,
  ...Chain,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const throwError: MonadThrow2<URI>["throwError"] = left;

/**
 * @category instances
 * @since 1.0.0
 */
export const MonadThrow: MonadThrow2<URI> = {
  ...Monad,
  throwError,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const MonadIO: MonadIO2<URI> = {
  ...Monad,
  fromIO,
};

/**
 * Same as [`filter`](#filter), but passing also the index to the iterating
 * function: the element's position in the iterable, `Left`s included. Every
 * `Left` is kept.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterWithIndex: {
  <E, A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: IterableEither<E, A>) => IterableEither<E, B>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: IterableEither<E, B>) => IterableEither<E, B>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: IterableEither<E, A>) => IterableEither<E, A>;
} = <E, A>(
  predicateWithIndex: PredicateWithIndex<number, A>,
): ((fa: IterableEither<E, A>) => IterableEither<E, A>) =>
  I.filterWithIndex(
    (i, ea: Either<E, A>) => E.isLeft(ea) || predicateWithIndex(i, ea.right),
  );

/**
 * Keeps the `Right` values that pass the predicate, and every `Left`.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filter: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: IterableEither<E, A>) => IterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: IterableEither<E, B>) => IterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
  ): (fa: IterableEither<E, A>) => IterableEither<E, A>;
} = <E, A>(predicate: Predicate<A>) =>
  filterWithIndex<E, A>((_, a) => predicate(a));

/**
 * Same as [`filterMap`](#filtermap), but passing also the index to the
 * iterating function: the element's position in the iterable, `Left`s
 * included.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapWithIndex =
  <E, A, B>(f: (i: number, a: A) => O.Option<B>) =>
  (fa: IterableEither<E, A>): IterableEither<E, B> =>
    pipe(
      fa,
      I.filterMapWithIndex((i, ea: Either<E, A>): O.Option<Either<E, B>> =>
        E.isLeft(ea) ? O.some(ea) : pipe(f(i, ea.right), O.map(E.right)),
      ),
    );

/**
 * Maps each `Right` value through `f`, keeping the `Some` results and every
 * `Left`.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMap = <E, A, B>(f: (a: A) => O.Option<B>) =>
  filterMapWithIndex<E, A, B>((_, a) => f(a));

/**
 * Unwraps the `Right(Some(a))` values and drops the `Right(None)` ones.
 * `Left` values stay, so the folds still stop at them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const compact: <E, A>(
  fa: IterableEither<E, O.Option<A>>,
) => IterableEither<E, A> = /*#__PURE__*/ filterMap(identity);

/**
 * Splits the iterable in two with one read of it: `left` gets the `Right`
 * values `f` gives as `Left`, `right` those it gives as `Right`. Each `Left`
 * goes to both halves, so the folds of both stop at it, and `partition`
 * equals the two filters. The index is the element's position in the
 * iterable, `Left`s included.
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
  <E, A, B, C>(f: (i: number, a: A) => Either<B, C>) =>
  (
    fa: IterableEither<E, A>,
  ): Separated<IterableEither<E, B>, IterableEither<E, C>> => {
    const [lefts, rights] = splitSync(
      fa,
      (i, ea): Route<Either<E, B>, Either<E, C>> => {
        if (E.isLeft(ea)) {
          return [O.some(ea), O.some(ea)];
        }
        const bc = f(i, ea.right);
        return E.isLeft(bc)
          ? [O.some(E.right(bc.left)), O.none]
          : [O.none, O.some(E.right(bc.right))];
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
export const partitionMap = <E, A, B, C>(f: (a: A) => Either<B, C>) =>
  partitionMapWithIndex<E, A, B, C>((_, a) => f(a));

/**
 * Splits the iterable in two with one read of it: `left` gets the `Right`
 * values that fail the predicate, `right` those that pass, and both get each
 * `Left`. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionWithIndex: {
  <E, A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (
    fa: IterableEither<E, A>,
  ) => Separated<IterableEither<E, A>, IterableEither<E, B>>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(
    fb: IterableEither<E, B>,
  ) => Separated<IterableEither<E, B>, IterableEither<E, B>>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (
    fa: IterableEither<E, A>,
  ) => Separated<IterableEither<E, A>, IterableEither<E, A>>;
} = <E, A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  partitionMapWithIndex<E, A, A, A>((i, a) =>
    predicateWithIndex(i, a) ? E.right(a) : E.left(a),
  );

/**
 * Splits the iterable in two with one read of it: `left` gets the `Right`
 * values that fail the predicate, `right` those that pass, and both get each
 * `Left`. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partition: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
  ): (
    fa: IterableEither<E, A>,
  ) => Separated<IterableEither<E, A>, IterableEither<E, B>>;
  <E, A>(
    predicate: Predicate<A>,
  ): <B extends A>(
    fb: IterableEither<E, B>,
  ) => Separated<IterableEither<E, B>, IterableEither<E, B>>;
  <E, A>(
    predicate: Predicate<A>,
  ): (
    fa: IterableEither<E, A>,
  ) => Separated<IterableEither<E, A>, IterableEither<E, A>>;
} = <E, A>(predicate: Predicate<A>) =>
  partitionWithIndex<E, A>((_, a) => predicate(a));

/**
 * Splits an iterable of `Right(Either)` values into the inner `Left` and
 * `Right` values, with one read of it; each outer `Left` goes to both
 * halves. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const separate: <E, A, B>(
  fa: IterableEither<E, Either<A, B>>,
) => Separated<IterableEither<E, A>, IterableEither<E, B>> =
  /*#__PURE__*/ partitionMap(identity);

/**
 * @category instances
 * @since 1.0.0
 */
export const Compactable: Compactable2<URI> = {
  URI,
  compact,
  separate,
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Filterable: Filterable2<URI> = {
  ...Functor,
  ...Compactable,
  filter: <E, A>(fa: IterableEither<E, A>, predicate: Predicate<A>) =>
    filter(predicate)(fa),
  filterMap: (fa, f) => pipe(fa, filterMap(f)),
  partition: <E, A>(fa: IterableEither<E, A>, predicate: Predicate<A>) =>
    partition(predicate)(fa),
  partitionMap: (fa, f) => pipe(fa, partitionMap(f)),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FilterableWithIndex: FilterableWithIndex2<URI, number> = {
  ...Filterable,
  ...FunctorWithIndex,
  filterWithIndex: <E, A>(
    fa: IterableEither<E, A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => pipe(fa, filterWithIndex(predicateWithIndex)),
  filterMapWithIndex: (fa, f) => pipe(fa, filterMapWithIndex(f)),
  partitionWithIndex: <E, A>(
    fa: IterableEither<E, A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => pipe(fa, partitionWithIndex(predicateWithIndex)),
  partitionMapWithIndex: (fa, f) => pipe(fa, partitionMapWithIndex(f)),
};

/**
 * Composes computations in sequence, using the return value of one computation to determine the next computation and
 * keeping only the result of the first.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tap: {
  <E1, A, E2, _>(
    self: IterableEither<E1, A>,
    f: (a: A) => IterableEither<E2, _>,
  ): IterableEither<E1 | E2, A>;
  <A, E2, _>(
    f: (a: A) => IterableEither<E2, _>,
  ): <E1>(self: IterableEither<E1, A>) => IterableEither<E2 | E1, A>;
} = dual(2, tap_(Chain));

/**
 * Runs the `IO` for each `Right`, keeping the value.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tapIO: {
  <A, _>(
    f: (a: A) => IO<_>,
  ): <E>(self: IterableEither<E, A>) => IterableEither<E, A>;
  <E, A, _>(
    self: IterableEither<E, A>,
    f: (a: A) => IO<_>,
  ): IterableEither<E, A>;
} = dual(
  2,
  <E, A, _>(
    self: IterableEither<E, A>,
    f: (a: A) => IO<_>,
  ): IterableEither<E, A> =>
    pipe(
      self,
      map((a: A) => {
        f(a)();
        return a;
      }),
    ),
);

/**
 * Checks each `Right` with `f`: a `Left` from `f` replaces it, a `Right`
 * keeps the value.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tapEither: {
  <A, E2, _>(
    f: (a: A) => Either<E2, _>,
  ): <E1>(self: IterableEither<E1, A>) => IterableEither<E2 | E1, A>;
  <E1, A, E2, _>(
    self: IterableEither<E1, A>,
    f: (a: A) => Either<E2, _>,
  ): IterableEither<E1 | E2, A>;
} = dual(
  2,
  <E1, A, E2, _>(
    self: IterableEither<E1, A>,
    f: (a: A) => Either<E2, _>,
  ): IterableEither<E1 | E2, A> =>
    pipe(self, I.map(E.flatMap((a: A) => pipe(f(a), E.as(a))))),
);

/**
 * Returns an effect that effectfully "peeks" at the failure of this effect.
 *
 * @category error handling
 * @since 1.0.0
 */
export const tapError: {
  <E1, E2, _>(
    onLeft: (e: E1) => IterableEither<E2, _>,
  ): <A>(self: IterableEither<E1, A>) => IterableEither<E1 | E2, A>;
  <E1, A, E2, _>(
    self: IterableEither<E1, A>,
    onLeft: (e: E1) => IterableEither<E2, _>,
  ): IterableEither<E1 | E2, A>;
} = dual(2, tapError_(I.Monad));

/**
 * Runs the `IO` for each `Left`, keeping the error.
 *
 * @category error handling
 * @since 1.0.0
 */
export const tapErrorIO: <E, B>(
  onLeft: (e: E) => IO<B>,
) => <A>(ma: IterableEither<E, A>) => IterableEither<E, A> = (onLeft) => (ma) =>
  pipe(
    ma,
    I.map((ea) => {
      if (E.isLeft(ea)) {
        onLeft(ea.left)();
      }
      return ea;
    }),
  );

/**
 * Less strict version of [`flatten`](#flatten).
 *
 * The `W` suffix (short for **W**idening) means that the error types will be merged.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flattenW: <E1, E2, A>(
  mma: IterableEither<E1, IterableEither<E2, A>>,
) => IterableEither<E1 | E2, A> = flatMap(identity);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatten: <E, A>(
  mma: IterableEither<E, IterableEither<E, A>>,
) => IterableEither<E, A> = flattenW;

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flattenIterable: <E, A>(
  mma: IterableEither<E, Iterable<A>>,
) => IterableEither<E, A> = flatMapIterable(identity);

// -------------------------------------------------------------------------------------
// do notation
// -------------------------------------------------------------------------------------
/**
 * @category do notation
 * @since 1.0.0
 */
export const Do: IterableEither<never, {}> = of({});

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
 * The `W` suffix (short for **W**idening) means that the error types will be merged.
 *
 * @category do notation
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const bindW: <N extends string, A, E2, B>(
  name: Exclude<N, keyof A>,
  f: (a: A) => IterableEither<E2, B>,
) => <E1>(fa: IterableEither<E1, A>) => IterableEither<
  E1 | E2,
  { readonly [K in keyof A | N]: K extends keyof A ? A[K] : B }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
> = bind as any;

/**
 * @category do notation
 * @since 1.0.0
 */
export const apS = apS_(Apply);

/**
 * Less strict version of [`apS`](#aps).
 *
 * The `W` suffix (short for **W**idening) means that the error types will be merged.
 *
 * @category do notation
 * @since 1.0.0
 */
/* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
export const apSW: <A, N extends string, E2, B>(
  name: Exclude<N, keyof A>,
  fb: IterableEither<E2, B>,
) => <E1>(fa: IterableEither<E1, A>) => IterableEither<
  E1 | E2,
  { readonly [K in keyof A | N]: K extends keyof A ? A[K] : B }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
> = apS as any;

// -------------------------------------------------------------------------------------
// folding
// -------------------------------------------------------------------------------------

/**
 * Reduces the `Right` values in order and stops at the first `Left`, which
 * becomes the result; the iterable is not read past it. The index is the
 * element's position in the iterable.
 *
 * @category folding
 * @since 1.0.0
 */
export const reduceWithIndex =
  <A, B>(b: B, f: (i: number, b: B, a: A) => B) =>
  <E>(fa: IterableEither<E, A>): Either<E, B> => {
    let i = 0;
    let out = b;
    for (const ea of fa) {
      if (E.isLeft(ea)) {
        return ea;
      }
      out = f(i++, out, ea.right);
    }
    return E.right(out);
  };

/**
 * Reduces the `Right` values in order and stops at the first `Left`, which
 * becomes the result.
 *
 * @category folding
 * @since 1.0.0
 */
export const reduce = <A, B>(
  b: B,
  f: (b: B, a: A) => B,
): (<E>(fa: IterableEither<E, A>) => Either<E, B>) =>
  reduceWithIndex<A, B>(b, (_, b, a) => f(b, a));

/**
 * Combines the `Right` values in order and stops at the first `Left`, which
 * becomes the result.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndex =
  <M>(M: Monoid<M>) =>
  <A>(
    f: (i: number, a: A) => M,
  ): (<E>(fa: IterableEither<E, A>) => Either<E, M>) =>
    reduceWithIndex<A, M>(M.empty, (i, b, a) => M.concat(b, f(i, a)));

/**
 * Combines the `Right` values in order and stops at the first `Left`, which
 * becomes the result.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMap =
  <M>(M: Monoid<M>) =>
  <A>(f: (a: A) => M): (<E>(fa: IterableEither<E, A>) => Either<E, M>) =>
    foldMapWithIndex(M)((_, a: A) => f(a));

/**
 * Collects the `Right` values into an Array, in order, or gives the first
 * `Left`; the iterable is not read past it.
 *
 * @category folding
 * @since 1.0.0
 */
export const toArray = <E, A>(fa: IterableEither<E, A>): Either<E, Array<A>> =>
  pipe(
    fa,
    reduce([] as Array<A>, (out, a) => {
      out.push(a);
      return out;
    }),
  );
