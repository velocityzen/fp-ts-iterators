import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import { identity, pipe } from "fp-ts/function";
import * as N from "fp-ts/number";
import * as S from "fp-ts/string";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIO from "../lib/AsyncIterableOption";
import * as I from "../lib/Iterable";
import * as IE from "../lib/IterableEither";
import * as IO from "../lib/IterableOption";

const list = <A>(fa: Iterable<A>) => Array.from(fa);

// 1, None, 3, None, 5
const mixed = (): IO.IterableOption<number> => [
  O.some(1),
  O.none,
  O.some(3),
  O.none,
  O.some(5),
];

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

describe("IterableOption constructors and conversions", () => {
  test("some, of, none, zero, someIterable and someIO", () => {
    let runs = 0;
    const io = IO.someIO(() => ++runs);

    expect(list(IO.some(1))).toStrictEqual([O.some(1)]);
    expect(list(IO.of(1))).toStrictEqual([O.some(1)]);
    expect(list(IO.none())).toStrictEqual([O.none]);
    expect(list(IO.zero<number>())).toStrictEqual([O.none]);
    expect(list(IO.someIterable([1, 2]))).toStrictEqual([O.some(1), O.some(2)]);
    expect(list(io)).toStrictEqual([O.some(1)]);
    expect(list(io)).toStrictEqual([O.some(2)]);
  });

  test("the conversions", () => {
    expect(list(IO.fromOption(O.none))).toStrictEqual([O.none]);
    expect(list(IO.fromEither(E.left("e")))).toStrictEqual([O.none]);
    expect(list(IO.fromEither(E.right(1)))).toStrictEqual([O.some(1)]);
    expect(list(IO.fromNullable(null))).toStrictEqual([O.none]);
    expect(list(IO.fromIO(() => 1))).toStrictEqual([O.some(1)]);
    expect(list(IO.fromIterable([1]))).toStrictEqual([O.some(1)]);
    expect(
      list(IO.fromIterableEither([E.right(1), E.left("e")])),
    ).toStrictEqual([O.some(1), O.none]);
    expect(
      list(IE.fromIterableOption(() => "none")(mixed())).slice(0, 2),
    ).toStrictEqual([E.right(1), E.left("none")]);
  });

  test("the lifting functions", () => {
    expect(list(IO.fromOptionK((n: number) => O.some(n))(1))).toStrictEqual([
      O.some(1),
    ]);
    expect(
      list(IO.fromEitherK((n: number) => (n > 0 ? E.right(n) : E.left(n)))(0)),
    ).toStrictEqual([O.none]);
    expect(
      list(IO.fromNullableK((n: number) => (n > 0 ? n : undefined))(1)),
    ).toStrictEqual([O.some(1)]);
    expect(list(IO.fromIOK((n: number) => () => n * 2)(2))).toStrictEqual([
      O.some(4),
    ]);
    expect(list(IO.fromPredicate((n: number) => n > 0)(0))).toStrictEqual([
      O.none,
    ]);
  });

  test("match, matchW, matchE and getOrElse", () => {
    expect(
      list(
        pipe(
          mixed(),
          IO.match(() => 0, identity),
        ),
      ),
    ).toStrictEqual([1, 0, 3, 0, 5]);
    expect(
      list(
        pipe(
          mixed(),
          IO.matchW(() => null, String),
        ),
      ),
    ).toStrictEqual(["1", null, "3", null, "5"]);
    expect(
      list(
        pipe(
          mixed(),
          IO.matchE(
            () => () => -1,
            (n) => () => n,
          ),
        ),
      ),
    ).toStrictEqual([1, -1, 3, -1, 5]);
    expect(
      list(
        pipe(
          mixed(),
          IO.getOrElseW(() => "none"),
        ),
      ),
    ).toStrictEqual([1, "none", 3, "none", 5]);
  });

  test("AsyncIterableOption.fromIterableOption reads it element for element", async () => {
    expect(
      await pipe(mixed(), AIO.fromIterableOption, AI.toArraySeq())(),
    ).toStrictEqual(mixed());
  });
});

describe("IterableOption tryCatch", () => {
  function* throwsAfter(n: number) {
    for (let i = 0; i < n; i++) {
      yield i;
    }
    throw new Error("boom");
  }

  test("a throw becomes a last None, and the iterable ends", () => {
    expect(list(IO.tryCatch(throwsAfter(2)))).toStrictEqual([
      O.some(0),
      O.some(1),
      O.none,
    ]);
  });

  test("a reader that stops early closes the source", () => {
    const { source, state } = counted([1, 2, 3]);
    for (const _ of IO.tryCatch(source)) {
      break;
    }

    expect(state).toStrictEqual({ reads: 1, closed: true });
  });
});

describe("IterableOption mapping and sequencing", () => {
  test("map, mapWithIndex, as, asUnit and flap", () => {
    expect(
      list(
        pipe(
          mixed(),
          IO.map((n) => n * 2),
        ),
      ),
    ).toStrictEqual([O.some(2), O.none, O.some(6), O.none, O.some(10)]);
    expect(
      list(
        pipe(
          mixed(),
          IO.mapWithIndex((i, n) => `${i}:${n}`),
        ),
      ),
    ).toStrictEqual([
      O.some("0:1"),
      O.none,
      O.some("2:3"),
      O.none,
      O.some("4:5"),
    ]);
    expect(list(pipe(IO.of(1), IO.as("x")))).toStrictEqual([O.some("x")]);
    expect(list(IO.asUnit(IO.of(1)))).toStrictEqual([O.some(undefined)]);
    expect(
      list(
        pipe(
          IO.of((n: number) => n + 1),
          IO.flap(1),
        ),
      ),
    ).toStrictEqual([O.some(2)]);
  });

  test("flatMap, flatMapWithIndex, flatten and flatMapIterable", () => {
    expect(
      list(
        pipe(
          mixed(),
          IO.flatMap((n) => IO.someIterable([n, n])),
        ),
      ),
    ).toStrictEqual([
      O.some(1),
      O.some(1),
      O.none,
      O.some(3),
      O.some(3),
      O.none,
      O.some(5),
      O.some(5),
    ]);
    expect(
      list(
        pipe(
          mixed(),
          IO.flatMapWithIndex((i, n) => (i === 0 ? IO.none() : IO.of(n))),
        ),
      ),
    ).toStrictEqual([O.none, O.none, O.some(3), O.none, O.some(5)]);
    expect(list(IO.flatten(IO.of(IO.someIterable([1, 2]))))).toStrictEqual([
      O.some(1),
      O.some(2),
    ]);
    expect(
      list(
        pipe(
          mixed(),
          IO.flatMapIterable((n) => (n === 3 ? [] : [n])),
        ),
      ),
    ).toStrictEqual([O.some(1), O.none, O.none, O.some(5)]);
  });

  test("flatMapEither, flatMapOption, flatMapNullable and flatMapIO", () => {
    const source = () => IO.someIterable([1, 2]);

    expect(
      list(
        pipe(
          source(),
          IO.flatMapEither((n) => (n > 1 ? E.left("big") : E.right(n))),
        ),
      ),
    ).toStrictEqual([O.some(1), O.none]);
    expect(
      list(
        pipe(
          source(),
          IO.flatMapOption((n) => (n > 1 ? O.none : O.some(n))),
        ),
      ),
    ).toStrictEqual([O.some(1), O.none]);
    expect(
      list(
        pipe(
          source(),
          IO.flatMapNullable((n) => (n > 1 ? null : n)),
        ),
      ),
    ).toStrictEqual([O.some(1), O.none]);
    expect(
      list(
        pipe(
          source(),
          IO.flatMapIO((n) => () => n * 10),
        ),
      ),
    ).toStrictEqual([O.some(10), O.some(20)]);
  });

  test("ap, apFirst, apSecond and Do notation", () => {
    expect(
      list(
        pipe(
          IO.someIterable([(n: number) => n + 1, (n: number) => n * 10]),
          IO.ap(IO.someIterable([1, 2])),
        ),
      ),
    ).toStrictEqual([O.some(2), O.some(3), O.some(10), O.some(20)]);
    expect(list(pipe(IO.of(1), IO.apFirst(IO.of("a"))))).toStrictEqual([
      O.some(1),
    ]);
    expect(list(pipe(IO.of(1), IO.apSecond(IO.of("a"))))).toStrictEqual([
      O.some("a"),
    ]);
    expect(
      list(
        pipe(
          IO.Do,
          IO.bind("a", () => IO.someIterable([1, 2])),
          IO.bind("b", ({ a }) => (a > 1 ? IO.none() : IO.of(a * 10))),
          IO.let("c", ({ a, b }) => a + b),
          IO.apS("d", IO.of("d")),
        ),
      ),
    ).toStrictEqual([O.some({ a: 1, b: 10, c: 11, d: "d" }), O.none]);
    expect(list(pipe(IO.of(1), IO.bindTo("n")))).toStrictEqual([
      O.some({ n: 1 }),
    ]);
    expect(list(IO.guard(false))).toStrictEqual([O.none]);
  });

  test("tap, tapEither and tapIO", () => {
    const seen: Array<number> = [];

    expect(
      list(
        pipe(
          IO.someIterable([1, 2, 3]),
          IO.tap((n) => (n === 2 ? IO.none() : IO.of("ignored"))),
          IO.tapIO((n) => () => {
            seen.push(n);
          }),
          IO.tapEither((n) => (n === 3 ? E.left("three") : E.right(n))),
        ),
      ),
    ).toStrictEqual([O.some(1), O.none, O.none]);
    expect(seen).toStrictEqual([1, 3]);
  });

  test("alt replaces each None with the elements of second", () => {
    let calls = 0;

    expect(
      list(
        pipe(
          mixed(),
          IO.alt(() => {
            calls++;
            return IO.someIterable([0, 0]);
          }),
        ),
      ),
    ).toStrictEqual([
      O.some(1),
      O.some(0),
      O.some(0),
      O.some(3),
      O.some(0),
      O.some(0),
      O.some(5),
    ]);
    expect(calls).toBe(2);
    expect(list(IO.Alt.alt(IO.none(), () => IO.of(1)))).toStrictEqual([
      O.some(1),
    ]);
  });
});

describe("IterableOption filtering", () => {
  test("filter, filterWithIndex, filterMap and compact keep every None", () => {
    expect(
      list(
        pipe(
          mixed(),
          IO.filter((n) => n > 1),
        ),
      ),
    ).toStrictEqual([O.none, O.some(3), O.none, O.some(5)]);
    expect(
      list(
        pipe(
          mixed(),
          IO.filterWithIndex((i) => i === 4),
        ),
      ),
    ).toStrictEqual([O.none, O.none, O.some(5)]);
    expect(
      list(
        pipe(
          mixed(),
          IO.filterMapWithIndex((i, n) => (i < 2 ? O.some(n * 10) : O.none)),
        ),
      ),
    ).toStrictEqual([O.some(10), O.none, O.none]);
    expect(
      list(
        pipe(
          mixed(),
          IO.filterMap((n) => (n === 3 ? O.none : O.some(n))),
        ),
      ),
    ).toStrictEqual([O.some(1), O.none, O.none, O.some(5)]);
    expect(
      list(IO.compact(IO.someIterable([O.some(1), O.none]))),
    ).toStrictEqual([O.some(1)]);
  });

  test("partition sends each None to both halves, with one read", () => {
    const { source, state } = counted(mixed() as Array<O.Option<number>>);
    const { left, right } = pipe(
      source,
      IO.partition((n) => n > 1),
    );

    expect(list(right)).toStrictEqual([O.none, O.some(3), O.none, O.some(5)]);
    expect(list(left)).toStrictEqual([O.some(1), O.none, O.none]);
    expect(state.reads).toBe(5);
  });

  test("partitionMap, partitionWithIndex, separate and the instances", () => {
    const halves = pipe(
      mixed(),
      IO.partitionMap((n) => (n > 2 ? E.right(String(n)) : E.left(n))),
    );

    expect(list(halves.left)).toStrictEqual([O.some(1), O.none, O.none]);
    expect(list(halves.right)).toStrictEqual([
      O.none,
      O.some("3"),
      O.none,
      O.some("5"),
    ]);
    expect(
      list(
        pipe(
          mixed(),
          IO.partitionWithIndex((i) => i > 1),
        ).left,
      ),
    ).toStrictEqual([O.some(1), O.none, O.none]);

    const separated = IO.separate(
      IO.someIterable<E.Either<number, string>>([E.left(1), E.right("a")]),
    );
    expect(list(separated.left)).toStrictEqual([O.some(1)]);
    expect(list(separated.right)).toStrictEqual([O.some("a")]);
    expect(list(IO.Filterable.filter(mixed(), (n) => n > 2))).toStrictEqual(
      list(
        pipe(
          mixed(),
          IO.filter((n) => n > 2),
        ),
      ),
    );
    expect(
      list(IO.FilterableWithIndex.filterWithIndex(mixed(), (i) => i > 3)),
    ).toStrictEqual([O.none, O.none, O.some(5)]);
  });
});

describe("IterableOption folds", () => {
  test("the folds take the values before the first None, and read no further", () => {
    const { source, state } = counted(mixed() as Array<O.Option<number>>);

    expect(IO.toArray(source)).toStrictEqual([1]);
    expect(state).toStrictEqual({ reads: 2, closed: true });
    expect(IO.toArray(IO.someIterable([1, 2]))).toStrictEqual([1, 2]);
  });

  test("reduce, reduceWithIndex, foldMap and foldMapWithIndex", () => {
    const values = () => IO.someIterable([1, 2, 3]);

    expect(
      pipe(
        values(),
        IO.reduce(0, (b, n) => b + n),
      ),
    ).toBe(6);
    expect(
      pipe(
        values(),
        IO.reduceWithIndex("", (i, b, n) => `${b}${i}${n}`),
      ),
    ).toBe("011223");
    expect(pipe(values(), IO.foldMap(N.MonoidSum)(identity))).toBe(6);
    expect(
      pipe(
        values(),
        IO.foldMapWithIndex(S.Monoid)((i, n) => `${i}${n}`),
      ),
    ).toBe("011223");
    expect(pipe(mixed(), IO.foldMap(N.MonoidSum)(identity))).toBe(1);
  });

  test("the instances and the stream utilities", () => {
    expect(list(IO.MonadThrow.throwError(undefined))).toStrictEqual([O.none]);
    expect(list(IO.MonadIO.fromIO(() => 1))).toStrictEqual([O.some(1)]);
    expect(list(IO.Monad.chain(IO.of(1), (n) => IO.of(n + 1)))).toStrictEqual([
      O.some(2),
    ]);
    expect(list(IO.Zero.zero())).toStrictEqual([O.none]);
    expect(pipe(mixed(), I.dropLeft(2), IO.toArray)).toStrictEqual([3]);
  });
});

describe("IterableOption.flattenIterable", () => {
  test("flattens the Some iterables and keeps every None", () => {
    expect(
      list(IO.flattenIterable([O.some([1, 2]), O.none, O.some([])])),
    ).toStrictEqual([O.some(1), O.some(2), O.none]);
  });
});
