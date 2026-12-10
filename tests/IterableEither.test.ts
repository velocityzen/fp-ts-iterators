import * as E from "fp-ts/Either";
import * as IOE from "fp-ts/IOEither";
import * as O from "fp-ts/Option";
import { identity, pipe } from "fp-ts/function";
import * as N from "fp-ts/number";
import * as S from "fp-ts/string";
import { describe, expect, test } from "vitest";
import * as I from "../lib/Iterable";
import * as IE from "../lib/IterableEither";

const list = <A>(fa: Iterable<A>) => Array.from(fa);

// 1, Left "two", 3, Left "four", 5
const mixed = (): IE.IterableEither<string, number> => [
  E.right(1),
  E.left("two"),
  E.right(3),
  E.left("four"),
  E.right(5),
];

// counts how many elements a reader took
const counted = <A>(items: ReadonlyArray<A>) => {
  const state = { reads: 0, closed: false };
  const source: Iterable<A> = {
    *[Symbol.iterator]() {
      try {
        for (const item of items) {
          state.reads++;
          yield item;
        }
      } finally {
        state.closed = true;
      }
    },
  };
  return { source, state };
};

describe("IterableEither constructors and conversions", () => {
  test("left, right and of", () => {
    expect(list(IE.left("e"))).toStrictEqual([E.left("e")]);
    expect(list(IE.right(1))).toStrictEqual([E.right(1)]);
    expect(list(IE.of(1))).toStrictEqual([E.right(1)]);
  });

  test("rightIterable, leftIterable and fromIterable", () => {
    expect(list(IE.rightIterable([1, 2]))).toStrictEqual([
      E.right(1),
      E.right(2),
    ]);
    expect(list(IE.leftIterable(["a"]))).toStrictEqual([E.left("a")]);
    expect(list(IE.fromIterable([1]))).toStrictEqual([E.right(1)]);
  });

  test("rightIO and leftIO run the IO on every read", () => {
    let runs = 0;
    const ie = IE.rightIO(() => ++runs);

    expect(list(ie)).toStrictEqual([E.right(1)]);
    expect(list(ie)).toStrictEqual([E.right(2)]);
    expect(list(IE.leftIO(() => "e"))).toStrictEqual([E.left("e")]);
    expect(list(IE.fromIO(() => 7))).toStrictEqual([E.right(7)]);
  });

  test("fromEither, fromIOEither and fromOption", () => {
    expect(list(IE.fromEither(E.left("e")))).toStrictEqual([E.left("e")]);
    expect(list(IE.fromIOEither(IOE.right(1)))).toStrictEqual([E.right(1)]);
    expect(list(IE.fromOption(() => "none")(O.none))).toStrictEqual([
      E.left("none"),
    ]);
    expect(list(IE.fromOption(() => "none")(O.some(1)))).toStrictEqual([
      E.right(1),
    ]);
  });

  test("the lifting functions", () => {
    const half = (n: number) => (n % 2 === 0 ? E.right(n / 2) : E.left("odd"));

    expect(list(IE.fromEitherK(half)(4))).toStrictEqual([E.right(2)]);
    expect(
      list(IE.fromIOEitherK((n: number) => IOE.right(n))(1)),
    ).toStrictEqual([E.right(1)]);
    expect(list(IE.fromIOK((n: number) => () => n + 1)(1))).toStrictEqual([
      E.right(2),
    ]);
    expect(
      list(IE.fromOptionK(() => "none")((n: number) => O.some(n))(1)),
    ).toStrictEqual([E.right(1)]);
    expect(
      list(IE.fromPredicate((n: number) => n > 0, String)(-1)),
    ).toStrictEqual([E.left("-1")]);
    expect(list(IE.fromNullable("null")(null))).toStrictEqual([E.left("null")]);
    expect(
      list(IE.liftNullable((n: number) => (n > 0 ? n : null), String)(0)),
    ).toStrictEqual([E.left("0")]);
    expect(
      list(IE.liftOption((n: number) => O.some(n), String)(3)),
    ).toStrictEqual([E.right(3)]);
  });

  test("match, matchW, matchE, getOrElse, toUnion and swap", () => {
    expect(
      list(
        pipe(
          mixed(),
          IE.match((e) => e.length, identity),
        ),
      ),
    ).toStrictEqual([1, 3, 3, 4, 5]);
    expect(
      list(
        pipe(
          mixed(),
          IE.matchW(() => null, String),
        ),
      ),
    ).toStrictEqual(["1", null, "3", null, "5"]);
    expect(
      list(
        pipe(
          mixed(),
          IE.matchE(
            () => () => 0,
            (n) => () => n,
          ),
        ),
      ),
    ).toStrictEqual([1, 0, 3, 0, 5]);
    expect(
      list(
        pipe(
          mixed(),
          IE.getOrElse(() => 0),
        ),
      ),
    ).toStrictEqual([1, 0, 3, 0, 5]);
    expect(list(IE.toUnion(mixed()))).toStrictEqual([1, "two", 3, "four", 5]);
    expect(list(IE.swap(mixed()))).toStrictEqual([
      E.left(1),
      E.right("two"),
      E.left(3),
      E.right("four"),
      E.left(5),
    ]);
  });
});

describe("IterableEither tryCatch", () => {
  function* throwsAfter(n: number) {
    for (let i = 0; i < n; i++) {
      yield i;
    }
    throw new Error("boom");
  }

  test("each element becomes a Right", () => {
    expect(list(IE.tryCatchToError<number>()([1, 2]))).toStrictEqual([
      E.right(1),
      E.right(2),
    ]);
  });

  test("a throw becomes a last Left, and the iterable ends", () => {
    expect(list(IE.tryCatch(String)(throwsAfter(2)))).toStrictEqual([
      E.right(0),
      E.right(1),
      E.left("Error: boom"),
    ]);
  });

  test("a reader that stops early closes the source", () => {
    const { source, state } = counted([1, 2, 3]);

    expect(pipe(source, IE.tryCatchToError(), IE.toArray)).toStrictEqual(
      E.right([1, 2, 3]),
    );
    expect(state.closed).toBe(true);

    const again = counted([1, 2, 3]);
    for (const _ of IE.tryCatchToError()(again.source)) {
      break;
    }
    expect(again.state).toStrictEqual({ reads: 1, closed: true });
  });

  test("reads the source again on every read", () => {
    const ie = IE.tryCatchToError<number>()([1]);

    expect(list(ie)).toStrictEqual(list(ie));
  });
});

describe("IterableEither mapping and sequencing", () => {
  test("map, mapWithIndex, mapBoth and mapError", () => {
    expect(
      list(
        pipe(
          mixed(),
          IE.map((n) => n * 2),
        ),
      ),
    ).toStrictEqual([
      E.right(2),
      E.left("two"),
      E.right(6),
      E.left("four"),
      E.right(10),
    ]);
    // the index counts the Lefts
    expect(
      list(
        pipe(
          mixed(),
          IE.mapWithIndex((i, n) => `${i}:${n}`),
        ),
      ),
    ).toStrictEqual([
      E.right("0:1"),
      E.left("two"),
      E.right("2:3"),
      E.left("four"),
      E.right("4:5"),
    ]);
    expect(
      list(IE.mapBoth(mixed(), (e) => e.length, String)).slice(0, 2),
    ).toStrictEqual([E.right("1"), E.left(3)]);
    expect(
      list(IE.mapError(mixed(), (e) => e.length)).slice(0, 2),
    ).toStrictEqual([E.right(1), E.left(3)]);
    expect(
      list(IE.FunctorWithIndex.mapWithIndex(IE.of(1), (i, n) => i + n)),
    ).toStrictEqual([E.right(1)]);
    expect(list(IE.Bifunctor.mapLeft(IE.left("e"), S.size))).toStrictEqual([
      E.left(1),
    ]);
  });

  test("flatMap, flatMapWithIndex and flatten", () => {
    const twice = (n: number) => IE.rightIterable([n, n]);

    expect(list(pipe(mixed(), IE.flatMap(twice)))).toStrictEqual([
      E.right(1),
      E.right(1),
      E.left("two"),
      E.right(3),
      E.right(3),
      E.left("four"),
      E.right(5),
      E.right(5),
    ]);
    expect(
      list(
        pipe(
          mixed(),
          IE.flatMapWithIndex((i, n) =>
            i === 0 ? IE.left("first") : IE.of(n),
          ),
        ),
      ),
    ).toStrictEqual([
      E.left("first"),
      E.left("two"),
      E.right(3),
      E.left("four"),
      E.right(5),
    ]);
    expect(list(IE.flatten(IE.of(IE.rightIterable([1, 2]))))).toStrictEqual([
      E.right(1),
      E.right(2),
    ]);
    expect(
      list(
        IE.flattenW(
          IE.of<string, IE.IterableEither<number, number>>(IE.left(0)),
        ),
      ),
    ).toStrictEqual([E.left(0)]);
  });

  test("flatMapIterable and flattenIterable", () => {
    expect(
      list(
        pipe(
          mixed(),
          IE.flatMapIterable((n) => (n === 3 ? [] : [n, n])),
        ),
      ),
    ).toStrictEqual([
      E.right(1),
      E.right(1),
      E.left("two"),
      E.left("four"),
      E.right(5),
      E.right(5),
    ]);
    expect(list(IE.flattenIterable(IE.of([1, 2])))).toStrictEqual([
      E.right(1),
      E.right(2),
    ]);
  });

  test("flatMapEither, flatMapOption, flatMapNullable, flatMapIO and flatMapIOEither", () => {
    const source = () => IE.rightIterable([1, 2]);

    expect(
      list(
        pipe(
          source(),
          IE.flatMapEither((n) => (n > 1 ? E.left("big") : E.right(n))),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("big")]);
    expect(
      list(
        pipe(
          source(),
          IE.flatMapOption(
            (n) => (n > 1 ? O.none : O.some(n)),
            () => "none",
          ),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("none")]);
    expect(
      list(
        pipe(
          source(),
          IE.flatMapNullable(
            (n) => (n > 1 ? undefined : n),
            (n) => `nullable ${n}`,
          ),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("nullable 2")]);
    expect(
      list(
        pipe(
          source(),
          IE.flatMapIO((n) => () => n * 10),
        ),
      ),
    ).toStrictEqual([E.right(10), E.right(20)]);
    expect(
      list(
        pipe(
          source(),
          IE.flatMapIOEither((n) => (n > 1 ? IOE.left("big") : IOE.right(n))),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("big")]);
  });

  test("ap, apW, apFirst, apSecond, as, asUnit and flap", () => {
    const fs = IE.rightIterable([(n: number) => n + 1, (n: number) => n * 10]);

    expect(list(pipe(fs, IE.ap(IE.rightIterable([1, 2]))))).toStrictEqual([
      E.right(2),
      E.right(3),
      E.right(10),
      E.right(20),
    ]);
    expect(
      list(
        pipe(
          IE.of((n: number) => n),
          IE.apW(IE.left<number, number>(0)),
        ),
      ),
    ).toStrictEqual([E.left(0)]);
    expect(list(pipe(IE.of(1), IE.apFirst(IE.of("a"))))).toStrictEqual([
      E.right(1),
    ]);
    expect(list(pipe(IE.of(1), IE.apSecond(IE.of("a"))))).toStrictEqual([
      E.right("a"),
    ]);
    expect(list(pipe(mixed(), IE.as("x"))).slice(0, 2)).toStrictEqual([
      E.right("x"),
      E.left("two"),
    ]);
    expect(list(IE.asUnit(IE.of(1)))).toStrictEqual([E.right(undefined)]);
    expect(
      list(
        pipe(
          IE.of((n: number) => n + 1),
          IE.flap(1),
        ),
      ),
    ).toStrictEqual([E.right(2)]);
  });

  test("Do notation", () => {
    expect(
      list(
        pipe(
          IE.Do,
          IE.bind("a", () => IE.rightIterable([1, 2])),
          IE.bindW("b", ({ a }) => (a > 1 ? IE.left("big") : IE.of(a * 10))),
          IE.let("c", ({ a, b }) => a + b),
          IE.apS("d", IE.of("d")),
        ),
      ),
    ).toStrictEqual([E.right({ a: 1, b: 10, c: 11, d: "d" }), E.left("big")]);
    expect(list(pipe(IE.of(1), IE.bindTo("n")))).toStrictEqual([
      E.right({ n: 1 }),
    ]);
  });
});

describe("IterableEither error handling", () => {
  test("orElse replaces each Left with the elements of onLeft", () => {
    expect(
      list(
        pipe(
          mixed(),
          IE.orElse((e) => IE.rightIterable([e.length, e.length])),
        ),
      ),
    ).toStrictEqual([
      E.right(1),
      E.right(3),
      E.right(3),
      E.right(3),
      E.right(4),
      E.right(4),
      E.right(5),
    ]);
  });

  test("alt calls that once for every Left", () => {
    let calls = 0;
    const out = list(
      pipe(
        mixed(),
        IE.alt(() => {
          calls++;
          return IE.of(0);
        }),
      ),
    );

    expect(out).toStrictEqual([
      E.right(1),
      E.right(0),
      E.right(3),
      E.right(0),
      E.right(5),
    ]);
    expect(calls).toBe(2);
    expect(list(IE.Alt.alt(IE.left("e"), () => IE.of(1)))).toStrictEqual([
      E.right(1),
    ]);
  });

  test("orLeft, filterOrElse, tapError and tapErrorIO", () => {
    expect(
      list(
        pipe(
          mixed(),
          IE.orLeft((e) => () => e.toUpperCase()),
        ),
      )[1],
    ).toStrictEqual(E.left("TWO"));
    expect(
      list(
        pipe(
          IE.rightIterable([1, 2]),
          IE.filterOrElse(
            (n) => n < 2,
            (n) => `too big ${n}`,
          ),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("too big 2")]);

    const seen: Array<string> = [];
    expect(
      list(
        pipe(
          mixed(),
          IE.tapError((e) => (e === "two" ? IE.left("tapped") : IE.of(e))),
          IE.tapErrorIO((e) => () => {
            seen.push(e);
          }),
        ),
      ),
    ).toStrictEqual([
      E.right(1),
      E.left("tapped"),
      E.right(3),
      E.left("four"),
      E.right(5),
    ]);
    expect(seen).toStrictEqual(["tapped", "four"]);
  });

  test("tap, tapIO and tapEither", () => {
    const seen: Array<number> = [];

    expect(
      list(
        pipe(
          IE.rightIterable([1, 2, 3]),
          IE.tap((n) => (n === 2 ? IE.left("two") : IE.of("ignored"))),
          IE.tapIO((n) => () => {
            seen.push(n);
          }),
          IE.tapEither((n) => (n === 3 ? E.left("three") : E.right(n))),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("two"), E.left("three")]);
    expect(seen).toStrictEqual([1, 3]);
  });
});

describe("IterableEither filtering", () => {
  test("filter, filterWithIndex, filterMap and compact keep every Left", () => {
    expect(
      list(
        pipe(
          mixed(),
          IE.filter((n) => n > 1),
        ),
      ),
    ).toStrictEqual([E.left("two"), E.right(3), E.left("four"), E.right(5)]);
    expect(
      list(
        pipe(
          mixed(),
          IE.filterWithIndex((i) => i === 4),
        ),
      ),
    ).toStrictEqual([E.left("two"), E.left("four"), E.right(5)]);
    expect(
      list(
        pipe(
          mixed(),
          IE.filterMapWithIndex((i, n) => (i < 2 ? O.some(n * 10) : O.none)),
        ),
      ),
    ).toStrictEqual([E.right(10), E.left("two"), E.left("four")]);
    expect(
      list(
        pipe(
          mixed(),
          IE.filterMap((n) => (n === 3 ? O.none : O.some(n))),
        ),
      ),
    ).toStrictEqual([E.right(1), E.left("two"), E.left("four"), E.right(5)]);
    expect(
      list(IE.compact(IE.rightIterable([O.some(1), O.none]))),
    ).toStrictEqual([E.right(1)]);
  });

  test("a refinement narrows the type", () => {
    const ie: IE.IterableEither<string, number | string> = IE.rightIterable([
      1,
      "a",
    ]);
    const numbers: IE.IterableEither<string, number> = pipe(
      ie,
      IE.filter((x): x is number => typeof x === "number"),
    );

    expect(list(numbers)).toStrictEqual([E.right(1)]);
  });

  test("partition sends each Left to both halves, with one read", () => {
    const { source, state } = counted(
      mixed() as Array<E.Either<string, number>>,
    );
    const { left, right } = pipe(
      source,
      IE.partition((n) => n > 1),
    );

    expect(list(right)).toStrictEqual([
      E.left("two"),
      E.right(3),
      E.left("four"),
      E.right(5),
    ]);
    expect(list(left)).toStrictEqual([
      E.right(1),
      E.left("two"),
      E.left("four"),
    ]);
    expect(state.reads).toBe(5);
  });

  test("partitionMap, partitionWithIndex and separate", () => {
    const parity = pipe(
      mixed(),
      IE.partitionMap((n) => (n > 2 ? E.right(String(n)) : E.left(n))),
    );

    expect(list(parity.left)).toStrictEqual([
      E.right(1),
      E.left("two"),
      E.left("four"),
    ]);
    expect(list(parity.right)).toStrictEqual([
      E.left("two"),
      E.right("3"),
      E.left("four"),
      E.right("5"),
    ]);

    const byIndex = pipe(
      mixed(),
      IE.partitionWithIndex((i) => i > 1),
    );
    expect(list(byIndex.left)).toStrictEqual([
      E.right(1),
      E.left("two"),
      E.left("four"),
    ]);

    const separated = IE.separate(
      IE.rightIterable<string, E.Either<number, string>>([
        E.left(1),
        E.right("a"),
      ]),
    );
    expect(list(separated.left)).toStrictEqual([E.right(1)]);
    expect(list(separated.right)).toStrictEqual([E.right("a")]);
  });

  test("the Filterable instances agree with the functions", () => {
    const p = (n: number) => n > 2;

    expect(list(IE.Filterable.filter(mixed(), p))).toStrictEqual(
      list(pipe(mixed(), IE.filter(p))),
    );
    expect(
      list(
        IE.FilterableWithIndex.partitionWithIndex(mixed(), (i) => i > 1).right,
      ),
    ).toStrictEqual(
      list(
        pipe(
          mixed(),
          IE.partitionWithIndex((i) => i > 1),
        ).right,
      ),
    );
    expect(list(IE.Compactable.compact(IE.of(O.some(1))))).toStrictEqual([
      E.right(1),
    ]);
  });
});

describe("IterableEither folds", () => {
  test("toArray gives every Right, or the first Left", () => {
    expect(IE.toArray(IE.rightIterable([1, 2]))).toStrictEqual(E.right([1, 2]));
    expect(IE.toArray(mixed())).toStrictEqual(E.left("two"));
    expect(IE.toArray(IE.rightIterable([]))).toStrictEqual(E.right([]));
  });

  test("the folds do not read past the first Left, and close the source", () => {
    const { source, state } = counted(
      mixed() as Array<E.Either<string, number>>,
    );

    expect(pipe(source, IE.reduce(0, N.SemigroupSum.concat))).toStrictEqual(
      E.left("two"),
    );
    expect(state).toStrictEqual({ reads: 2, closed: true });
  });

  test("reduce, reduceWithIndex, foldMap and foldMapWithIndex", () => {
    const rights = () => IE.rightIterable([1, 2, 3]);

    expect(
      pipe(
        rights(),
        IE.reduce(0, (b, n) => b + n),
      ),
    ).toStrictEqual(E.right(6));
    expect(
      pipe(
        rights(),
        IE.reduceWithIndex("", (i, b, n) => `${b}${i}${n}`),
      ),
    ).toStrictEqual(E.right("011223"));
    expect(pipe(rights(), IE.foldMap(N.MonoidSum)(identity))).toStrictEqual(
      E.right(6),
    );
    expect(
      pipe(
        rights(),
        IE.foldMapWithIndex(S.Monoid)((i, n) => `${i}${n}`),
      ),
    ).toStrictEqual(E.right("011223"));
  });

  test("a pipeline reads its source again on every read", () => {
    const pipeline = pipe(
      IE.rightIterable([1, 2]),
      IE.map((n) => n + 1),
    );

    expect(IE.toArray(pipeline)).toStrictEqual(E.right([2, 3]));
    expect(IE.toArray(pipeline)).toStrictEqual(E.right([2, 3]));
  });

  test("the stream utilities of Iterable work on it", () => {
    expect(
      pipe(
        mixed(),
        I.takeLeft(2),
        IE.map((n) => n * 2),
        IE.toArray,
      ),
    ).toStrictEqual(E.left("two"));
    expect(pipe(mixed(), I.dropLeft(4), IE.toArray)).toStrictEqual(
      E.right([5]),
    );
  });

  test("throwError and the MonadThrow instance", () => {
    expect(list(IE.MonadThrow.throwError("e"))).toStrictEqual([E.left("e")]);
    expect(list(IE.MonadIO.fromIO(() => 1))).toStrictEqual([E.right(1)]);
    expect(list(IE.Monad.chain(IE.of(1), (n) => IE.of(n + 1)))).toStrictEqual([
      E.right(2),
    ]);
  });
});
