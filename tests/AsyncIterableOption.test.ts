import * as A from "fp-ts/Array";
import * as E from "fp-ts/Either";
import { identity, pipe } from "fp-ts/function";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import * as S from "fp-ts/string";
import * as T from "fp-ts/Task";
import * as TE from "fp-ts/TaskEither";
import * as TO from "fp-ts/TaskOption";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";
import { createTestAsyncIterable } from "./helpers";

describe("AsyncIterableOptions", () => {
  test("tryCatch with no error", () => {
    const test = pipe(
      createTestAsyncIterable(),
      AIO.tryCatch,
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      }),
    );

    return test();
  });

  test("tryCatch with error", async () => {
    const make = (i: number) => {
      if (i === 3) {
        throw new Error("It's 3!");
      }

      return i < 5 ? O.some(i) : O.none;
    };

    await pipe(
      AI.makeByWithIndex(make),
      AIO.tryCatch,
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([0, 1, 2]);
      }),
    )();

    await pipe(
      AI.makeByWithIndex(make),
      AIO.tryCatch,
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([
          O.some(0),
          O.some(1),
          O.some(2),
          O.none,
          O.some(4),
        ]);
      }),
    )();
  });

  test("map", () => {
    const test = pipe(
      AIO.fromIterable([1, 2]),
      AIO.map((i) => i * 2),
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([2, 4]);
      }),
    );

    return test();
  });

  test("ap", async () => {
    await pipe(
      AIO.some((i: number) => i * 2),
      AIO.ap(AIO.some(2)),
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([4]);
      }),
    )();

    await pipe(
      AIO.some((i: number) => i * 2),
      AIO.ap(AIO.none()),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();
  });

  test("apFirst", () => {
    const test = pipe(
      AIO.some("a"),
      AIO.apFirst(AIO.of("b")),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.some("a")]);
      }),
    );

    return test();
  });

  test("apSecond", () => {
    const test = pipe(
      AIO.some("a"),
      AIO.apSecond(AIO.of("b")),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.some("b")]);
      }),
    );

    return test();
  });

  test("flatMap", async () => {
    await pipe(
      AI.fromIterable([O.some(1), O.none]),
      AIO.flatMap((n) => AIO.some(n * 2)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(2), O.none]);
      }),
    )();

    await pipe(
      AI.fromIterable([O.some(1), O.none]),
      AIO.flatMap(() => AIO.none()),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none, O.none]);
      }),
    )();

    await pipe(
      AI.fromIterable([O.some(1), O.none, O.some(2)]),
      AIO.flatMap((n) => (n < 2 ? AIO.none() : AIO.some(n))),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none, O.none, O.some(2)]);
      }),
    )();
  });

  test("flatMapIterable / empty item / par", () => {
    const start = [O.some([1, 2]), O.none, O.some([]), O.some([4, 5])];

    const test = pipe(
      AI.fromIterable(start),
      AIO.flatMapIterable(identity),
      AI.toArrayPar(10),
      T.map((value) => {
        expect(value.length).toBe(5);

        expect(value.filter(O.isNone).length).toStrictEqual(1);

        const m = A.getDifferenceMagma(N.Eq);
        const d = m.concat(A.compact(value), [1, 2, 4, 5]);
        expect(d).toStrictEqual([]);
      }),
    );

    return test();
  });

  test("flatMapTask", () => {
    const test = pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.flatMapTask((i) => T.of(i * 2)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(2), O.none, O.some(6)]);
      }),
    );

    return test();
  });

  test("flatMapTaskOption", () => {
    const test = pipe(
      AIO.fromIterable([1, 2]),
      AIO.flatMapTaskOption((i) => TO.of(i * 2)),
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([2, 4]);
      }),
    );

    return test();
  });

  test("flatMapTaskEither", () => {
    const test = pipe(
      AIO.fromIterable([1, 2]),
      AIO.flatMapTaskEither((i) => TE.of(i * 2)),
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([2, 4]);
      }),
    );

    return test();
  });

  test("zero", async () => {
    await pipe(
      AIO.zero(),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      AIO.zero(),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();
  });

  test("fromIterable", () => {
    const test = pipe(
      AIO.fromIterable([0, 1, 2, 3, 4]),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([
          O.some(0),
          O.some(1),
          O.some(2),
          O.some(3),
          O.some(4),
        ]);
      }),
    );

    return test();
  });

  test("fromAsyncIterable", () => {
    const test = pipe(
      AI.fromIterable([0, 1, 2, 3, 4]),
      AIO.fromAsyncIterable,
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([
          O.some(0),
          O.some(1),
          O.some(2),
          O.some(3),
          O.some(4),
        ]);
      }),
    );

    return test();
  });

  test("fromAsyncIterableEither", () => {
    const test = pipe(
      AI.fromIterable([0, 1, 2, 3, 4]),
      AIE.fromAsyncIterable,
      AIO.fromAsyncIterableEither,
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([
          O.some(0),
          O.some(1),
          O.some(2),
          O.some(3),
          O.some(4),
        ]);
      }),
    );

    return test();
  });

  test("fromPredicate", async () => {
    const p = (n: number): boolean => n > 2;

    await pipe(
      1,
      AIO.fromPredicate(p),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      3,
      AIO.fromPredicate(p),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(3)]);
      }),
    )();
  });

  test("fromOption", async () => {
    await pipe(
      AIO.fromOption(O.none),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      AIO.fromOption(O.some(3)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(3)]);
      }),
    )();
  });

  test("fromEither", async () => {
    await pipe(
      AIO.fromEither(E.left(1)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      AIO.fromEither(E.right(3)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(3)]);
      }),
    )();
  });

  test("fromIO", async () => {
    const test = pipe(
      AIO.fromIO(() => 1),
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([1]);
      }),
    );

    return test();
  });

  test("fromTask", () => {
    const test = pipe(
      AIO.fromTask(T.of(1)),
      AIO.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([1]);
      }),
    );

    return test();
  });

  test("fromTaskOption", async () => {
    await pipe(
      AIO.fromTaskOption(T.of(O.none)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      AIO.fromTaskOption(T.of(O.some(1))),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(1)]);
      }),
    )();
  });

  test("fromTaskEither", async () => {
    await pipe(
      AIO.fromTaskEither(TE.left(1)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      AIO.fromTaskEither(TE.right(3)),
      AI.toArraySeq(),
      T.map((values) => {
        expect(values).toStrictEqual([O.some(3)]);
      }),
    )();
  });

  test("match", () => {
    const test = pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.match(
        () => "none",
        (i) => `some${i}`,
      ),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual(["some1", "none", "some3"]);
      }),
    );

    return test();
  });

  test("matchE", () => {
    const test = pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.matchE(
        () => T.of("none"),
        (i) => T.of(`some${i}`),
      ),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual(["some1", "none", "some3"]);
      }),
    );

    return test();
  });

  test("getOrElse", () => {
    const test = pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.getOrElse(() => 100),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([1, 100, 3]);
      }),
    );

    return test();
  });

  test("fromNullable", async () => {
    await pipe(
      1,
      AIO.fromNullable,
      AIO.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([1]);
      }),
    )();

    await pipe(
      null,
      AIO.fromNullable,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.none]);
      }),
    )();

    await pipe(
      undefined,
      AIO.fromNullable,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.none]);
      }),
    )();
  });

  test("as", () => {
    const test = pipe(
      AIO.some("a"),
      AIO.as("b"),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.some("b")]);
      }),
    );

    return test();
  });

  test("asUnit", () => {
    const test = pipe(
      AIO.some("a"),
      AIO.asUnit,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.some(undefined)]);
      }),
    );

    return test();
  });

  test("tap", () => {
    const test = pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.tap((a) => (a > 1 ? AIO.some(a * 2) : AIO.none())),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.none, O.none, O.some(3)]);
      }),
    );

    return test();
  });

  test("tapIO", () => {
    const test = pipe(
      AI.fromIterable([O.some("foo"), O.none, O.some("bar")]),
      AIO.tapIO((a) => () => (a.length > 2 ? AIO.some(a.length) : AIO.none())),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.some("foo"), O.none, O.some("bar")]);
      }),
    );

    return test();
  });

  test("tapTask", async () => {
    const ref: Array<number> = [];
    const add = (value: number) => T.fromIO(() => ref.push(value));

    await pipe(
      AIO.of(1),
      AIO.tapTask(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.some(1)]);
      }),
    )();

    await pipe(
      AIO.none(),
      AIO.tapTask(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.none]);
      }),
    )();

    expect(ref).toStrictEqual([1]);
  });

  test("tapTaskOption", async () => {
    const ref: Array<number> = [];
    const add = (value: number) =>
      T.fromIO(() => (value < 2 ? O.none : O.some(ref.push(value))));

    await pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.tapTaskOption(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.none, O.none, O.some(3)]);
      }),
    )();

    expect(ref).toStrictEqual([3]);
  });

  test("tapTaskEither", async () => {
    const ref: Array<number> = [];
    const add = (value: number) =>
      T.fromIO(() => (value < 2 ? E.left("left") : E.right(ref.push(value))));

    await pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIO.tapTaskEither(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([O.none, O.none, O.some(3)]);
      }),
    )();

    expect(ref).toStrictEqual([3]);
  });

  test("compact drops Some(None) and keeps None", async () => {
    const values = await pipe(
      AI.fromIterable([
        O.some(O.some(1)),
        O.some(O.none),
        O.none,
        O.some(O.some(3)),
      ]),
      AIO.compact,
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some(1), O.none, O.some(3)]);
  });

  test("filter drops the Somes that fail and keeps None", async () => {
    const g = (n: number) => n % 2 === 1;
    const values = await pipe(
      AI.fromIterable([O.some(1), O.some(2), O.none, O.some(3)]),
      AIO.filter(g),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some(1), O.none, O.some(3)]);
  });

  test("filter then toArraySeq goes past a dropped value", async () => {
    const values = await pipe(
      AIO.fromIterable([1, 2, 3, 4]),
      AIO.filter((n: number) => n % 2 === 0),
      AIO.toArraySeq(),
    )();

    expect(values).toStrictEqual([2, 4]);
  });
});

describe("AsyncIterableOption folds stop at the first None", () => {
  test.each([
    ["toArraySeq", AIO.toArraySeq<number>()],
    ["toArrayPar(1)", AIO.toArrayPar<number>(1)],
  ])(
    "%s collects up to the None and pulls nothing after it",
    async (_, fold) => {
      const items = [O.some(1), O.none, O.some(2)];
      let pulls = 0;
      const source: AsyncIterable<O.Option<number>> = {
        async *[Symbol.asyncIterator]() {
          const i = pulls++;
          if (i < items.length) {
            yield items[i];
          }
        },
      };

      expect(await fold(source)()).toStrictEqual([1]);
      expect(pulls).toBe(2);
    },
  );

  test("toIterableSeq stops at the None too", async () => {
    const values = await pipe(
      AI.fromIterable([O.some(1), O.none, O.some(2)]),
      AIO.toIterableSeq(),
    )();

    expect(Array.from(values)).toStrictEqual([1]);
  });

  test("AsyncIterable.toArraySeq with Array.compact skips None instead", async () => {
    const values = await pipe(
      AI.fromIterable([O.some(1), O.none, O.some(2)]),
      AI.toArraySeq(),
      T.map(A.compact),
    )();

    expect(values).toStrictEqual([1, 2]);
  });
});

describe("tap variants (MM-1126)", () => {
  test("tapEither and tapTaskOption turn a failed check into None", async () => {
    expect(
      await pipe(
        AIO.fromIterable([1, 2, 3]),
        AIO.tapEither((n: number) => (n === 2 ? E.left("two") : E.right(n))),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(1), O.none, O.some(3)]);

    expect(
      await pipe(
        AIO.fromIterable([1, 2, 3]),
        AIO.tapTaskOption((n: number) => (n === 3 ? TO.none : TO.some(n))),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(1), O.some(2), O.none]);
  });
});

describe("AsyncIterableOption consistency additions", () => {
  const stream = <A>(items: ReadonlyArray<O.Option<A>>) =>
    AI.fromIterable(items);

  test("mapWithIndex counts Nones in the index", async () => {
    const values = await pipe(
      stream([O.some("a"), O.none, O.some("c")]),
      AIO.mapWithIndex((i, s: string) => `${String(i)}${s}`),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some("0a"), O.none, O.some("2c")]);
  });

  test("FunctorWithIndex maps with the index", async () => {
    const values = await pipe(
      AIO.FunctorWithIndex.mapWithIndex(
        stream([O.some(1), O.some(2)]),
        (i, n) => i + n,
      ),
      AIO.toArraySeq(),
    )();

    expect(values).toStrictEqual([1, 3]);
  });

  test("flatMapWithIndex passes the position and keeps Nones", async () => {
    const values = await pipe(
      stream([O.some("a"), O.none, O.some("c")]),
      AIO.flatMapWithIndex((i, s: string) =>
        i === 2 ? AIO.none() : AIO.someIterable([s, s]),
      ),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some("a"), O.some("a"), O.none, O.none]);
  });

  test("flatMapTaskWithIndex passes the position and keeps Nones", async () => {
    const values = await pipe(
      stream([O.some("a"), O.none, O.some("c")]),
      AIO.flatMapTaskWithIndex((i, s: string) => T.of(`${String(i)}${s}`)),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some("0a"), O.none, O.some("2c")]);
  });

  test("filterWithIndex drops the Somes that fail and counts Nones", async () => {
    const values = await pipe(
      stream([O.some(10), O.none, O.some(20), O.some(30)]),
      AIO.filterWithIndex((i, n: number) => i !== 2 && n > 0),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some(10), O.none, O.some(30)]);
  });

  test("filterTask and filterTaskWithIndex keep Nones", async () => {
    const source = () => stream([O.some(1), O.none, O.some(2), O.some(3)]);

    expect(
      await pipe(
        source(),
        AIO.filterTask((n: number) => T.of(n !== 2)),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(1), O.none, O.some(3)]);
    expect(
      await pipe(
        source(),
        AIO.filterTaskWithIndex((i, n: number) => T.of(i + n !== 4)),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(1), O.none, O.some(3)]);
  });

  test("filterMap drops the Somes f gives None for", async () => {
    const values = await pipe(
      stream([O.some(1), O.none, O.some(2)]),
      AIO.filterMap((n: number) => (n > 1 ? O.some(n * 10) : O.none)),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.none, O.some(20)]);
  });

  test("filterMapWithIndex, filterMapTask and filterMapTaskWithIndex keep Nones", async () => {
    const source = () => stream([O.some(1), O.none, O.some(2), O.some(3)]);
    const f = (i: number, n: number) =>
      i === 2 ? O.none : O.some(`${String(i)}:${String(n)}`);

    expect(
      await pipe(source(), AIO.filterMapWithIndex(f), AI.toArraySeq())(),
    ).toStrictEqual([O.some("0:1"), O.none, O.some("3:3")]);
    expect(
      await pipe(
        source(),
        AIO.filterMapTaskWithIndex((i, n: number) => T.of(f(i, n))),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some("0:1"), O.none, O.some("3:3")]);
    expect(
      await pipe(
        source(),
        AIO.filterMapTask((n: number) =>
          T.of(n === 2 ? O.none : O.some(n * 10)),
        ),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(10), O.none, O.some(30)]);
  });

  test("fromNullableK turns null and undefined into None", async () => {
    const f = AIO.fromNullableK((n: number) =>
      n > 1 ? n : n === 1 ? null : undefined,
    );

    expect(await AI.toArraySeq()(f(2))()).toStrictEqual([O.some(2)]);
    expect(await AI.toArraySeq()(f(1))()).toStrictEqual([O.none]);
    expect(await AI.toArraySeq()(f(0))()).toStrictEqual([O.none]);
  });

  test("reduceSeq reduces the Somes before the first None", async () => {
    let pulls = 0;
    const items = [O.some(1), O.some(2), O.none, O.some(3)];
    const source: AsyncIterable<O.Option<number>> = {
      async *[Symbol.asyncIterator]() {
        const i = pulls++;
        if (i < items.length) {
          yield items[i];
        }
      },
    };

    expect(
      await pipe(
        source,
        AIO.reduceSeq(0, (b, n: number) => b + n),
      )(),
    ).toBe(3);
    expect(pulls).toBe(3);
  });

  test("reduceWithIndexSeq passes the position", async () => {
    expect(
      await pipe(
        stream([O.some("a"), O.some("b")]),
        AIO.reduceWithIndexSeq("", (i, b, s: string) => `${b}${String(i)}${s}`),
      )(),
    ).toBe("0a1b");
  });

  test("foldMapPar with keepOrder combines in order up to the first None", async () => {
    const later = (items: ReadonlyArray<O.Option<string>>) =>
      pipe(
        AI.fromIterable(items.map((a, i) => [i, a] as const)),
        AI.flatMapTask(([i, a]) => T.delay((items.length - i) * 10)(T.of(a))),
      );

    expect(
      await pipe(
        later([O.some("a"), O.some("b"), O.none, O.some("d")]),
        AIO.foldMapPar(S.Monoid, 4, { keepOrder: true })((s: string) => s),
      )(),
    ).toBe("ab");
    // by default the fold stops at the first None to arrive
    expect(
      await pipe(
        later([O.some("a"), O.some("b"), O.none, O.some("d")]),
        AIO.foldMapPar(S.Monoid, 4)((s: string) => s),
      )(),
    ).toBe("d");
  });

  test("foldMapSeq, foldMapWithIndexSeq and reducePar", async () => {
    const source = () => stream([O.some("a"), O.some("b")]);

    expect(
      await pipe(
        source(),
        AIO.foldMapSeq(S.Monoid)((s: string) => s),
      )(),
    ).toBe("ab");
    expect(
      await pipe(
        source(),
        AIO.foldMapWithIndexSeq(S.Monoid)((i, s: string) => `${String(i)}${s}`),
      )(),
    ).toBe("0a1b");
    expect(
      await pipe(
        source(),
        AIO.reducePar("", (b, s: string) => b + s, 2, { keepOrder: true }),
      )(),
    ).toBe("ab");
    expect(
      await pipe(
        source(),
        AIO.reduceWithIndexPar(
          "",
          (i, b, s: string) => `${b}${String(i)}${s}`,
          2,
          { keepOrder: true },
        ),
      )(),
    ).toBe("0a1b");
  });
});

describe("AsyncIterableOption Alt and Zero", () => {
  const stream = <A>(items: ReadonlyArray<O.Option<A>>) =>
    AI.fromIterable(items);

  test("alt replaces each None with the elements of second", async () => {
    let calls = 0;
    const out = await pipe(
      stream([O.some(1), O.none, O.some(2), O.none]),
      AIO.alt(() => {
        calls++;
        return calls === 1 ? AIO.someIterable([10, 11]) : AIO.none();
      }),
      AI.toArraySeq(),
    )();

    expect(out).toStrictEqual([
      O.some(1),
      O.some(10),
      O.some(11),
      O.some(2),
      O.none,
    ]);
    expect(calls).toBe(2);
  });

  test("altW and the Alt instance", async () => {
    const out: AsyncIterable<O.Option<number | string>> = pipe(
      stream<number>([O.none, O.some(1)]),
      AIO.altW(() => AIO.some("x")),
    );
    expect(await AI.toArraySeq()(out)()).toStrictEqual([
      O.some("x"),
      O.some(1),
    ]);
    expect(
      await AI.toArraySeq()(
        AIO.Alt.alt(stream<number>([O.none]), () => AIO.some(2)),
      )(),
    ).toStrictEqual([O.some(2)]);
  });

  test("zero is the identity of alt", async () => {
    const xs = [O.some(1), O.none, O.some(2)];

    expect(
      await pipe(stream(xs), AIO.alt(AIO.Zero.zero), AI.toArraySeq())(),
    ).toStrictEqual(xs);
    expect(
      await pipe(
        AIO.zero<number>(),
        AIO.alt(() => stream(xs)),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual(xs);
  });

  test("guard gives Some(undefined) or None", async () => {
    expect(await AI.toArraySeq()(AIO.guard(true))()).toStrictEqual([
      O.some(undefined),
    ]);
    expect(await AI.toArraySeq()(AIO.guard(false))()).toStrictEqual([O.none]);
  });

  test("flatMapNullable and flatMapIO", async () => {
    const source = () => stream([O.some(1), O.some(2), O.none]);

    expect(
      await pipe(
        source(),
        AIO.flatMapNullable((n: number) => (n === 1 ? n * 10 : undefined)),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(10), O.none, O.none]);
    expect(
      await pipe(
        source(),
        AIO.flatMapIO((n: number) => () => n * 10),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(10), O.some(20), O.none]);
  });
});

describe("AsyncIterableOption partition and separate", () => {
  const stream = <A>(items: ReadonlyArray<O.Option<A>>) =>
    AI.fromIterable(items);

  test("partition sends each None to both halves", async () => {
    const { left, right } = pipe(
      stream([O.some(1), O.none, O.some(3)]),
      AIO.partition((n: number) => n > 2),
    );

    expect(await AI.toArraySeq()(left)()).toStrictEqual([O.some(1), O.none]);
    expect(await AI.toArraySeq()(right)()).toStrictEqual([O.none, O.some(3)]);
  });

  test("partitionMap, partitionWithIndex and separate", async () => {
    const mapped = pipe(
      stream([O.some(1), O.none, O.some(2)]),
      AIO.partitionMap((n: number) =>
        n % 2 === 0 ? E.right(`${n}`) : E.left(n * 10),
      ),
    );
    expect(await AI.toArraySeq()(mapped.left)()).toStrictEqual([
      O.some(10),
      O.none,
    ]);
    expect(await AI.toArraySeq()(mapped.right)()).toStrictEqual([
      O.none,
      O.some("2"),
    ]);

    // the index counts the None
    const indexed = pipe(
      stream([O.none, O.some("a"), O.some("b")]),
      AIO.partitionWithIndex((i: number) => i === 2),
    );
    expect(await AI.toArraySeq()(indexed.right)()).toStrictEqual([
      O.none,
      O.some("b"),
    ]);

    const separated = AIO.separate(
      stream<E.Either<number, string>>([
        O.some(E.left(1)),
        O.none,
        O.some(E.right("a")),
      ]),
    );
    expect(await AI.toArraySeq()(separated.left)()).toStrictEqual([
      O.some(1),
      O.none,
    ]);
    expect(await AI.toArraySeq()(separated.right)()).toStrictEqual([
      O.none,
      O.some("a"),
    ]);
  });

  test("the Compactable, Filterable and FilterableWithIndex instances", async () => {
    expect(
      await AI.toArraySeq()(
        AIO.Compactable.compact(stream([O.some(O.some(1)), O.some(O.none)])),
      )(),
    ).toStrictEqual([O.some(1)]);
    expect(
      await AI.toArraySeq()(
        AIO.Filterable.partitionMap(stream([O.some(1), O.none]), (n) =>
          E.right(n),
        ).right,
      )(),
    ).toStrictEqual([O.some(1), O.none]);
    expect(
      await AI.toArraySeq()(
        AIO.FilterableWithIndex.filterWithIndex(
          stream([O.some(1), O.some(2)]),
          (i) => i === 1,
        ),
      )(),
    ).toStrictEqual([O.some(2)]);
  });
});

describe("AsyncIterableOption.flattenIterable", () => {
  test("flattens the Some iterables and keeps every None", async () => {
    expect(
      await pipe(
        AI.fromIterable([O.some([1, 2]), O.none, O.some([])]),
        AIO.flattenIterable,
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([O.some(1), O.some(2), O.none]);
  });
});
