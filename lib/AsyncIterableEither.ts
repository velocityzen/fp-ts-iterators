/**
 * Streams of `Either` values: elements that can fail, and folds that stop at
 * a `Left`.
 *
 * ```ts
 * export interface AsyncIterableEither<E, A> extends AsyncIterable<Either<E, A>> {}
 * ```
 *
 * `AsyncIterableEither<E, A>` represents an asynchronous stream that yields either of type `A` or yields an
 * error of type `E`. If you want to represent an asynchronous stream that never fails, please see `AsyncIterable`.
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
import { FromTask2, fromTaskK as fromTaskK_ } from "fp-ts/lib/FromTask.js";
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
import * as T from "fp-ts/lib/Task.js";
import * as TE from "fp-ts/lib/TaskEither.js";
import * as TO from "fp-ts/lib/TaskOption.js";
import { LazyArg, flow, identity, pipe } from "fp-ts/lib/function.js";
import { MonadTask2 } from "fp-ts/lib/MonadTask.js";
import * as AI from "./AsyncIterable.js";
import { AsyncIterableOption } from "./AsyncIterableOption.js";
import type { IterableEither } from "./IterableEither.js";
import { collect, reduceUntil } from "./internalReduce.js";
import * as I from "./Iterable.js";
import { asUnit as asUnit_, as as as_, dual, tap as tap_ } from "./internal.js";

import {
  flatMap as flatMap_,
  mapBoth as mapBoth_,
  mapError as mapError_,
  tapError as tapError_,
} from "./internalEither.js";
import { pullFilterMap } from "./internalPull.js";
import { consume, fromPull } from "./internalProtocol.js";
import { Route, splitAsync } from "./internalSplit.js";

/**
 * @category model
 * @since 1.0.0
 */
export interface AsyncIterableEither<E, A> extends AsyncIterable<
  Either<E, A>
> {}

/**
 * @category type lambdas
 * @since 1.0.0
 */
export const URI = "AsyncIterableEither";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export type URI = typeof URI;

declare module "fp-ts/lib/HKT" {
  interface URItoKind2<E, A> {
    readonly [URI]: AsyncIterableEither<E, A>;
  }
}

// -------------------------------------------------------------------------------------
// constructors
// -------------------------------------------------------------------------------------

/**
 * @category constructors
 * @since 1.0.0
 */
export const left: <E = never, A = never>(e: E) => AsyncIterableEither<E, A> =
  ET.left(AI.Pointed);

/**
 * @category constructors
 * @since 1.0.0
 */
export const right: <E = never, A = never>(a: A) => AsyncIterableEither<E, A> =
  ET.right(AI.Pointed);

/**
 * @category constructors
 * @since 1.0.0
 */
export const rightIterable: <E = never, A = never>(
  ma: Iterable<A>,
) => AsyncIterableEither<E, A> = (ma) =>
  AI.fromIterable(pipe(ma, I.map(E.right)));

/**
 * @category constructors
 * @since 1.0.0
 */
export const leftIterable: <E = never, A = never>(
  ma: Iterable<E>,
) => AsyncIterableEither<E, A> = (ma) =>
  AI.fromIterable(pipe(ma, I.map(E.left)));

/**
 * @category constructors
 * @since 1.0.0
 */
export const rightTask: <E = never, A = never>(
  ma: T.Task<A>,
) => AsyncIterableEither<E, A> = (ma) => AI.fromTask(pipe(ma, T.map(E.right)));

/**
 * @category constructors
 * @since 1.0.0
 */
export const leftTask: <E = never, A = never>(
  me: T.Task<E>,
) => AsyncIterableEither<E, A> = (ma) => AI.fromTask(pipe(ma, T.map(E.left)));

/**
 * @category constructors
 * @since 1.0.0
 */
export const of: <E = never, A = never>(a: A) => AsyncIterableEither<E, A> =
  right;

/**
 * @category constructors
 * @since 1.0.0
 */
export const rightAsyncIterable: <E = never, A = never>(
  ma: AsyncIterable<A>,
) => AsyncIterableEither<E, A> = ET.rightF(AI.Functor);

/**
 * @category constructors
 * @since 1.0.0
 */
export const leftAsyncIterable: <E = never, A = never>(
  me: AsyncIterable<E>,
) => AsyncIterableEither<E, A> = ET.leftF(AI.Functor);

/**
 * @category constructors
 * @since 1.0.0
 */
export const rightIO: <E = never, A = never>(
  ma: IO<A>,
) => AsyncIterableEither<E, A> = flow(AI.fromIO, rightAsyncIterable);

/**
 * @category constructors
 * @since 1.0.0
 */
export const leftIO: <E = never, A = never>(
  me: IO<E>,
) => AsyncIterableEither<E, A> = flow(AI.fromIO, leftAsyncIterable);

// -------------------------------------------------------------------------------------
// conversions
// -------------------------------------------------------------------------------------

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIO: <A, E = never>(fa: IO<A>) => AsyncIterableEither<E, A> =
  rightIO;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromTask: <E, A>(fa: T.Task<A>) => AsyncIterableEither<E, A> =
  rightTask;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromTaskEither: <E, A>(
  fa: TE.TaskEither<E, A>,
) => AsyncIterableEither<E, A> = AI.fromTask;

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromTaskEitherK = <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => TE.TaskEither<E, B>,
): ((...a: A) => AsyncIterableEither<E, B>) => flow(f, fromTaskEither);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromTaskOption =
  <E, A>(onNone: LazyArg<E>) =>
  (fa: TO.TaskOption<A>): AsyncIterableEither<E, A> =>
    AI.fromTask(pipe(fa, T.map(E.fromOption(onNone))));

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromTaskOptionK =
  <E>(onNone: LazyArg<E>) =>
  <A extends ReadonlyArray<unknown>, B>(
    f: (...a: A) => TO.TaskOption<B>,
  ): ((...a: A) => AsyncIterableEither<E, B>) =>
    flow(f, fromTaskOption<E, B>(onNone));

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIterable: <A, E = never>(
  fa: Iterable<A>,
) => AsyncIterableEither<E, A> = rightIterable;

/**
 * Lifts an iterable of this library into an `AsyncIterableEither`. Convert an
 * async iterable from outside the library with `AsyncIterable.fromAsyncIterable`
 * first.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromAsyncIterable: <A, E = never>(
  fa: AsyncIterable<A>,
) => AsyncIterableEither<E, A> = rightAsyncIterable;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromEither: <E, A>(fa: Either<E, A>) => AsyncIterableEither<E, A> =
  AI.of;

/**
 * Reads an `IterableEither` as an `AsyncIterableEither`, element for
 * element, `Left`s included.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromIterableEither: <E, A>(
  fa: IterableEither<E, A>,
) => AsyncIterableEither<E, A> = AI.fromIterable;

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIOEither: <E, A>(
  fa: IOEither<E, A>,
) => AsyncIterableEither<E, A> = AI.fromIO;

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromIOEitherK = <E, A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => IOEither<E, B>,
): ((...a: A) => AsyncIterableEither<E, B>) => flow(f, fromIOEither);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromAsyncIterableOption: <E>(
  onNone: LazyArg<E>,
) => <A>(fa: AsyncIterableOption<A>) => AsyncIterableEither<E, A> = (onNone) =>
  AI.map(E.fromOption(onNone));

/**
 * @category pattern matching
 * @since 1.0.0
 */
export const match: <E, B, A>(
  onLeft: (e: E) => B,
  onRight: (a: A) => B,
) => (ma: AsyncIterableEither<E, A>) => AsyncIterable<B> = ET.match(AI.Functor);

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
) => (ma: AsyncIterableEither<E, A>) => AsyncIterable<B | C> = match as any;

/**
 * The `E` suffix (short for **E**ffect) means that the handlers return a
 * `Task`, which runs for each element.
 *
 * @category pattern matching
 * @since 1.0.0
 */
export function matchE<E, A, B>(
  onLeft: (e: E) => T.Task<B>,
  onRight: (a: A) => T.Task<B>,
) {
  return AI.flatMapTask<Either<E, A>, B>(E.match(onLeft, onRight));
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
  onLeft: (e: E) => T.Task<B>,
  onRight: (a: A) => T.Task<C>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => (ma: AsyncIterableEither<E, A>) => AsyncIterable<B | C> = matchE as any;

/**
 * @category error handling
 * @since 1.0.0
 */
export function getOrElse<E, A>(
  onLeft: (e: E) => A,
): (ma: AsyncIterableEither<E, A>) => AsyncIterable<A> {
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
) => <A>(ma: AsyncIterableEither<E, A>) => AsyncIterable<A | B> =
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  getOrElse as any;

/**
 * @category interop
 * @since 1.0.0
 */
export function tryCatch<E, A>(onRejected: (cause: unknown) => E) {
  return (fa: AsyncIterable<A>): AsyncIterableEither<E, A> => {
    const pull = consume(fa);
    return fromPull(() =>
      pull().then(
        (maybeA) => (O.isSome(maybeA) ? O.some(E.right(maybeA.value)) : O.none),
        (e: unknown) => O.some(pipe(e, onRejected, E.left)),
      ),
    );
  };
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
export const toUnion: <E, A>(
  fa: AsyncIterableEither<E, A>,
) => AsyncIterable<E | A> = ET.toUnion(AI.Functor);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromNullable: <E>(
  e: E,
) => <A>(a: A) => AsyncIterableEither<E, NonNullable<A>> = ET.fromNullable(
  AI.Pointed,
);

/**
 * Turns every `Left` into a `Right` and every `Right` into a `Left`.
 *
 * @category utils
 * @since 1.0.0
 */
export const swap: <E, A>(
  ma: AsyncIterableEither<E, A>,
) => AsyncIterableEither<A, E> = ET.swap(AI.Functor);

/**
 * `map` can be used to turn functions `(a: A) => B` into functions `(fa: F<A>) => F<B>` whose argument and return types
 * use the type constructor `F` to represent some computational context.
 *
 * @category mapping
 * @since 1.0.0
 */
export const map: <A, B>(
  f: (a: A) => B,
) => <E>(fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, B> = ET.map(
  AI.Functor,
);

/**
 * Same as [`map`](#map), but passing also the index to the iterating
 * function: the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category mapping
 * @since 1.0.0
 */
export const mapWithIndex =
  <A, B>(f: (i: number, a: A) => B) =>
  <E>(fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> =>
    pipe(
      fa,
      AI.mapWithIndex((i, ea: Either<E, A>) =>
        E.isLeft(ea) ? ea : E.right(f(i, ea.right)),
      ),
    );

/**
 * Returns a `AsyncIterableEither` whose failure and success channels have been mapped by the specified pair of functions, `f` and `g`.
 *
 * @category error handling
 * @since 1.0.0
 */
export const mapBoth: {
  <E, G, A, B>(
    f: (e: E) => G,
    g: (a: A) => B,
  ): (self: AsyncIterableEither<E, A>) => AsyncIterableEither<G, B>;

  <E, A, G, B>(
    self: AsyncIterableEither<E, A>,
    f: (e: E) => G,
    g: (a: A) => B,
  ): AsyncIterableEither<G, B>;
} = dual(3, mapBoth_(AI.Functor));

/**
 * Returns a `AsyncIterableEither` with its error channel mapped using the specified function.
 *
 * @category error handling
 * @since 1.0.0
 */
export const mapError: {
  <E, G>(
    f: (e: E) => G,
  ): <A>(self: AsyncIterableEither<E, A>) => AsyncIterableEither<G, A>;
  <E, A, G>(
    self: AsyncIterableEither<E, A>,
    f: (e: E) => G,
  ): AsyncIterableEither<G, A>;
} = dual(2, mapError_(AI.Functor));

/**
 * @category apply
 * @since 1.0.0
 */
export const ap: <E, A>(
  fa: AsyncIterableEither<E, A>,
) => <B>(
  fab: AsyncIterableEither<E, (a: A) => B>,
) => AsyncIterableEither<E, B> = ET.ap(AI.Apply);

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
  fa: AsyncIterableEither<E2, A>,
) => <E1, B>(
  fab: AsyncIterableEither<E1, (a: A) => B>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => AsyncIterableEither<E1 | E2, B> = ap as any;

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap: {
  <A, E2, B>(
    f: (a: A) => AsyncIterableEither<E2, B>,
  ): <E1>(ma: AsyncIterableEither<E1, A>) => AsyncIterableEither<E1 | E2, B>;
  <E1, A, E2, B>(
    ma: AsyncIterableEither<E1, A>,
    f: (a: A) => AsyncIterableEither<E2, B>,
  ): AsyncIterableEither<E1 | E2, B>;
} = dual(2, flatMap_(AI.Monad));

/**
 * Same as [`flatMap`](#flatmap), but passing also the index to the iterating
 * function: the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapWithIndex =
  <A, E2, B>(f: (i: number, a: A) => AsyncIterableEither<E2, B>) =>
  <E1>(ma: AsyncIterableEither<E1, A>): AsyncIterableEither<E1 | E2, B> =>
    pipe(
      ma,
      AI.flatMapWithIndex(
        (i, ea: Either<E1, A>): AsyncIterable<Either<E1 | E2, B>> =>
          E.isLeft(ea) ? AI.of(ea) : f(i, ea.right),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIterable =
  <E, A, B>(f: (a: A) => Iterable<B>) =>
  (ma: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> =>
    pipe(
      ma,
      AI.flatMapIterable((e) =>
        E.isLeft(e) ? I.of(e) : pipe(e.right, f, I.map(E.right<E, B>)),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapEither =
  <E1, E2, A, B>(f: (a: A) => E.Either<E2, B>) =>
  (fa: AsyncIterableEither<E1, A>): AsyncIterableEither<E1 | E2, B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(pipe(a, E.flatMap(f)));
    });
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapOption =
  <E, A, B>(f: (a: A) => O.Option<B>, onNone: LazyArg<E>) =>
  (fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(pipe(a, E.flatMapOption(f, onNone)));
    });
  };

/**
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskWithIndex =
  <E, A, B>(f: (i: number, a: A) => T.Task<B>) =>
  (fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> =>
    pipe(
      fa,
      AI.flatMapTaskWithIndex((i, ea: Either<E, A>): T.Task<Either<E, B>> =>
        E.isLeft(ea) ? T.of(ea) : pipe(f(i, ea.right), T.map(E.right)),
      ),
    );

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTask = <E, A, B>(f: (a: A) => T.Task<B>) =>
  flatMapTaskWithIndex<E, A, B>((_, a) => f(a));

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskEither =
  <E1, E2, A, B>(f: (a: A) => TE.TaskEither<E2, B>) =>
  (fa: AsyncIterableEither<E1, A>): AsyncIterableEither<E1 | E2, B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(E.isLeft(a) ? a : await f(a.right)());
    });
  };

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTaskOption =
  <E, A, B>(f: (a: A) => TO.TaskOption<B>, onNone: LazyArg<E>) =>
  (fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(
        E.isLeft(a) ? a : pipe(await f(a.right)(), E.fromOption(onNone)),
      );
    });
  };

/**
 * Turns each `Right` into a `Right` of `f`'s result, or a `Left` of
 * `onNullable` where `f` gives `null` or `undefined`.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapNullable =
  <A, B, E2>(f: (a: A) => B | null | undefined, onNullable: (a: A) => E2) =>
  <E1>(
    self: AsyncIterableEither<E1, A>,
  ): AsyncIterableEither<E1 | E2, NonNullable<B>> =>
    pipe(
      self,
      AI.map((ea: Either<E1, A>): Either<E1 | E2, NonNullable<B>> => {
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
  <E1>(self: AsyncIterableEither<E1, A>): AsyncIterableEither<E1 | E2, B> =>
    pipe(
      self,
      AI.map((ea: Either<E1, A>): Either<E1 | E2, B> =>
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
  <E1, E2, B>(onLeft: (e: E1) => AsyncIterableEither<E2, B>) =>
  <A>(ma: AsyncIterableEither<E1, A>): AsyncIterableEither<E2, A | B> =>
    pipe(
      ma,
      AI.flatMap((ea: Either<E1, A>): AsyncIterable<Either<E2, A | B>> =>
        E.isLeft(ea) ? onLeft(ea.left) : AI.of(ea),
      ),
    );

/**
 * Replaces each `Left e` with the elements of `onLeft(e)`, the way
 * [`flatMap`](#flatmap) replaces each `Right`. The `Right` values pass
 * through, and so do the elements of `onLeft(e)`, `Left`s included.
 *
 * Under parallel pulls the elements come as their reads finish, as
 * `flatMap`'s do.
 *
 * @category error handling
 * @since 1.0.0
 */
export const orElse: <E1, A, E2>(
  onLeft: (e: E1) => AsyncIterableEither<E2, A>,
) => (ma: AsyncIterableEither<E1, A>) => AsyncIterableEither<E2, A> = orElseW;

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
  <E2, B>(that: LazyArg<AsyncIterableEither<E2, B>>) =>
  <E1, A>(fa: AsyncIterableEither<E1, A>): AsyncIterableEither<E2, A | B> =>
    orElseW<E1, E2, B>(() => that())(fa);

/**
 * Replaces each `Left` with the elements of `that()`: `that` is called once
 * for every `Left`. See [`orElse`](#orelse).
 *
 * @category error handling
 * @since 1.0.0
 */
export const alt: <E, A>(
  that: LazyArg<AsyncIterableEither<E, A>>,
) => (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A> = altW;

/**
 * @category instances
 * @since 1.0.0
 */
export const Alt: Alt2<URI> = {
  ...Functor,
  alt: (fa, that) => alt(that)(fa),
};

/**
 * Maps each error through a `Task`.
 *
 * @category error handling
 * @since 1.0.0
 */
export const orLeft =
  <E1, E2>(onLeft: (e: E1) => T.Task<E2>) =>
  <A>(fa: AsyncIterableEither<E1, A>): AsyncIterableEither<E2, A> =>
    pipe(
      fa,
      AI.flatMapTask((ea: Either<E1, A>): T.Task<Either<E2, A>> =>
        E.isLeft(ea) ? pipe(onLeft(ea.left), T.map(E.left)) : T.of(ea),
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
  ): <E1>(ma: AsyncIterableEither<E1, A>) => AsyncIterableEither<E1 | E2, B>;
  <A, E2>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E2,
  ): <E1, B extends A>(
    mb: AsyncIterableEither<E1, B>,
  ) => AsyncIterableEither<E1 | E2, B>;
  <A, E2>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E2,
  ): <E1>(ma: AsyncIterableEither<E1, A>) => AsyncIterableEither<E1 | E2, A>;
} =
  <A, E2>(predicate: Predicate<A>, onFalse: (a: A) => E2) =>
  <E1>(ma: AsyncIterableEither<E1, A>): AsyncIterableEither<E1 | E2, A> =>
    pipe(
      ma,
      AI.map((ea: Either<E1, A>): Either<E1 | E2, A> =>
        E.isLeft(ea) || predicate(ea.right) ? ea : E.left(onFalse(ea.right)),
      ),
    );

/**
 * Turns each `Right` that fails the predicate into a `Left` of `onFalse`.
 * Unlike [`filter`](#filter), which drops it, the element stays in the
 * stream, so the folds stop at it.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterOrElse: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
    onFalse: (a: A) => E,
  ): (ma: AsyncIterableEither<E, A>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): <B extends A>(mb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): (ma: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
} = filterOrElseW;

/**
 * Maps the value to the specified constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const as: {
  <A>(
    a: A,
  ): <E, _>(self: AsyncIterableEither<E, _>) => AsyncIterableEither<E, A>;
  <E, _, A>(self: AsyncIterableEither<E, _>, a: A): AsyncIterableEither<E, A>;
} = dual(2, as_(Functor));

/**
 * Maps the value to the void constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const asUnit: <E, _>(
  self: AsyncIterableEither<E, _>,
) => AsyncIterableEither<E, void> = asUnit_(Functor);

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
  second: AsyncIterableEither<E2, B>,
) => <E1, A>(
  first: AsyncIterableEither<E1, A>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => AsyncIterableEither<E1 | E2, A> = apFirst as any;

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
  second: AsyncIterableEither<E2, B>,
) => <E1, A>(
  first: AsyncIterableEither<E1, A>,
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
) => AsyncIterableEither<E1 | E2, B> = apSecond as any;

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
) => <E = never>(...a: A) => AsyncIterableEither<E, B> = fromIOK_(FromIO);

/**
 * @category instances
 * @since 1.0.0
 */
export const FromTask: FromTask2<URI> = {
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
) => <E = never>(...a: A) => AsyncIterableEither<E, B> = fromTaskK_(FromTask);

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
  f: (...a: A) => E.Either<E, B>,
) => (...a: A) => AsyncIterableEither<E, B> = fromEitherK_(FromEither);

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromOption: <E>(
  onNone: LazyArg<E>,
) => <A>(fa: O.Option<A>) => AsyncIterableEither<E, A> =
  fromOption_(FromEither);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromOptionK: <E>(
  onNone: LazyArg<E>,
) => <A extends ReadonlyArray<unknown>, B>(
  f: (...a: A) => O.Option<B>,
) => (...a: A) => AsyncIterableEither<E, B> = fromOptionK_(FromEither);

/**
 * @category lifting
 * @since 1.0.0
 */
export const fromPredicate: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
    onFalse: (a: A) => E,
  ): (a: A) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): <B extends A>(b: B) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
    onFalse: (a: A) => E,
  ): (a: A) => AsyncIterableEither<E, A>;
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
  (...a: A): AsyncIterableEither<E, NonNullable<B>> => {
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
  (...a: A): AsyncIterableEither<E, B> => {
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
 * @category instances
 * @since 1.0.0
 */
export const MonadTask: MonadTask2<URI> = {
  ...MonadIO,
  fromTask,
};

/**
 * Same as [`filter`](#filter), but passing also the index to the iterating function.
 *
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterWithIndex: {
  <E, A, B extends A>(
    refinementWithIndex: RefinementWithIndex<number, A, B>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
} = <E, A>(
  predicateWithIndex: PredicateWithIndex<number, A>,
): ((fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>) =>
  AI.filterWithIndex((i, a: E.Either<E, A>) => {
    if (E.isLeft(a)) {
      return true;
    }

    return predicateWithIndex(i, a.right);
  });

/**
 * @category filtering
 * @since 1.0.0
 */
export const filter: {
  <E, A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: Predicate<A>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
} = <E, A>(predicate: Predicate<A>) =>
  filterWithIndex<E, A>((_, a) => predicate(a));

/**
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterTaskWithIndex: {
  <E, A>(
    predicateWithIndex: AI.PredicateTaskWithIndex<number, A>,
  ): <B extends A>(fb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicateWithIndex: AI.PredicateTaskWithIndex<number, A>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
  /* eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters */
} = <E, A>(predicateWithIndex: AI.PredicateTaskWithIndex<number, A>) =>
  AI.filterTaskWithIndex<E.Either<E, A>>((i, a) => {
    if (E.isLeft(a)) {
      return T.of(true);
    }

    return predicateWithIndex(i, a.right);
  });

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterTask: {
  <E, A>(
    predicate: AI.PredicateTask<A>,
  ): <B extends A>(fb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: AI.PredicateTask<A>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
} = <E, A>(predicate: AI.PredicateTask<A>) =>
  filterTaskWithIndex<E, A>((_, a) => predicate(a));

/**
 * @category filtering
 * @since 1.0.0
 */
export interface PredicateTaskEitherWithIndex<I, E, A> {
  (i: I, a: A): TE.TaskEither<E, boolean>;
}

/**
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterTaskEitherWithIndex: {
  <E, A>(
    predicateWithIndex: PredicateTaskEitherWithIndex<number, E, A>,
  ): <B extends A>(fb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicateWithIndex: PredicateTaskEitherWithIndex<number, E, A>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
} =
  <E, A>(predicateWithIndex: PredicateTaskEitherWithIndex<number, E, A>) =>
  (fa: AsyncIterableEither<E, A>) =>
    pullFilterMap(fa, async (index, a): Promise<O.Option<E.Either<E, A>>> => {
      if (E.isLeft(a)) {
        return O.some(a);
      }
      const keep = await predicateWithIndex(index, a.right)();
      if (E.isLeft(keep)) {
        return O.some(keep);
      }
      return keep.right ? O.some(a) : O.none;
    });

/**
 * @category filtering
 * @since 1.0.0
 */
export interface PredicateTaskEither<E, A> {
  (a: A): TE.TaskEither<E, boolean>;
}

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterTaskEither: {
  <E, A>(
    predicate: PredicateTaskEither<E, A>,
  ): <B extends A>(fb: AsyncIterableEither<E, B>) => AsyncIterableEither<E, B>;
  <E, A>(
    predicate: PredicateTaskEither<E, A>,
  ): (fa: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
} = <E, A>(predicate: PredicateTaskEither<E, A>) =>
  filterTaskEitherWithIndex<E, A>((_, a) => predicate(a));

/**
 * Same as [`filter`](#filter), but passing also the index to the iterating function.
 *
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapWithIndex =
  <E, A, B>(f: (i: number, a: A) => O.Option<B>) =>
  (fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> =>
    pullFilterMap(fa, (index, a): O.Option<E.Either<E, B>> =>
      E.isLeft(a) ? O.some(a) : pipe(f(index, a.right), O.map(E.right)),
    );

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMap = <E, A, B>(f: (a: A) => O.Option<B>) =>
  filterMapWithIndex<E, A, B>((_, a) => f(a));

/**
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTaskWithIndex =
  <E, A, B>(f: (i: number, a: A) => T.Task<O.Option<B>>) =>
  (fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> =>
    pullFilterMap(fa, async (index, a): Promise<O.Option<E.Either<E, B>>> =>
      E.isLeft(a) ? O.some(a) : pipe(await f(index, a.right)(), O.map(E.right)),
    );

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTask = <E, A, B>(f: (a: A) => T.Task<O.Option<B>>) =>
  filterMapTaskWithIndex<E, A, B>((_, a) => f(a));

/**
 * The index is the element's position in the stream, `Left`s included,
 * whatever order parallel pulls finish in.
 *
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTaskEitherWithIndex =
  <E, A, B>(f: (i: number, a: A) => TE.TaskEither<E, O.Option<B>>) =>
  (fa: AsyncIterableEither<E, A>): AsyncIterableEither<E, B> =>
    pullFilterMap(fa, async (index, a): Promise<O.Option<E.Either<E, B>>> => {
      if (E.isLeft(a)) {
        return O.some(a);
      }
      const eitherOptionB = await f(index, a.right)();
      if (E.isLeft(eitherOptionB)) {
        return O.some(eitherOptionB);
      }
      return pipe(eitherOptionB.right, O.map(E.right));
    });

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapTaskEither = <E, A, B>(
  f: (a: A) => TE.TaskEither<E, O.Option<B>>,
) => filterMapTaskEitherWithIndex<E, A, B>((_, a) => f(a));

/**
 * Unwraps the `Right(Some(a))` values and drops the `Right(None)` ones.
 * `Left` values stay, so the folds still stop at them.
 *
 * @category filtering
 * @since 1.0.0
 */
export const compact: <E, A>(
  fa: AsyncIterableEither<E, O.Option<A>>,
) => AsyncIterableEither<E, A> = /*#__PURE__*/ filterMap(identity);

/**
 * Splits the stream in two with one read of it: `left` gets the `Right`
 * values `f` gives as `Left`, `right` those it gives as `Right`. Each `Left`
 * goes to both halves, so the folds of both stop at it, and `partition`
 * equals the two filters. The index is the element's position in the stream,
 * `Left`s included.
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
  <E, A, B, C>(f: (i: number, a: A) => Either<B, C>) =>
  (
    fa: AsyncIterableEither<E, A>,
  ): Separated<AsyncIterableEither<E, B>, AsyncIterableEither<E, C>> => {
    const [lefts, rights] = splitAsync(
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
 * Splits the stream in two with one read of it. See
 * [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMap = <E, A, B, C>(f: (a: A) => Either<B, C>) =>
  partitionMapWithIndex<E, A, B, C>((_, a) => f(a));

/**
 * Splits the stream in two with one read of it: `left` gets the `Right`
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
    fa: AsyncIterableEither<E, A>,
  ) => Separated<AsyncIterableEither<E, A>, AsyncIterableEither<E, B>>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(
    fb: AsyncIterableEither<E, B>,
  ) => Separated<AsyncIterableEither<E, B>, AsyncIterableEither<E, B>>;
  <E, A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (
    fa: AsyncIterableEither<E, A>,
  ) => Separated<AsyncIterableEither<E, A>, AsyncIterableEither<E, A>>;
} = <E, A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  partitionMapWithIndex<E, A, A, A>((i, a) =>
    predicateWithIndex(i, a) ? E.right(a) : E.left(a),
  );

/**
 * Splits the stream in two with one read of it: `left` gets the `Right`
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
    fa: AsyncIterableEither<E, A>,
  ) => Separated<AsyncIterableEither<E, A>, AsyncIterableEither<E, B>>;
  <E, A>(
    predicate: Predicate<A>,
  ): <B extends A>(
    fb: AsyncIterableEither<E, B>,
  ) => Separated<AsyncIterableEither<E, B>, AsyncIterableEither<E, B>>;
  <E, A>(
    predicate: Predicate<A>,
  ): (
    fa: AsyncIterableEither<E, A>,
  ) => Separated<AsyncIterableEither<E, A>, AsyncIterableEither<E, A>>;
} = <E, A>(predicate: Predicate<A>) =>
  partitionWithIndex<E, A>((_, a) => predicate(a));

/**
 * Splits a stream of `Right(Either)` values into the inner `Left` and
 * `Right` values, with one read of it; each outer `Left` goes to both
 * halves. See [`partitionMapWithIndex`](#partitionmapwithindex).
 *
 * @category filtering
 * @since 1.0.0
 */
export const separate: <E, A, B>(
  fa: AsyncIterableEither<E, Either<A, B>>,
) => Separated<AsyncIterableEither<E, A>, AsyncIterableEither<E, B>> =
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
  filter: <E, A>(fa: AsyncIterableEither<E, A>, predicate: Predicate<A>) =>
    filter(predicate)(fa),
  filterMap: (fa, f) => pipe(fa, filterMap(f)),
  partition: <E, A>(fa: AsyncIterableEither<E, A>, predicate: Predicate<A>) =>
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
    fa: AsyncIterableEither<E, A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => pipe(fa, filterWithIndex(predicateWithIndex)),
  filterMapWithIndex: (fa, f) => pipe(fa, filterMapWithIndex(f)),
  partitionWithIndex: <E, A>(
    fa: AsyncIterableEither<E, A>,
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
    self: AsyncIterableEither<E1, A>,
    f: (a: A) => AsyncIterableEither<E2, _>,
  ): AsyncIterableEither<E1 | E2, A>;
  <A, E2, _>(
    f: (a: A) => AsyncIterableEither<E2, _>,
  ): <E1>(self: AsyncIterableEither<E1, A>) => AsyncIterableEither<E2 | E1, A>;
} = dual(2, tap_(Chain));

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapTask: {
  <A, _>(
    f: (a: A) => T.Task<_>,
  ): <E>(self: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
  <E, A, _>(
    self: AsyncIterableEither<E, A>,
    f: (a: A) => T.Task<_>,
  ): AsyncIterableEither<E, A>;
} = dual(
  2,
  <E, A, _>(
    self: AsyncIterableEither<E, A>,
    f: (a: A) => T.Task<_>,
  ): AsyncIterableEither<E, A> =>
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
  <A, E2, _>(
    f: (a: A) => TE.TaskEither<E2, _>,
  ): <E1>(self: AsyncIterableEither<E1, A>) => AsyncIterableEither<E1 | E2, A>;
  <E1, A, E2, _>(
    self: AsyncIterableEither<E1, A>,
    f: (a: A) => TE.TaskEither<E2, _>,
  ): AsyncIterableEither<E1 | E2, A>;
} = /*#__PURE__*/ dual(
  2,
  <E1, A, E2, _>(
    self: AsyncIterableEither<E1, A>,
    f: (a: A) => TE.TaskEither<E2, _>,
  ): AsyncIterableEither<E1 | E2, A> =>
    pipe(
      self,
      flatMapTaskEither((a: A) => () => f(a)().then(E.as(a))),
    ),
);

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapIO: {
  <A, _>(
    f: (a: A) => IO<_>,
  ): <E>(self: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A>;
  <E, A, _>(
    self: AsyncIterableEither<E, A>,
    f: (a: A) => IO<_>,
  ): AsyncIterableEither<E, A>;
} = dual(
  2,
  <E, A, _>(
    self: AsyncIterableEither<E, A>,
    f: (a: A) => IO<_>,
  ): AsyncIterableEither<E, A> =>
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
export const tapEither: {
  <A, E2, _>(
    f: (a: A) => Either<E2, _>,
  ): <E1>(self: AsyncIterableEither<E1, A>) => AsyncIterableEither<E2 | E1, A>;
  <E1, A, E2, _>(
    self: AsyncIterableEither<E1, A>,
    f: (a: A) => Either<E2, _>,
  ): AsyncIterableEither<E1 | E2, A>;
} = dual(
  2,
  <E1, A, E2, _>(
    self: AsyncIterableEither<E1, A>,
    f: (a: A) => Either<E2, _>,
  ): AsyncIterableEither<E1 | E2, A> =>
    pipe(self, AI.map(E.flatMap((a: A) => pipe(f(a), E.as(a))))),
);

/**
 * Returns an effect that effectfully "peeks" at the failure of this effect.
 *
 * @category error handling
 * @since 1.0.0
 */
export const tapError: {
  <E1, E2, _>(
    onLeft: (e: E1) => AsyncIterableEither<E2, _>,
  ): <A>(self: AsyncIterableEither<E1, A>) => AsyncIterableEither<E1 | E2, A>;
  <E1, A, E2, _>(
    self: AsyncIterableEither<E1, A>,
    onLeft: (e: E1) => AsyncIterableEither<E2, _>,
  ): AsyncIterableEither<E1 | E2, A>;
} = dual(2, tapError_(AI.Monad));

/**
 * @category error handling
 * @since 1.0.0
 */
export const tapErrorIO: <E, B>(
  onLeft: (e: E) => IO<B>,
) => <A>(ma: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A> =
  (onLeft) => (ma) =>
    pipe(
      ma,
      AI.map((ea) => {
        if (E.isLeft(ea)) {
          onLeft(ea.left)();
        }
        return ea;
      }),
    );

/**
 * @category error handling
 * @since 1.0.0
 */
export const tapErrorTask: <E, B>(
  onLeft: (e: E) => T.Task<B>,
) => <A>(ma: AsyncIterableEither<E, A>) => AsyncIterableEither<E, A> =
  <E, B>(onLeft: (e: E) => T.Task<B>) =>
  <A>(ma: AsyncIterableEither<E, A>): AsyncIterableEither<E, A> =>
    pipe(
      ma,
      AI.flatMapTask((ea): T.Task<Either<E, A>> =>
        E.isLeft(ea) ? () => onLeft(ea.left)().then(() => ea) : T.of(ea),
      ),
    );

/**
 * @category error handling
 * @since 1.0.0
 */
export const tapErrorTaskEither: <E1, E2, B>(
  onLeft: (e: E1) => TE.TaskEither<E2, B>,
) => <A>(ma: AsyncIterableEither<E1, A>) => AsyncIterableEither<E1 | E2, A> =
  <E1, E2, B>(onLeft: (e: E1) => TE.TaskEither<E2, B>) =>
  <A>(ma: AsyncIterableEither<E1, A>): AsyncIterableEither<E1 | E2, A> =>
    pipe(
      ma,
      AI.flatMapTask((ea): T.Task<Either<E1 | E2, A>> =>
        E.isLeft(ea)
          ? () =>
              onLeft(ea.left)().then((result): Either<E1 | E2, A> =>
                E.isLeft(result) ? result : ea,
              )
          : T.of(ea),
      ),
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
  mma: AsyncIterableEither<E1, AsyncIterableEither<E2, A>>,
) => AsyncIterableEither<E1 | E2, A> = flatMap(identity);

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatten: <E, A>(
  mma: AsyncIterableEither<E, AsyncIterableEither<E, A>>,
) => AsyncIterableEither<E, A> = flattenW;

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flattenIterable: <E, A>(
  mma: AsyncIterableEither<E, Iterable<A>>,
) => AsyncIterableEither<E, A> = flatMapIterable(identity);

// -------------------------------------------------------------------------------------
// do notation
// -------------------------------------------------------------------------------------
/**
 * @category do notation
 * @since 1.0.0
 */
export const Do: AsyncIterableEither<never, {}> = of({});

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
  f: (a: A) => AsyncIterableEither<E2, B>,
) => <E1>(fa: AsyncIterableEither<E1, A>) => AsyncIterableEither<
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
  fb: AsyncIterableEither<E2, B>,
) => <E1>(fa: AsyncIterableEither<E1, A>) => AsyncIterableEither<
  E1 | E2,
  { readonly [K in keyof A | N]: K extends keyof A ? A[K] : B }
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
> = apS as any;

/**
 * Collects the `Right` values into an Iterable, pulling up to `limit` at a
 * time, and stops at the first `Left`. See [`toArrayPar`](#toarraypar) for
 * the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export function toIterablePar<E, A>(limit: number, options?: AI.OrderOptions) {
  return flow(toArrayPar<E, A>(limit, options), TE.map(I.fromReadonlyArray));
}

/**
 * Same as [`toIterablePar`](#toiterablepar).
 *
 * @deprecated Use [`toIterablePar`](#toiterablepar). Kept as an alias, to be removed in 2.0.0.
 * @category folding
 * @since 1.0.0
 */
export function toIterableLimited<E, A>(
  limit: number,
  options?: AI.OrderOptions,
) {
  return toIterablePar<E, A>(limit, options);
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toIterableSeq<E, A>() {
  return toIterablePar<E, A>(1);
}

/**
 * Collects the `Right` values into an Array, pulling up to `limit` at a time,
 * and stops at the first `Left`.
 *
 * By default values come as their pulls finish, and the fold stops at the
 * first `Left` to arrive. With `{ keepOrder: true }` values come in the order
 * their pulls started, and "first" means first in that order, so for a source
 * read directly, or through one-to-one combinators, the result is the same as
 * `toArraySeq`: every `Right` in source order, or the first `Left`.
 *
 * @category folding
 * @since 1.0.0
 */
export function toArrayPar<E, A>(
  limit: number,
  options?: AI.OrderOptions,
): (fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, Array<A>> {
  return flow(
    collect<Either<E, A>>(limit, E.isRight, options?.keepOrder),
    T.map(({ values, stop }) =>
      O.isSome(stop) && E.isLeft(stop.value)
        ? E.left(stop.value.left)
        : E.right(values.flatMap((a) => (E.isRight(a) ? [a.right] : []))),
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
export function toArrayLimited<E, A>(limit: number, options?: AI.OrderOptions) {
  return toArrayPar<E, A>(limit, options);
}

/**
 * @category folding
 * @since 1.0.0
 */
export function toArraySeq<E, A>() {
  return toArrayPar<E, A>(1);
}

/**
 * Pulls up to `limit` elements at a time and reduces the `Right` values,
 * stopping at the first `Left`, which becomes the result.
 *
 * By default `f` sees values as their pulls finish, and the fold stops at
 * the first `Left` to arrive. With `{ keepOrder: true }` `f` sees them in the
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
): <E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, B> {
  const reduce = reduceUntil<Either<unknown, A>, B>(
    limit,
    E.isRight,
    () => b,
    (i, b, ea) => (E.isRight(ea) ? f(i, b, ea.right) : b),
    options?.keepOrder,
  );

  return <E>(fa: AsyncIterableEither<E, A>) =>
    pipe(
      reduce(fa),
      T.map(({ b, stop }): Either<E, B> =>
        O.isSome(stop) && E.isLeft(stop.value)
          ? E.left(stop.value.left as E)
          : E.right(b),
      ),
    );
}

/**
 * Pulls up to `limit` elements at a time and reduces the `Right` values,
 * stopping at the first `Left`. See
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
): <E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, B> {
  return reduceWithIndexPar<A, B>(b, (_, b, a) => f(b, a), limit, options);
}

/**
 * Reduces the `Right` values in source order, one pull at a time, and stops
 * at the first `Left`.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceWithIndexSeq<A, B>(
  b: B,
  f: (i: number, b: B, a: A) => B,
): <E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, B> {
  return reduceWithIndexPar(b, f, 1);
}

/**
 * Reduces the `Right` values in source order, one pull at a time, and stops
 * at the first `Left`.
 *
 * @category folding
 * @since 1.0.0
 */
export function reduceSeq<A, B>(
  b: B,
  f: (b: B, a: A) => B,
): <E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, B> {
  return reducePar(b, f, 1);
}

/**
 * Pulls up to `limit` elements at a time and combines the `Right` values,
 * stopping at the first `Left`. See
 * [`reduceWithIndexPar`](#reducewithindexpar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexPar =
  <M>(M: Monoid<M>, limit: number, options?: AI.OrderOptions) =>
  <A>(
    f: (i: number, a: A) => M,
  ): (<E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, M>) =>
    reduceWithIndexPar<A, M>(
      M.empty,
      (i, b, a) => M.concat(b, f(i, a)),
      limit,
      options,
    );

/**
 * Pulls up to `limit` elements at a time and combines the `Right` values,
 * stopping at the first `Left`. See
 * [`reduceWithIndexPar`](#reducewithindexpar) for the order, and `keepOrder`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapPar =
  <M>(M: Monoid<M>, limit: number, options?: AI.OrderOptions) =>
  <A>(
    f: (a: A) => M,
  ): (<E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, M>) =>
    foldMapWithIndexPar(M, limit, options)((_, a: A) => f(a));

/**
 * Combines the `Right` values in source order, one pull at a time, and stops
 * at the first `Left`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndexSeq =
  <M>(M: Monoid<M>) =>
  <A>(
    f: (i: number, a: A) => M,
  ): (<E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, M>) =>
    foldMapWithIndexPar(M, 1)(f);

/**
 * Combines the `Right` values in source order, one pull at a time, and stops
 * at the first `Left`.
 *
 * @category folding
 * @since 1.0.0
 */
export const foldMapSeq =
  <M>(M: Monoid<M>) =>
  <A>(
    f: (a: A) => M,
  ): (<E>(fa: AsyncIterableEither<E, A>) => TE.TaskEither<E, M>) =>
    foldMapWithIndexPar(M, 1)((_, a: A) => f(a));
