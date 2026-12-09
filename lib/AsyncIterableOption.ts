/**
 * ```ts
 * export interface AsyncIterableOption<A> extends AsyncIterable<Option<A>> {}
 * ```
 *
 * `AsyncIterableOption<A>` represents an asynchronous stream that yields and optional values of type `A`.
 * If you want to represent an asynchronous stream that never fails, please see `AsyncIterable`.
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
import * as chainable from "fp-ts/lib/Chain.js";
import { Compactable1, compact as compact_ } from "fp-ts/lib/Compactable.js";
import { Either, isLeft, right } from "fp-ts/lib/Either.js";
import {
  filterMap as filterMap_,
  filter as filter_,
} from "fp-ts/lib/Filterable.js";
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
import { IO } from "fp-ts/lib/IO.js";
import { Monad1 } from "fp-ts/lib/Monad.js";
import { MonadIO1 } from "fp-ts/lib/MonadIO.js";
import { MonadTask1 } from "fp-ts/lib/MonadTask.js";
import { MonadThrow1 } from "fp-ts/lib/MonadThrow.js";
import * as O from "fp-ts/lib/Option.js";
import { Option } from "fp-ts/lib/Option.js";
import * as OT from "fp-ts/lib/OptionT.js";
import { Pointed1 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import * as T from "fp-ts/lib/Task.js";
import { Task } from "fp-ts/lib/Task.js";
import * as TE from "fp-ts/lib/TaskEither.js";
import { TaskEither } from "fp-ts/lib/TaskEither.js";
import * as TO from "fp-ts/lib/TaskOption.js";
import { LazyArg, flow, identity, pipe } from "fp-ts/lib/function.js";
import * as AI from "./AsyncIterable.js";
import { AsyncIterableEither } from "./AsyncIterableEither.js";
import { collect } from "./internalReduce.js";
import * as I from "./Iterable.js";
import { asUnit as asUnit_, as as as_, dual, tap as tap_ } from "./internal.js";
import { flatMap as flatMap_ } from "./internalOption.js";
import { consume, fromPull } from "./internalProtocol.js";
import { TaskOption } from "fp-ts/lib/TaskOption.js";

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
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapTask =
  <A, B>(f: (a: A) => T.Task<B>) =>
  (fa: AsyncIterableOption<A>): AsyncIterableOption<B> => {
    const pull = consume(fa);
    return fromPull(async () => {
      const maybeA = await pull();
      if (O.isNone(maybeA)) {
        return O.none;
      }

      const a = maybeA.value;
      return O.some(O.isNone(a) ? a : O.some(await f(a.value)()));
    });
  };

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
 * @category sequencing
 * @since 1.0.0
 */
export const flatten: <A>(
  mma: AsyncIterableOption<AsyncIterableOption<A>>,
) => AsyncIterableOption<A> = flatMap(identity);

/**
 * @category filtering
 * @since 1.0.0
 */
export const compact: Compactable1<URI>["compact"] = compact_(
  AI.Functor,
  O.Compactable,
);

/**
 * @category filtering
 * @since 1.0.0
 */
export const filter: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fb: AsyncIterableOption<A>) => AsyncIterableOption<B>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: AsyncIterableOption<B>) => AsyncIterableOption<B>;
  <A>(
    predicate: Predicate<A>,
  ): (fa: AsyncIterableOption<A>) => AsyncIterableOption<A>;
} = filter_(AI.Functor, O.Filterable);

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMap: <A, B>(
  f: (a: A) => Option<B>,
) => (fga: AsyncIterableOption<A>) => AsyncIterableOption<B> = filterMap_(
  AI.Functor,
  O.Filterable,
);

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
 * @deprecated Use [`toIterablePar`](#toiterablepar). Kept as an alias, to be removed in the next major version.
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
 * @deprecated Use [`toArrayPar`](#toarraypar). Kept as an alias, to be removed in the next major version.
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
