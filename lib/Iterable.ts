/**
 * The Iterable module provides tools for working with Typescript's Iterable<T> type in a functional way.
 *
 * In functional jargon, this module provides a monadic interface over Typescript's Iterable<T>.
 *
 * This module does not implement functions that would degrade the performance of an Iterable. Any Iterable can easily be converted to an Array.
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
import { Foldable1 } from "fp-ts/lib/Foldable.js";
import { FoldableWithIndex1 } from "fp-ts/lib/FoldableWithIndex.js";
import { FromIO1 } from "fp-ts/lib/FromIO.js";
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
import { NaturalTransformation11 } from "fp-ts/lib/NaturalTransformation.js";
import * as O from "fp-ts/lib/Option.js";
import { Option } from "fp-ts/lib/Option.js";
import { Pointed1 } from "fp-ts/lib/Pointed.js";
import { Predicate } from "fp-ts/lib/Predicate.js";
import * as RA from "fp-ts/lib/ReadonlyArray.js";
import { ReadonlyNonEmptyArray } from "fp-ts/lib/ReadonlyNonEmptyArray.js";
import { Refinement } from "fp-ts/lib/Refinement.js";
import { Separated } from "fp-ts/lib/Separated.js";
import { Unfoldable1 } from "fp-ts/lib/Unfoldable.js";
import { Zero1, guard as guard_ } from "fp-ts/lib/Zero.js";
import { LazyArg, identity, pipe } from "fp-ts/lib/function.js";
import {
  asUnit as asUnit_,
  as as as_,
  chunkSize,
  dual,
  tapIO as tapIO_,
  tap as tap_,
  toCount,
} from "./internal.js";
import { splitSync } from "./internalSplit.js";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export const URI = "Iterable";

/**
 * @category type lambdas
 * @since 1.0.0
 */
export type URI = typeof URI;

declare module "fp-ts/lib/HKT" {
  export interface URItoKind<A> {
    readonly [URI]: Iterable<A>;
  }
}

/**
 * Return a `Iterable` with elements initialized with `f(i)`.
 * Iterable stops when f return O.none
 *
 * @category constructors
 * @since 1.0.0
 */
export const makeByWithIndex: <A>(
  f: (i: number) => Option<A>,
) => Iterable<A> = (f) => ({
  *[Symbol.iterator]() {
    for (let i = 0, el = f(i); O.isSome(el); i++, el = f(i)) {
      yield el.value;
    }
  },
});

/**
 * @category constructors
 * @since 1.0.0
 */
export const makeBy = <A>(f: () => Option<A>): Iterable<A> =>
  makeByWithIndex(() => f());

/**
 * @category constructors
 * @since 1.0.0
 */
export const unfold = <A, B>(
  b: B,
  f: (b: B) => Option<readonly [A, B]>,
): Iterable<A> => ({
  *[Symbol.iterator]() {
    let bb: B = b;

    for (let mt = f(bb); O.isSome(mt); mt = f(bb)) {
      const [a, b] = mt.value;
      bb = b;
      yield a;
    }
  },
});

/**
 * @category conversions
 * @since 1.0.0
 */
export const fromIO: <A>(fa: IO<A>) => Iterable<A> = (ma) => ({
  *[Symbol.iterator]() {
    yield ma();
  },
});

/**
 * Wraps the array in an iterable that only iterates it, so the array's own
 * methods are out of reach.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromReadonlyArray: NaturalTransformation11<RA.URI, URI> = (
  ax,
) => ({
  *[Symbol.iterator]() {
    for (const a of ax) {
      yield a;
    }
  },
});

/**
 * @category constructors
 * @since 1.0.0
 */
export const of: Pointed1<URI>["of"] = (a) => ({
  *[Symbol.iterator]() {
    yield a;
  },
});

/**
 * The `Some` value, or nothing for `None`.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromOption = <A>(fa: Option<A>): Iterable<A> => ({
  *[Symbol.iterator]() {
    if (O.isSome(fa)) {
      yield fa.value;
    }
  },
});

/**
 * The `Right` value, or nothing for a `Left`.
 *
 * @category conversions
 * @since 1.0.0
 */
export const fromEither = <E, A>(fa: Either<E, A>): Iterable<A> => ({
  *[Symbol.iterator]() {
    if (fa._tag === "Right") {
      yield fa.right;
    }
  },
});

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
  (fa: Iterable<A>): Iterable<B> => ({
    *[Symbol.iterator]() {
      let i = 0;

      for (const a of fa) {
        yield f(i++, a);
      }
    },
  });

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
 * Maps the value to the specified constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const as: {
  <A>(a: A): <_>(self: Iterable<_>) => Iterable<A>;
  <_, A>(self: Iterable<_>, a: A): Iterable<A>;
} = dual(2, as_(Functor));

/**
 * Maps the value to the void constant value.
 *
 * @category mapping
 * @since 1.0.0
 */
export const asUnit: <_>(self: Iterable<_>) => Iterable<void> =
  asUnit_(Functor);

/**
 * @category mapping
 * @since 1.0.0
 */
export const flap = flap_(Functor);

/**
 * @category apply
 * @since 1.0.0
 */
export const ap =
  <A>(fa: Iterable<A>) =>
  <B>(fab: Iterable<(a: A) => B>): Iterable<B> => ({
    *[Symbol.iterator]() {
      for (const ab of fab) {
        for (const a of fa) {
          yield ab(a);
        }
      }
    },
  });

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
 * Same as [`flatMap`](#flatmap), but passing also the index to the iterating
 * function.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapWithIndex =
  <A, B>(f: (i: number, a: A) => Iterable<B>) =>
  (fa: Iterable<A>): Iterable<B> => ({
    *[Symbol.iterator]() {
      let i = 0;
      for (const a of fa) {
        yield* f(i++, a);
      }
    },
  });

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatMap = <A, B>(f: (a: A) => Iterable<B>) =>
  flatMapWithIndex((_i, a: A) => f(a));

/**
 * @category sequencing
 * @since 1.0.0
 */
export const flatten: <A>(mma: Iterable<Iterable<A>>) => Iterable<A> =
  /*#__PURE__*/ flatMap(identity);

/**
 * Runs the `IO` for each element and gives its result.
 *
 * @category sequencing
 * @since 1.0.0
 */
export const flatMapIO = <A, B>(f: (a: A) => IO<B>) => map((a: A) => f(a)());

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
export const MonadIO: MonadIO1<URI> = {
  ...Monad,
  fromIO,
};

/**
 * The iterable with no elements.
 *
 * @category constructors
 * @since 1.0.0
 */
export const zero = <A>(): Iterable<A> => fromReadonlyArray<A>([]);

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
  <B>(that: LazyArg<Iterable<B>>) =>
  <A>(fa: Iterable<A>): Iterable<A | B> => ({
    *[Symbol.iterator]() {
      yield* fa;
      yield* that();
    },
  });

/**
 * Yields every element of `fa`, then every element of `that()`, as
 * `ReadonlyArray.alt` concatenates. `that` is called each time an iteration
 * reaches the end of `fa`.
 *
 * @category error handling
 * @since 1.0.0
 */
export const alt: <A>(
  that: LazyArg<Iterable<A>>,
) => (fa: Iterable<A>) => Iterable<A> = altW;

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
export const guard: (b: boolean) => Iterable<void> = /*#__PURE__*/ guard_(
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
  ): (fa: Iterable<A>) => Iterable<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: Iterable<B>) => Iterable<B>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: Iterable<A>) => Iterable<A>;
} =
  <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  (fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      let i = 0;

      for (const a of fa) {
        if (predicateWithIndex(i++, a)) {
          yield a;
        }
      }
    },
  });

/**
 * @category filtering
 * @since 1.0.0
 */
export const filter: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: Iterable<A>) => Iterable<B>;
  <A>(predicate: Predicate<A>): <B extends A>(fb: Iterable<B>) => Iterable<B>;
  <A>(predicate: Predicate<A>): (fa: Iterable<A>) => Iterable<A>;
} =
  <A>(predicate: Predicate<A>) =>
  (fa: Iterable<A>) => ({
    *[Symbol.iterator]() {
      for (const a of fa) {
        if (predicate(a)) {
          yield a;
        }
      }
    },
  });

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMapWithIndex =
  <A, B>(f: (i: number, a: A) => Option<B>) =>
  (fa: Iterable<A>): Iterable<B> => ({
    *[Symbol.iterator]() {
      let i = 0;

      for (const a of fa) {
        const optionB = f(i++, a);
        if (O.isSome(optionB)) {
          yield optionB.value;
        }
      }
    },
  });

/**
 * @category filtering
 * @since 1.0.0
 */
export const filterMap = <A, B>(f: (a: A) => Option<B>) =>
  filterMapWithIndex<A, B>((_, a) => f(a));

/**
 * Compacts an Iterable of `Option`s discarding the `None` values and
 * keeping the `Some` values. It returns a new array containing the values of
 * the `Some` options.
 * @category filtering
 * @since 1.0.0
 */
export const compact: <A>(fa: Iterable<Option<A>>) => Iterable<A> =
  /*#__PURE__*/ filterMap(identity);

/**
 * @category filtering
 * @since 1.0.0
 */
export const rights = <E, A>(fa: Iterable<Either<E, A>>): Iterable<A> => ({
  *[Symbol.iterator]() {
    for (const a of fa) {
      if (a._tag === "Right") {
        yield a.right;
      }
    }
  },
});

/**
 * @category filtering
 * @since 1.0.0
 */
export const lefts = <E, A>(ai: Iterable<Either<E, A>>): Iterable<E> => ({
  *[Symbol.iterator]() {
    for (const a of ai) {
      if (a._tag === "Left") {
        yield a.left;
      }
    }
  },
});

/**
 * Splits the iterable in two with one read of it: `left` gets the values `f`
 * gives as `Left`, `right` those it gives as `Right`. The index is the
 * element's position in the source.
 *
 * Iterating a half joins the current read of the source if the half hasn't
 * iterated it yet, and starts a new read if it has. Iterating both halves
 * once reads the source once, so a single-use source such as a generator
 * object can be split. Elements one half reads for the other wait in a buffer
 * until the other takes them: a half iterated far ahead of the other, or the
 * other never iterated, keeps the other's elements in memory.
 *
 * @category filtering
 * @since 1.0.0
 */
export const partitionMapWithIndex =
  <A, B, C>(f: (i: number, a: A) => Either<B, C>) =>
  (fa: Iterable<A>): Separated<Iterable<B>, Iterable<C>> => {
    const [left, right] = splitSync(fa, (i, a: A) => {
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
  ): (fa: Iterable<A>) => Separated<Iterable<A>, Iterable<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): <B extends A>(fb: Iterable<B>) => Separated<Iterable<B>, Iterable<B>>;
  <A>(
    predicateWithIndex: PredicateWithIndex<number, A>,
  ): (fa: Iterable<A>) => Separated<Iterable<A>, Iterable<A>>;
} =
  <A>(predicateWithIndex: PredicateWithIndex<number, A>) =>
  (fa: Iterable<A>): Separated<Iterable<A>, Iterable<A>> => {
    const [left, right] = splitSync(fa, (i, a: A) =>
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
  ): (fa: Iterable<A>) => Separated<Iterable<A>, Iterable<B>>;
  <A>(
    predicate: Predicate<A>,
  ): <B extends A>(fb: Iterable<B>) => Separated<Iterable<B>, Iterable<B>>;
  <A>(
    predicate: Predicate<A>,
  ): (fa: Iterable<A>) => Separated<Iterable<A>, Iterable<A>>;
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
  fa: Iterable<Either<A, B>>,
) => Separated<Iterable<A>, Iterable<B>> = /*#__PURE__*/ partitionMap(identity);

/**
 * Creates a new `Iterable` removing duplicate elements, keeping the first occurrence of an element,
 * based on a `Eq<A>`.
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
  (fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      const uniques: Array<A> = [];

      for (const a of fa) {
        if (uniques.every((o) => !E.equals(o, a))) {
          uniques.push(a);
          yield a;
        }
      }
    },
  });

/**
 * Creates a new `Iterable` removing duplicate elements, keeping the first
 * occurrence, where two elements are duplicates when `key` gives them the
 * same key. Keys are compared as a `Set` compares them (SameValueZero: by
 * value for primitives, by reference for objects), so this is linear.
 *
 * @category filtering
 * @since 1.0.0
 */
export const uniqBy =
  <A>(key: (a: A) => unknown) =>
  (fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      const seen = new Set<unknown>();

      for (const a of fa) {
        const k = key(a);
        if (!seen.has(k)) {
          seen.add(k);
          yield a;
        }
      }
    },
  });

/**
 * Keeps the first `n` elements. `n` is rounded toward zero, and below 1
 * keeps none (`NaN` included), and reads the source no further.
 *
 * @category combinators
 * @since 1.0.0
 */
export const takeLeft =
  (n: number) =>
  <A>(fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      const count = toCount(n);
      if (count <= 0) {
        return;
      }

      let taken = 0;
      for (const a of fa) {
        yield a;
        if (++taken >= count) {
          return;
        }
      }
    },
  });

/**
 * Drops the first `n` elements, as `ReadonlyArray.dropLeft` does. `n` is
 * rounded toward zero, and below 1 drops none (`NaN` included).
 *
 * @category combinators
 * @since 1.0.0
 */
export const dropLeft =
  (n: number) =>
  <A>(fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      const count = toCount(n);
      let i = 0;
      for (const a of fa) {
        if (i++ >= count) {
          yield a;
        }
      }
    },
  });

/**
 * Keeps the elements up to the first that fails the predicate, and reads the
 * source no further.
 *
 * @category combinators
 * @since 1.0.0
 */
export const takeLeftWhile: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: Iterable<A>) => Iterable<B>;
  <A>(predicate: Predicate<A>): <B extends A>(fb: Iterable<B>) => Iterable<B>;
  <A>(predicate: Predicate<A>): (fa: Iterable<A>) => Iterable<A>;
} =
  <A>(predicate: Predicate<A>) =>
  (fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      for (const a of fa) {
        if (!predicate(a)) {
          return;
        }
        yield a;
      }
    },
  });

/**
 * Drops the elements up to the first that fails the predicate, and keeps
 * that one and every one after it.
 *
 * @category combinators
 * @since 1.0.0
 */
export const dropLeftWhile: {
  // first, so an untyped predicate gets its type from the pipe; it keeps
  // `A`, since elements after the first failure can pass or fail
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: Iterable<A>) => Iterable<A>;
  <A>(predicate: Predicate<A>): <B extends A>(fb: Iterable<B>) => Iterable<B>;
  <A>(predicate: Predicate<A>): (fa: Iterable<A>) => Iterable<A>;
} =
  <A>(predicate: Predicate<A>) =>
  (fa: Iterable<A>): Iterable<A> => ({
    *[Symbol.iterator]() {
      let isDropping = true;
      for (const a of fa) {
        if (isDropping && predicate(a)) {
          continue;
        }
        isDropping = false;
        yield a;
      }
    },
  });

/**
 * Pairs the elements of both iterables by position, through `f`, as
 * `ReadonlyArray.zipWith` does, until either ends. `fb` is read only after
 * `fa` gives an element, and both are closed at the end.
 *
 * @category combinators
 * @since 1.0.0
 */
export const zipWith =
  <A, B, C>(fb: Iterable<B>, f: (a: A, b: B) => C) =>
  (fa: Iterable<A>): Iterable<C> => ({
    *[Symbol.iterator]() {
      const iteratorA = fa[Symbol.iterator]();
      const iteratorB = fb[Symbol.iterator]();
      try {
        for (;;) {
          const a = iteratorA.next();
          if (a.done === true) {
            return;
          }
          const b = iteratorB.next();
          if (b.done === true) {
            return;
          }
          yield f(a.value, b.value);
        }
      } finally {
        iteratorA.return?.();
        iteratorB.return?.();
      }
    },
  });

/**
 * Pairs the elements of both iterables by position, until either ends. See
 * [`zipWith`](#zipwith).
 *
 * @category combinators
 * @since 1.0.0
 */
export const zip =
  <B>(fb: Iterable<B>) =>
  <A>(fa: Iterable<A>): Iterable<readonly [A, B]> =>
    zipWith(fb, (a: A, b: B): readonly [A, B] => [a, b])(fa);

/**
 * The running results of a reduce: `b`, then `f(b, a)` after each element,
 * as `ReadonlyArray.scanLeft` gives.
 *
 * @category combinators
 * @since 1.0.0
 */
export const scanLeft =
  <A, B>(b: B, f: (b: B, a: A) => B) =>
  (fa: Iterable<A>): Iterable<B> => ({
    *[Symbol.iterator]() {
      let out = b;
      yield out;
      for (const a of fa) {
        out = f(out, a);
        yield out;
      }
    },
  });

/**
 * Groups the elements into arrays of `n`, as `ReadonlyArray.chunksOf` does;
 * the last can be shorter. `n` is rounded toward zero, and below 1 (`NaN`
 * included) counts as 1.
 *
 * @category combinators
 * @since 1.0.0
 */
export const chunksOf =
  (n: number) =>
  <A>(fa: Iterable<A>): Iterable<ReadonlyNonEmptyArray<A>> => ({
    *[Symbol.iterator]() {
      const size = chunkSize(n);
      let chunk: Array<A> = [];
      for (const a of fa) {
        chunk.push(a);
        if (chunk.length >= size) {
          yield chunk as unknown as ReadonlyNonEmptyArray<A>;
          chunk = [];
        }
      }
      if (chunk.length > 0) {
        yield chunk as unknown as ReadonlyNonEmptyArray<A>;
      }
    },
  });

/**
 * The elements of `first`, then those of `second`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const concatW =
  <B>(second: Iterable<B>) =>
  <A>(first: Iterable<A>): Iterable<A | B> =>
    altW(() => second)(first);

/**
 * The elements of `first`, then those of `second`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const concat: <A>(
  second: Iterable<A>,
) => (first: Iterable<A>) => Iterable<A> = concatW;

/**
 * The elements of `init`, then `end`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const appendW =
  <B>(end: B) =>
  <A>(init: Iterable<A>): Iterable<A | B> =>
    concatW([end])(init);

/**
 * The elements of `init`, then `end`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const append: <A>(end: A) => (init: Iterable<A>) => Iterable<A> =
  appendW;

/**
 * `head`, then the elements of `tail`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const prependW =
  <B>(head: B) =>
  <A>(tail: Iterable<A>): Iterable<A | B> =>
    concatW(tail)([head]);

/**
 * `head`, then the elements of `tail`.
 *
 * @category combinators
 * @since 1.0.0
 */
export const prepend: <A>(head: A) => (tail: Iterable<A>) => Iterable<A> =
  prependW;

/**
 * `a`, `n` times: `n` is rounded down, below 1 (`NaN` included) gives
 * nothing, and `Infinity` repeats forever.
 *
 * @category constructors
 * @since 1.0.0
 */
export const replicate = <A>(n: number, a: A): Iterable<A> => ({
  *[Symbol.iterator]() {
    const count = Math.floor(n);
    for (let i = 0; i < count; i++) {
      yield a;
    }
  },
});

/**
 * @category mapping
 * @since 1.0.0
 */
export function transform<A, B>(
  transform: (a: A) => Option<B>,
  flush?: () => B,
) {
  return (fa: Iterable<A>): Iterable<B> => ({
    *[Symbol.iterator]() {
      for (const a of fa) {
        const b = transform(a);
        if (O.isSome(b)) {
          yield b.value;
        }
      }

      if (flush) {
        yield flush();
      }
    },
  });
}

/**
 * Composes computations in sequence, using the return value of one computation to determine the next computation and
 * keeping only the result of the first.
 *
 * @category combinators
 * @since 1.0.0
 */
export const tap: {
  <A, _>(self: Iterable<A>, f: (a: A) => Iterable<_>): Iterable<A>;
  <A, _>(f: (a: A) => Iterable<_>): (self: Iterable<A>) => Iterable<A>;
} = /*#__PURE__*/ dual(2, tap_(Chain));

/**
 * @category combinators
 * @since 1.0.0
 */
export const tapIO: {
  <A, _>(f: (a: A) => IO<_>): (self: Iterable<A>) => Iterable<A>;
  <A, _>(self: Iterable<A>, f: (a: A) => IO<_>): Iterable<A>;
} = /*#__PURE__*/ dual(2, tapIO_(FromIO, Chain));

// -------------------------------------------------------------------------------------
// do notation
// -------------------------------------------------------------------------------------
/**
 * @category do notation
 * @since 1.0.0
 */
export const Do: Iterable<{}> = /*#__PURE__*/ of({});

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
 * @category folding
 * @since 1.0.0
 */
export const reduceWithIndex: <A, B>(
  b: B,
  f: (i: number, b: B, a: A) => B,
) => (fa: Iterable<A>) => B = (b, f) => (fa) => {
  let i = 0;
  let out = b;
  for (const a of fa) {
    out = f(i++, out, a);
  }
  return out;
};

/**
 * @category folding
 * @since 1.0.0
 */
export const reduce: <A, B>(
  b: B,
  f: (b: B, a: A) => B,
) => (fa: Iterable<A>) => B = (b, f) =>
  reduceWithIndex(b, (_, b, a) => f(b, a));

/**
 * @category folding
 * @since 1.0.0
 */
export const foldMapWithIndex =
  <M>(M: Monoid<M>) =>
  <A>(f: (i: number, a: A) => M) =>
  (fa: Iterable<A>): M =>
    pipe(
      fa,
      reduceWithIndex(M.empty, (i, b, a) => M.concat(b, f(i, a))),
    );

/**
 * @category folding
 * @since 1.0.0
 */
export const foldMap: <M>(
  M: Monoid<M>,
) => <A>(f: (a: A) => M) => (fa: Iterable<A>) => M = (M) => {
  const foldMapWithIndexM = foldMapWithIndex(M);
  return (f) => foldMapWithIndexM((_, a) => f(a));
};

/**
 * @category conversions
 * @since 1.0.0
 */
export const toArray = <A>(fa: Iterable<A>): Array<A> => Array.from(fa);

/**
 * Reduces from the last element to the first. The iterable is read into an
 * array first, so it must be finite.
 *
 * @category folding
 * @since 1.0.0
 */
export const reduceRightWithIndex =
  <A, B>(b: B, f: (i: number, a: A, b: B) => B) =>
  (fa: Iterable<A>): B => {
    const as = Array.from(fa);
    let out = b;
    for (let i = as.length - 1; i >= 0; i--) {
      out = f(i, as[i], out);
    }
    return out;
  };

/**
 * Reduces from the last element to the first. The iterable is read into an
 * array first, so it must be finite.
 *
 * @category folding
 * @since 1.0.0
 */
export const reduceRight = <A, B>(b: B, f: (a: A, b: B) => B) =>
  reduceRightWithIndex<A, B>(b, (_, a, b) => f(a, b));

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
  filter: <A>(fa: Iterable<A>, predicate: Predicate<A>) =>
    filter(predicate)(fa),
  filterMap: (fa, f) => filterMap(f)(fa),
  partition: <A>(fa: Iterable<A>, predicate: Predicate<A>) =>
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
    fa: Iterable<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => filterWithIndex(predicateWithIndex)(fa),
  filterMapWithIndex: (fa, f) => filterMapWithIndex(f)(fa),
  partitionWithIndex: <A>(
    fa: Iterable<A>,
    predicateWithIndex: PredicateWithIndex<number, A>,
  ) => partitionWithIndex(predicateWithIndex)(fa),
  partitionMapWithIndex: (fa, f) => partitionMapWithIndex(f)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const Foldable: Foldable1<URI> = {
  URI,
  reduce: (fa, b, f) => reduce(b, f)(fa),
  foldMap: (M) => {
    const foldMapM = foldMap(M);
    return (fa, f) => foldMapM(f)(fa);
  },
  reduceRight: (fa, b, f) => reduceRight(b, f)(fa),
};

/**
 * @category instances
 * @since 1.0.0
 */
export const FoldableWithIndex: FoldableWithIndex1<URI, number> = {
  ...Foldable,
  reduceWithIndex: (fa, b, f) => reduceWithIndex(b, f)(fa),
  foldMapWithIndex: (M) => {
    const foldMapWithIndexM = foldMapWithIndex(M);
    return (fa, f) => foldMapWithIndexM(f)(fa);
  },
  reduceRightWithIndex: (fa, b, f) => reduceRightWithIndex(b, f)(fa),
};

/**
 * The first `Some` that `f` gives, reading no further; `None` if there is
 * none.
 *
 * @category folding
 * @since 1.0.0
 */
export const findFirstMap =
  <A, B>(f: (a: A) => Option<B>) =>
  (fa: Iterable<A>): Option<B> => {
    for (const a of fa) {
      const b = f(a);
      if (O.isSome(b)) {
        return b;
      }
    }
    return O.none;
  };

/**
 * The first element that passes the predicate, reading no further; `None` if
 * there is none.
 *
 * @category folding
 * @since 1.0.0
 */
export const findFirst: {
  <A, B extends A>(
    refinement: Refinement<A, B>,
  ): (fa: Iterable<A>) => Option<B>;
  <A>(predicate: Predicate<A>): <B extends A>(fb: Iterable<B>) => Option<B>;
  <A>(predicate: Predicate<A>): (fa: Iterable<A>) => Option<A>;
} = <A>(predicate: Predicate<A>) =>
  findFirstMap((a: A) => (predicate(a) ? O.some(a) : O.none));

/**
 * Whether an element passes the predicate, reading no further than the
 * first that does.
 *
 * @category folding
 * @since 1.0.0
 */
export const some =
  <A>(predicate: Predicate<A>) =>
  (fa: Iterable<A>): boolean => {
    for (const a of fa) {
      if (predicate(a)) {
        return true;
      }
    }
    return false;
  };

/**
 * Whether every element passes the predicate, reading no further than the
 * first that doesn't.
 *
 * @category folding
 * @since 1.0.0
 */
export function every<A, B extends A>(
  refinement: Refinement<A, B>,
): Refinement<Iterable<A>, Iterable<B>>;
export function every<A>(predicate: Predicate<A>): Predicate<Iterable<A>>;
export function every<A>(predicate: Predicate<A>): Predicate<Iterable<A>> {
  return (fa) => !some((a: A) => !predicate(a))(fa);
}

/**
 * The first element, reading no further; `None` if there is none.
 *
 * @category folding
 * @since 1.0.0
 */
export const head = <A>(fa: Iterable<A>): Option<A> => {
  for (const a of fa) {
    return O.some(a);
  }
  return O.none;
};
