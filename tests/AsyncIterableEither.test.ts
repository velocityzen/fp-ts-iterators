import * as A from "fp-ts/Array";
import * as E from "fp-ts/Either";
import * as IO from "fp-ts/IO";
import * as IOE from "fp-ts/IOEither";
import * as O from "fp-ts/Option";
import * as T from "fp-ts/Task";
import * as TE from "fp-ts/TaskEither";
import * as TO from "fp-ts/TaskOption";
import { identity, pipe } from "fp-ts/function";
import * as N from "fp-ts/number";
import * as S from "fp-ts/string";
import { expectLeftEither, expectRightEither } from "jest-fp-ts-matchers";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import {
  createTestAsyncIterable,
  createTestAsyncIterableWithError,
} from "./helpers";

describe("AsyncIterableEither", () => {
  test("tryCatchToError with no error", () => {
    const test = pipe(
      createTestAsyncIterable(),
      AIE.tryCatchToError(),
      AIE.toArraySeq(),
      T.map(
        expectRightEither((values) => {
          expect(values).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
        }),
      ),
    );

    return test();
  });

  test("tryCatchToError with error", () => {
    const test = pipe(
      createTestAsyncIterableWithError(),
      AIE.tryCatchToError(),
      AIE.toArraySeq(),
      T.map(
        expectLeftEither((error) => {
          expect(error.message).toBe("It's 5!");
        }),
      ),
    );

    return test();
  });

  test("rightTask", () => {
    const test = pipe(
      AIE.rightTask(T.of(1)),
      AIE.toArraySeq(),
      T.map(
        expectRightEither((value) => {
          expect(value).toStrictEqual([1]);
        }),
      ),
    );

    return test();
  });

  test("leftTask to Left", () => {
    const test = pipe(
      AIE.leftTask(T.of(1)),
      AIE.toArraySeq(),
      T.map(
        expectLeftEither((value) => {
          expect(value).toStrictEqual(1);
        }),
      ),
    );

    return test();
  });

  test("leftTask to Either", () => {
    const test = pipe(
      AIE.leftTask(T.of(1)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left(1)]);
      }),
    );

    return test();
  });

  test("rightAsyncIterable", () => {
    const test = pipe(
      AIE.rightAsyncIterable(AI.fromIterable([1, 2, 3])),
      AIE.toArraySeq(),
      T.map(
        expectRightEither((value) => {
          expect(value).toStrictEqual([1, 2, 3]);
        }),
      ),
    );

    return test();
  });

  test("leftAsyncIterable to Left", () => {
    const test = pipe(
      AIE.leftAsyncIterable(AI.fromIterable([1, 2, 3])),
      AIE.toArraySeq(),
      T.map(
        expectLeftEither((value) => {
          expect(value).toStrictEqual(1);
        }),
      ),
    );

    return test();
  });

  test("leftAsyncIterable to Either", () => {
    const test = pipe(
      AIE.leftAsyncIterable(AI.fromIterable([1, 2, 3])),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left(1), E.left(2), E.left(3)]);
      }),
    );

    return test();
  });

  test("rightIterable", () => {
    const test = pipe(
      AIE.rightIterable([1, 2, 3]),
      AIE.toArraySeq(),
      T.map(
        expectRightEither((value) => {
          expect(value).toStrictEqual([1, 2, 3]);
        }),
      ),
    );

    return test();
  });

  test("leftIterable to Left", () => {
    const test = pipe(
      AIE.leftIterable([1, 2, 3]),
      AIE.toArraySeq(),
      T.map(
        expectLeftEither((value) => {
          expect(value).toStrictEqual(1);
        }),
      ),
    );

    return test();
  });

  test("leftIterable to Either", () => {
    const test = pipe(
      AIE.leftIterable([1, 2, 3]),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left(1), E.left(2), E.left(3)]);
      }),
    );

    return test();
  });

  test("rightIO", () => {
    const test = pipe(
      AIE.rightIO(IO.of(1)),
      AIE.toArraySeq(),
      T.map(
        expectRightEither((value) => {
          expect(value).toStrictEqual([1]);
        }),
      ),
    );

    return test();
  });

  test("leftIO", () => {
    const test = pipe(
      AIE.leftIO(IO.of(1)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left(1)]);
      }),
    );

    return test();
  });

  test("fromTaskEither", () => {
    const test = pipe(
      AIE.fromTaskEither(TE.of(1)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    );

    return test();
  });

  test("fromTaskOption some", () => {
    const test = pipe(
      TO.of(1),
      AIE.fromTaskOption(() => "none"),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    );

    return test();
  });

  test("fromTaskOption none", () => {
    const test = pipe(
      TO.none,
      AIE.fromTaskOption(() => "none"),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("none")]);
      }),
    );

    return test();
  });

  test("fromAsyncIterableOption", () => {
    const test = pipe(
      AI.fromIterable([O.some(1), O.none, O.some(3)]),
      AIE.fromAsyncIterableOption(() => "none"),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("none"), E.right(3)]);
      }),
    );

    return test();
  });

  test("match", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left(2), E.right(3)]),
      AIE.match(
        () => "left",
        () => "right",
      ),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual(["right", "left", "right"]);
      }),
    );

    return test();
  });

  test("matchE", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left(2), E.right(3)]),
      AIE.matchE(
        () => T.of("left"),
        () => T.of("right"),
      ),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual(["right", "left", "right"]);
      }),
    );

    return test();
  });

  test("getOrElse", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left(2), E.right(3)]),
      AIE.getOrElse(() => 100),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([1, 100, 3]);
      }),
    );

    return test();
  });

  test("fromNullable", async () => {
    const f = AIE.fromNullable("foo");

    await pipe(
      1,
      f,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    )();

    await pipe(
      null,
      f,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("foo")]);
      }),
    )();

    await pipe(
      undefined,
      f,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("foo")]);
      }),
    )();
  });

  test("swap", async () => {
    await pipe(
      AIE.fromEither(E.right(1)),
      AIE.swap,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left(1)]);
      }),
    )();

    await pipe(
      AIE.fromEither(E.left(1)),
      AIE.swap,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    )();
  });

  test("map", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left(2), E.right(3)]),
      AIE.map((i) => i * 2),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(2), E.left(2), E.right(6)]);
      }),
    );

    return test();
  });

  test("mapBoth", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3)]),
      AIE.mapBoth(
        (s: string): number => s.length,
        (n: number): boolean => n > 2,
      ),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(false), E.left(1), E.right(true)]);
      }),
    );

    return test();
  });

  test("mapError", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3)]),
      AIE.mapError((s: string): number => s.length),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left(1), E.right(3)]);
      }),
    );

    return test();
  });

  test("flatMap", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3)]),
      AIE.flatMap((a) => (a < 2 ? AIE.right(a) : AIE.left("foo"))),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("2"), E.left("foo")]);
      }),
    );

    return test();
  });

  test("flatMap / par", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3)]),
      AIE.flatMap((a) => (a < 2 ? AIE.right(a) : AIE.left("foo"))),
      AI.toArrayPar(10),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("2"), E.left("foo")]);
      }),
    );

    return test();
  });

  test("flatten", () => {
    const test = pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3)]),
      AIE.map((a) => (a < 2 ? AIE.right(a) : AIE.left("foo"))),
      AIE.flatten,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("2"), E.left("foo")]);
      }),
    );

    return test();
  });

  test("flatMapIterable", () => {
    const test = pipe(
      AI.fromIterable([E.right([1, 2]), E.left("3"), E.right([4, 5])]),
      AIE.flatMapIterable(identity),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([
          E.right(1),
          E.right(2),
          E.left("3"),
          E.right(4),
          E.right(5),
        ]);
      }),
    );

    return test();
  });

  test("flatMapIterable / empty item", () => {
    const test = pipe(
      AI.fromIterable([
        E.right([1, 2]),
        E.left("3"),
        E.right([]),
        E.right([4, 5]),
      ]),
      AIE.flatMapIterable(identity),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([
          E.right(1),
          E.right(2),
          E.left("3"),
          E.right(4),
          E.right(5),
        ]);
      }),
    );

    return test();
  });

  test("flatMapIterable / empty item / par", () => {
    const start = [E.right([1, 2]), E.left("3"), E.right([]), E.right([4, 5])];
    const end = [1, 2, "3", 4, 5];

    const test = pipe(
      AI.fromIterable(start),
      AIE.flatMapIterable(identity),
      AI.toArrayPar(10),
      T.map((value) => {
        expect(value.length).toBe(end.length);

        expect(A.lefts(value)).toStrictEqual(["3"]);

        const m = A.getDifferenceMagma(N.Eq);
        const d = m.concat(A.rights(value), [1, 2, 4, 5]);
        expect(d).toStrictEqual([]);
      }),
    );

    return test();
  });

  test("flattenIterable", () => {
    const test = pipe(
      AI.fromIterable([E.right([1, 2]), E.left("3"), E.right([4, 5])]),
      AIE.flattenIterable,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([
          E.right(1),
          E.right(2),
          E.left("3"),
          E.right(4),
          E.right(5),
        ]);
      }),
    );

    return test();
  });

  test("flatMapEither", () => {
    const test = pipe(
      AI.fromIterable([E.right("a"), E.left("b"), E.right("cc")]),
      AIE.flatMapEither((a) => E.right(a.length)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("b"), E.right(2)]);
      }),
    );

    return test();
  });

  test("flatMapOption", () => {
    const test = pipe(
      AI.fromIterable([E.right("a"), E.left("b"), E.right("cc")]),
      AIE.flatMapOption(
        (a) => (a.length < 2 ? O.some(a.length) : O.none),
        () => "bar",
      ),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("b"), E.left("bar")]);
      }),
    );

    return test();
  });

  test("flatMapTask", () => {
    const test = pipe(
      AI.fromIterable([E.right("a"), E.left("b"), E.right("cc")]),
      AIE.flatMapTask((a) => T.of(a.length)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("b"), E.right(2)]);
      }),
    );

    return test();
  });

  test("flatMapTaskEither", () => {
    const test = pipe(
      AI.fromIterable([E.right("a"), E.left("b"), E.right("cc")]),
      AIE.flatMapTaskEither((a) => TE.right(a.length)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1), E.left("b"), E.right(2)]);
      }),
    );

    return test();
  });

  test("flatMapTaskOption", () => {
    const test = pipe(
      AI.fromIterable([E.right("a"), E.left("b"), E.right("cc")]),
      AIE.flatMapTaskOption(
        (a) => (a.length < 2 ? TO.some(a.length) : TO.none),
        () => "bar",
      ),
      AI.toArraySeq(),
      T.map((value) => {
        // the Left passes through; only the Right with no value becomes onNone()
        expect(value).toStrictEqual([E.right(1), E.left("b"), E.left("bar")]);
      }),
    );

    return test();
  });

  test("filterWithIndex", async () => {
    const f = (n: number) => n % 2 === 0;

    const values = await pipe(
      AIE.fromIterable(["a", "b", "c"]),
      AIE.filterWithIndex(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([E.right("a"), E.right("c")]);
  });

  test("filter", async () => {
    const g = (n: number) => n % 2 === 1;
    const values = await pipe(
      AIE.fromIterable([1, 2, 3]),
      AIE.filter(g),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right(1), E.right(3)]);
  });

  test("filter keeps lefts", async () => {
    const g = (n: number) => n % 2 === 1;
    const values = await pipe(
      AI.fromIterable([E.right(1), E.left(2), E.right(3)]),
      AIE.filter(g),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right(1), E.left(2), E.right(3)]);
  });

  test("filter refinement all", async () => {
    const values = await pipe(
      AIE.fromIterable([O.some(3), O.some(2), O.some(1)]),
      AIE.filter(O.isSome),
      AIE.toArraySeq(),
    )();

    expect(values).toStrictEqual(E.right([O.some(3), O.some(2), O.some(1)]));
  });

  test("filter refinement some", async () => {
    const values = await pipe(
      AIE.fromIterable([O.some(3), O.none, O.some(1)]),
      AIE.filter(O.isSome),
      AIE.toArraySeq(),
    )();

    expect(values).toStrictEqual(E.right([O.some(3), O.some(1)]));
  });

  test("filterTaskWithIndex", async () => {
    const f = (n: number) => () => Promise.resolve(n % 2 === 0);

    const values = await pipe(
      AIE.fromIterable(["a", "b", "c"]),
      AIE.filterTaskWithIndex(f),
      AIE.toArraySeq(),
    )();
    expect(values).toStrictEqual(E.right(["a", "c"]));
  });

  test("filterTask", async () => {
    const f = (n: number) => () => Promise.resolve(n % 2 === 1);
    const values = await pipe(
      AI.fromIterable([E.right(1), E.right(2), E.left(3)]),
      AIE.filterTask(f),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right(1), E.left(3)]);
  });

  test("filterTaskEitherWithIndex", async () => {
    const f = (n: number) => TE.of(n % 2 === 0);

    const values = await pipe(
      AIE.fromIterable(["a", "b", "c"]),
      AIE.filterTaskEitherWithIndex(f),
      AIE.toArraySeq(),
    )();
    expect(values).toStrictEqual(E.right(["a", "c"]));
  });

  test("filterTaskEither", async () => {
    const f = (n: number): TE.TaskEither<string, boolean> =>
      T.of(n === 1 ? E.left("1") : E.right(n % 2 === 0));

    const values = await pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3), E.right(4)]),
      AIE.filterTaskEither(f),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.left("1"), E.left("2"), E.right(4)]);
  });

  test("filterMapWithIndex", async () => {
    const f = (i: number, n: number) =>
      (i + n) % 2 === 0 ? O.none : O.some(n);

    const values = await pipe(
      AIE.fromIterable([1, 2, 4]),
      AIE.filterMapWithIndex(f),
      AIE.toArraySeq(),
    )();
    expect(values).toStrictEqual(E.right([1, 2]));
  });

  test("filterMap", async () => {
    const f = (n: number) => (n % 2 === 0 ? O.none : O.some(n));

    const values = await pipe(
      AI.fromIterable([E.left(1), E.right(2), E.right(3)]),
      AIE.filterMap(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([E.left(1), E.right(3)]);
  });

  test("filterMapTaskWithIndex", async () => {
    const f = (i: number, n: number) =>
      T.of((i + n) % 2 === 0 ? O.none : O.some(n + 1));

    const values = await pipe(
      AIE.fromIterable([1, 2, 4]),
      AIE.filterMapTaskWithIndex(f),
      AIE.toArraySeq(),
    )();
    expect(values).toStrictEqual(E.right([2, 3]));
  });

  test("filterMapTask", async () => {
    const f = (n: number) => T.of(n % 2 === 0 ? O.none : O.some(n + 1));

    const values = await pipe(
      AI.fromIterable([E.left(1), E.right(2), E.right(3)]),
      AIE.filterMapTask(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([E.left(1), E.right(4)]);
  });

  test("filterMapTaskEitherWithIndex", async () => {
    const f = (i: number, n: number) =>
      TE.of((i + n) % 2 === 0 ? O.none : O.some(n + 1));

    const values = await pipe(
      AIE.fromIterable([1, 2, 4]),
      AIE.filterMapTaskEitherWithIndex(f),
      AIE.toArraySeq(),
    )();
    expect(values).toStrictEqual(E.right([2, 3]));
  });

  test("filterMapTaskEither", async () => {
    const f = (n: number): TE.TaskEither<string, O.Option<number>> =>
      T.of(
        n === 1 ? E.left("1") : E.right(n % 2 === 0 ? O.none : O.some(n + 1)),
      );

    // const f = (n: number) => TE.of(n % 2 === 0 ? O.none : O.some(n + 1));

    const values = await pipe(
      AI.fromIterable([E.left("1"), E.right(2), E.right(3)]),
      AIE.filterMapTaskEither(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([E.left("1"), E.right(4)]);
  });

  test("ap", () => {
    const test = pipe(
      AIE.of((n: number) => n * 2),
      AIE.ap(AIE.of(1)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(2)]);
      }),
    );

    return test();
  });

  test("apFirst", () => {
    const test = pipe(
      AIE.right("a"),
      AIE.apFirst(AIE.of("b")),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right("a")]);
      }),
    );

    return test();
  });

  test("apSecond", () => {
    const test = pipe(
      AIE.right("a"),
      AIE.apSecond(AIE.of("b")),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right("b")]);
      }),
    );

    return test();
  });

  test("as", () => {
    const test = pipe(
      AIE.right("a"),
      AIE.as("b"),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right("b")]);
      }),
    );

    return test();
  });

  test("asUnit", () => {
    const test = pipe(
      AIE.right("a"),
      AIE.asUnit,
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(undefined)]);
      }),
    );

    return test();
  });

  test("tap", () => {
    const test = pipe(
      AIE.right<string, string>("foo"),
      AIE.tap((a) => (a.length > 2 ? AIE.right(a.length) : AIE.left("foo"))),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right("foo")]);
      }),
    );

    return test();
  });

  test("tapTask", async () => {
    const ref: Array<number> = [];
    const add = (value: number) => T.fromIO(() => ref.push(value));

    await pipe(
      AIE.of(1),
      AIE.tapTask(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    )();

    await pipe(
      AIE.left("error"),
      AIE.tapTask(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("error")]);
      }),
    )();

    expect(ref).toStrictEqual([1]);
  });

  test("tapTaskEither", async () => {
    const ref: Array<number> = [];
    const add = (value: number) =>
      pipe(
        T.fromIO(() => (value < 2 ? E.left("left") : E.right(ref.push(value)))),
        TE.flatMap(() => TE.of("great")),
      );

    await pipe(
      AI.fromIterable([E.right(1), E.left("left"), E.right(3)]),
      AIE.tapTaskEither(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([
          E.left("left"),
          E.left("left"),
          E.right(3),
        ]);
      }),
    )();

    expect(ref).toStrictEqual([3]);
  });

  test("tapIO", async () => {
    const ref: Array<number> = [];
    const add = (value: number) => () => ref.push(value);

    await pipe(
      AIE.of(1),
      AIE.tapIO(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    )();

    await pipe(
      AIE.left("error"),
      AIE.tapIO(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("error")]);
      }),
    )();

    expect(ref).toStrictEqual([1]);
  });

  test("tapEither", async () => {
    await pipe(
      AIE.of("a"),
      AIE.tapEither((s: string) => E.right(s.length)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right("a")]);
      }),
    )();

    await pipe(
      AIE.of("a"),
      AIE.tapEither((s: string) => E.left(s.length)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left(1)]);
      }),
    )();
  });

  test("tapError", async () => {
    const f = (e: string) =>
      e.length <= 1 ? AIE.right(true) : AIE.left(e + "!");

    await pipe(
      AIE.of(1),
      AIE.tapError(f),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.right(1)]);
      }),
    )();

    await pipe(
      AIE.left("a"),
      AIE.tapError(f),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("a")]);
      }),
    )();

    await pipe(
      AIE.left("aa"),
      AIE.tapError(f),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([E.left("aa!")]);
      }),
    )();
  });

  test("tapErrorTaskEither", async () => {
    const ref: Array<string> = [];
    const add = (error: string) =>
      T.fromIO(() =>
        error === "2" ? E.left("left") : E.right(ref.push(error)),
      );

    await pipe(
      AI.fromIterable([E.right(1), E.left("2"), E.right(3), E.left("4")]),
      AIE.tapErrorTaskEither(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([
          E.right(1),
          E.left("left"),
          E.right(3),
          E.left("4"),
        ]);
      }),
    )();

    expect(ref).toStrictEqual(["4"]);
  });
});

describe("flatMapTaskOption (MM-1127)", () => {
  test("passes a Left through unchanged", async () => {
    const values = await pipe(
      AI.fromIterable([E.left("failed"), E.right(1), E.right(2)]),
      AIE.flatMapTaskOption(
        (n: number) => (n === 1 ? TO.some(n * 10) : TO.none),
        () => "none",
      ),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([
      E.left("failed"),
      E.right(10),
      E.left("none"),
    ]);
  });
});

describe("*WithIndex counts every element (MM-1124)", () => {
  const source = () =>
    AI.fromIterable<E.Either<string, string>>([
      E.left("x"),
      E.right("a"),
      E.right("b"),
    ]);

  test("filterWithIndex and filterMapWithIndex agree", async () => {
    const keepOdd = (i: number) => i % 2 === 1;

    expect(
      await pipe(source(), AIE.filterWithIndex(keepOdd), AI.toArraySeq())(),
    ).toStrictEqual([E.left("x"), E.right("a")]);
    expect(
      await pipe(
        source(),
        AIE.filterMapWithIndex((i, a: string) =>
          keepOdd(i) ? O.some(a) : O.none,
        ),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.left("x"), E.right("a")]);
  });

  test("the task variants pass the same index", async () => {
    const seen: Array<number> = [];
    const record = (i: number) => {
      seen.push(i);
      return true;
    };

    await pipe(
      source(),
      AIE.filterTaskEitherWithIndex((i) => TE.of(record(i))),
      AI.toArraySeq(),
    )();
    await pipe(
      source(),
      AIE.filterMapTaskWithIndex((i, a: string) =>
        T.of(O.some(record(i) && a)),
      ),
      AI.toArraySeq(),
    )();

    expect(seen).toStrictEqual([1, 2, 1, 2]);
  });
});

describe("tap variants (MM-1126)", () => {
  test("tapErrorTaskEither keeps the Left unless the effect fails", async () => {
    const values = await pipe(
      AI.fromIterable<E.Either<string, number>>([
        E.left("keep"),
        E.left("replace"),
        E.right(1),
      ]),
      AIE.tapErrorTaskEither((e: string) =>
        e === "replace" ? TE.left("replaced") : TE.right(0),
      ),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([
      E.left("keep"),
      E.left("replaced"),
      E.right(1),
    ]);
  });

  test("tapEither turns a failed check into its Left", async () => {
    const values = await pipe(
      AIE.fromIterable([1, 2, 3]),
      AIE.tapEither((n: number) => (n === 2 ? E.left("two") : E.right(n))),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right(1), E.left("two"), E.right(3)]);
  });

  test("tapTaskEither keeps the source order under toArrayPar", async () => {
    let cursor = 0;
    const delays = [20, 0, 5];
    const source = {
      async *[Symbol.asyncIterator]() {
        const i = cursor++;
        if (i < delays.length) {
          await new Promise((resolve) => setTimeout(resolve, delays[i]));
          yield E.right(i);
        }
      },
    };

    const values = await pipe(
      source,
      AIE.tapTaskEither((n: number) =>
        n === 1 ? TE.left("one") : TE.right(n),
      ),
      AI.toArrayPar(3, { keepOrder: true }),
    )();

    expect(values).toStrictEqual([E.right(0), E.left("one"), E.right(2)]);
  });
});

describe("AsyncIterableEither consistency additions", () => {
  const stream = <A>(items: ReadonlyArray<E.Either<string, A>>) =>
    AI.fromIterable(items);

  test("mapWithIndex counts Lefts in the index", async () => {
    const values = await pipe(
      stream([E.right("a"), E.left("e"), E.right("c")]),
      AIE.mapWithIndex((i, s: string) => `${String(i)}${s}`),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right("0a"), E.left("e"), E.right("2c")]);
  });

  test("FunctorWithIndex maps with the index", async () => {
    const values = await pipe(
      AIE.FunctorWithIndex.mapWithIndex(
        stream([E.right(1), E.right(2)]),
        (i, n) => i + n,
      ),
      AIE.toArraySeq(),
    )();

    expect(values).toStrictEqual(E.right([1, 3]));
  });

  test("flatMapWithIndex passes the position and keeps Lefts", async () => {
    const values = await pipe(
      stream([E.right("a"), E.left("e"), E.right("c")]),
      AIE.flatMapWithIndex((i, s: string) =>
        i === 2 ? AIE.left<string, string>("two") : AIE.rightIterable([s, s]),
      ),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([
      E.right("a"),
      E.right("a"),
      E.left("e"),
      E.left("two"),
    ]);
  });

  test("flatMapTaskWithIndex passes the position and keeps Lefts", async () => {
    const values = await pipe(
      stream([E.right("a"), E.left("e"), E.right("c")]),
      AIE.flatMapTaskWithIndex((i, s: string) => T.of(`${String(i)}${s}`)),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right("0a"), E.left("e"), E.right("2c")]);
  });

  test("Bifunctor maps both channels", async () => {
    const source = stream([E.right(1), E.left("e")]);

    expect(
      await pipe(
        AIE.Bifunctor.bimap(source, S.size, (n) => n * 10),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(10), E.left(1)]);
    expect(
      await pipe(AIE.Bifunctor.mapLeft(source, S.size), AI.toArraySeq())(),
    ).toStrictEqual([E.right(1), E.left(1)]);
  });

  test("apFirstW and apSecondW widen the error type", async () => {
    const first: AIE.AsyncIterableEither<string, number> = AIE.right(1);
    const second: AIE.AsyncIterableEither<number, string> = AIE.right("b");

    const a: AIE.AsyncIterableEither<string | number, number> = pipe(
      first,
      AIE.apFirstW(second),
    );
    const b: AIE.AsyncIterableEither<string | number, string> = pipe(
      first,
      AIE.apSecondW(second),
    );

    expect(await AI.toArraySeq()(a)()).toStrictEqual([E.right(1)]);
    expect(await AI.toArraySeq()(b)()).toStrictEqual([E.right("b")]);
  });

  test("bindW and apSW widen the error type", async () => {
    const values = await pipe(
      AIE.Do,
      AIE.bindW("a", () => AIE.right<string, number>(1)),
      AIE.apSW("b", AIE.right<number, string>("b")),
      AIE.bindW("c", ({ a, b }) =>
        AIE.right<boolean, string>(`${String(a)}${b}`),
      ),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([E.right({ a: 1, b: "b", c: "1b" })]);
  });

  test("fromIOEitherK lifts an IOEither function", async () => {
    const f = AIE.fromIOEitherK((n: number) =>
      n > 0 ? IOE.right(n) : IOE.left("not positive"),
    );

    expect(await AI.toArraySeq()(f(1))()).toStrictEqual([E.right(1)]);
    expect(await AI.toArraySeq()(f(0))()).toStrictEqual([
      E.left("not positive"),
    ]);
  });

  test("fromTaskOptionK lifts a TaskOption function", async () => {
    const f = AIE.fromTaskOptionK(() => "none")((n: number) =>
      n > 0 ? TO.some(n) : TO.none,
    );

    expect(await AI.toArraySeq()(f(1))()).toStrictEqual([E.right(1)]);
    expect(await AI.toArraySeq()(f(0))()).toStrictEqual([E.left("none")]);
  });

  test("liftNullable turns null and undefined into a Left", async () => {
    const f = AIE.liftNullable(
      (n: number) => (n > 1 ? n : n === 1 ? null : undefined),
      (n) => `nothing for ${String(n)}`,
    );

    expect(await AI.toArraySeq()(f(2))()).toStrictEqual([E.right(2)]);
    expect(await AI.toArraySeq()(f(1))()).toStrictEqual([
      E.left("nothing for 1"),
    ]);
    expect(await AI.toArraySeq()(f(0))()).toStrictEqual([
      E.left("nothing for 0"),
    ]);
  });

  test("liftOption turns None into a Left", async () => {
    const f = AIE.liftOption(
      (n: number) => (n > 0 ? O.some(n) : O.none),
      (n) => `nothing for ${String(n)}`,
    );

    expect(await AI.toArraySeq()(f(1))()).toStrictEqual([E.right(1)]);
    expect(await AI.toArraySeq()(f(0))()).toStrictEqual([
      E.left("nothing for 0"),
    ]);
  });

  test("swap turns Lefts into Rights and back", async () => {
    expect(
      await pipe(
        stream([E.right(1), E.left("e")]),
        AIE.swap,
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.left(1), E.right("e")]);
  });

  test("reduceSeq reduces the Rights", async () => {
    expect(
      await pipe(
        stream([E.right(1), E.right(2), E.right(3)]),
        AIE.reduceSeq(0, (b, n: number) => b + n),
      )(),
    ).toStrictEqual(E.right(6));
  });

  test("reduceSeq stops at the first Left and pulls nothing after it", async () => {
    let pulls = 0;
    const items = [E.right(1), E.left("first"), E.left("second"), E.right(2)];
    const source: AsyncIterable<E.Either<string, number>> = {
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
        AIE.reduceSeq(0, (b, n: number) => b + n),
      )(),
    ).toStrictEqual(E.left("first"));
    expect(pulls).toBe(2);
  });

  test("reduceWithIndexSeq passes the position", async () => {
    expect(
      await pipe(
        stream([E.right("a"), E.right("b")]),
        AIE.reduceWithIndexSeq("", (i, b, s: string) => `${b}${String(i)}${s}`),
      )(),
    ).toStrictEqual(E.right("0a1b"));
  });

  test("foldMapPar with keepOrder combines in order and stops at the first Left", async () => {
    const later = (items: ReadonlyArray<E.Either<string, string>>) =>
      pipe(
        AI.fromIterable(items.map((a, i) => [i, a] as const)),
        AI.flatMapTask(([i, a]) => T.delay((items.length - i) * 10)(T.of(a))),
      );

    expect(
      await pipe(
        later([E.right("a"), E.right("b"), E.right("c")]),
        AIE.foldMapPar(S.Monoid, 3, { keepOrder: true })((s: string) => s),
      )(),
    ).toStrictEqual(E.right("abc"));
    expect(
      await pipe(
        later([E.right("a"), E.left("first"), E.left("second")]),
        AIE.foldMapPar(S.Monoid, 3, { keepOrder: true })((s: string) => s),
      )(),
    ).toStrictEqual(E.left("first"));
    // by default the fold stops at the first Left to arrive
    expect(
      await pipe(
        later([E.right("a"), E.left("first"), E.left("second")]),
        AIE.foldMapPar(S.Monoid, 3)((s: string) => s),
      )(),
    ).toStrictEqual(E.left("second"));
  });

  test("foldMapSeq and foldMapWithIndexSeq combine in source order", async () => {
    const source = stream([E.right("a"), E.right("b")]);

    expect(
      await pipe(
        source,
        AIE.foldMapSeq(S.Monoid)((s: string) => s),
      )(),
    ).toStrictEqual(E.right("ab"));
    expect(
      await pipe(
        source,
        AIE.foldMapWithIndexSeq(S.Monoid)((i, s: string) => `${String(i)}${s}`),
      )(),
    ).toStrictEqual(E.right("0a1b"));
  });

  test("reducePar with keepOrder passes the position", async () => {
    expect(
      await pipe(
        stream([E.right("a"), E.right("b"), E.right("c")]),
        AIE.reduceWithIndexPar(
          "",
          (i, b, s: string) => `${b}${String(i)}${s}`,
          2,
          { keepOrder: true },
        ),
      )(),
    ).toStrictEqual(E.right("0a1b2c"));
    expect(
      await pipe(
        stream([E.right(1), E.right(2)]),
        AIE.reducePar(0, (b, n: number) => b + n, 2),
      )(),
    ).toStrictEqual(E.right(3));
  });
});

describe("AsyncIterableEither error recovery", () => {
  const stream = <A>(items: ReadonlyArray<E.Either<string, A>>) =>
    AI.fromIterable(items);

  test("orElse replaces each Left with the elements of onLeft", async () => {
    expect(
      await pipe(
        stream([E.right(1), E.left("ab"), E.right(2), E.left("c")]),
        AIE.orElse((e: string) =>
          e.length > 1 ? AIE.rightIterable([e.length, 0]) : AIE.left(`!${e}`),
        ),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([
      E.right(1),
      E.right(2),
      E.right(0),
      E.right(2),
      E.left("!c"),
    ]);
  });

  test("orElseW widens the types", async () => {
    const out: AsyncIterable<E.Either<number, number | string>> = pipe(
      stream<number>([E.right(1), E.left("e")]),
      AIE.orElseW((e: string) => AIE.right<number, string>(e.toUpperCase())),
    );

    expect(await AI.toArraySeq()(out)()).toStrictEqual([
      E.right(1),
      E.right("E"),
    ]);
  });

  test("alt calls that once for every Left", async () => {
    let calls = 0;
    const out = await pipe(
      stream([E.left("a"), E.right(1), E.left("b")]),
      AIE.alt(() => {
        calls++;
        return AIE.rightIterable<string, number>([calls * 10]);
      }),
      AI.toArraySeq(),
    )();

    expect(out).toStrictEqual([E.right(10), E.right(1), E.right(20)]);
    expect(calls).toBe(2);
  });

  test("altW and the Alt instance", async () => {
    const out: AsyncIterable<E.Either<boolean, number | string>> = pipe(
      stream<number>([E.left("e"), E.right(1)]),
      AIE.altW(() => AIE.right<boolean, string>("x")),
    );
    expect(await AI.toArraySeq()(out)()).toStrictEqual([
      E.right("x"),
      E.right(1),
    ]);
    expect(
      await AI.toArraySeq()(
        AIE.Alt.alt(stream<number>([E.left("e")]), () => AIE.right(2)),
      )(),
    ).toStrictEqual([E.right(2)]);
  });

  test("orLeft maps each error through a Task", async () => {
    expect(
      await pipe(
        stream([E.right(1), E.left("abc")]),
        AIE.orLeft((e: string) => T.of(e.length)),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(1), E.left(3)]);
  });

  test("filterOrElse turns each failing Right into a Left", async () => {
    const out = await pipe(
      stream([E.right(1), E.right(-1), E.left("e")]),
      AIE.filterOrElse(
        (n: number) => n > 0,
        (n) => `not positive: ${String(n)}`,
      ),
      AI.toArraySeq(),
    )();

    expect(out).toStrictEqual([
      E.right(1),
      E.left("not positive: -1"),
      E.left("e"),
    ]);
  });

  test("filterOrElse with a refinement narrows, filterOrElseW widens", async () => {
    const isString = (x: string | number): x is string => typeof x === "string";
    const narrowed: AIE.AsyncIterableEither<string, string> = pipe(
      stream<string | number>([E.right("a"), E.right(1)]),
      AIE.filterOrElse(isString, () => "not a string"),
    );
    const widened: AIE.AsyncIterableEither<string | number, number> = pipe(
      stream<number>([E.right(1), E.right(-1)]),
      AIE.filterOrElseW(
        (n: number) => n > 0,
        (n) => n,
      ),
    );

    expect(await AI.toArraySeq()(narrowed)()).toStrictEqual([
      E.right("a"),
      E.left("not a string"),
    ]);
    expect(await AI.toArraySeq()(widened)()).toStrictEqual([
      E.right(1),
      E.left(-1),
    ]);
  });

  test("flatMapNullable, flatMapIO and flatMapIOEither", async () => {
    const source = () => stream([E.right(1), E.right(2), E.left("e")]);

    expect(
      await pipe(
        source(),
        AIE.flatMapNullable(
          (n: number) => (n === 1 ? n * 10 : null),
          (n) => `null for ${String(n)}`,
        ),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(10), E.left("null for 2"), E.left("e")]);
    expect(
      await pipe(
        source(),
        AIE.flatMapIO((n: number) => () => n * 10),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(10), E.right(20), E.left("e")]);
    expect(
      await pipe(
        source(),
        AIE.flatMapIOEither((n: number) =>
          n === 1 ? IOE.right(n * 10) : IOE.left(n),
        ),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(10), E.left(2), E.left("e")]);
  });
});

describe("AsyncIterableEither partition, compact and separate", () => {
  const stream = <A>(items: ReadonlyArray<E.Either<string, A>>) =>
    AI.fromIterable(items);

  test("partition sends each Left to both halves", async () => {
    const { left, right } = pipe(
      stream([E.right(1), E.left("e"), E.right(3)]),
      AIE.partition((n: number) => n > 2),
    );

    expect(await AI.toArraySeq()(left)()).toStrictEqual([
      E.right(1),
      E.left("e"),
    ]);
    expect(await AI.toArraySeq()(right)()).toStrictEqual([
      E.left("e"),
      E.right(3),
    ]);
  });

  test("partitionMap, partitionWithIndex, compact and separate", async () => {
    const mapped = pipe(
      stream([E.right(1), E.left("e"), E.right(2)]),
      AIE.partitionMap((n: number) =>
        n % 2 === 0 ? E.right(`${n}`) : E.left(n * 10),
      ),
    );
    expect(await AI.toArraySeq()(mapped.left)()).toStrictEqual([
      E.right(10),
      E.left("e"),
    ]);
    expect(await AI.toArraySeq()(mapped.right)()).toStrictEqual([
      E.left("e"),
      E.right("2"),
    ]);

    // the index counts the Left
    const indexed = pipe(
      stream([E.left("e"), E.right("a"), E.right("b")]),
      AIE.partitionWithIndex((i: number) => i === 2),
    );
    expect(await AI.toArraySeq()(indexed.right)()).toStrictEqual([
      E.left("e"),
      E.right("b"),
    ]);

    expect(
      await pipe(
        stream([E.right(O.some(1)), E.right(O.none), E.left("e")]),
        AIE.compact,
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(1), E.left("e")]);

    const separated = AIE.separate(
      stream<E.Either<number, string>>([
        E.right(E.left(1)),
        E.left("e"),
        E.right(E.right("a")),
      ]),
    );
    expect(await AI.toArraySeq()(separated.left)()).toStrictEqual([
      E.right(1),
      E.left("e"),
    ]);
    expect(await AI.toArraySeq()(separated.right)()).toStrictEqual([
      E.left("e"),
      E.right("a"),
    ]);
  });

  test("the Compactable, Filterable and FilterableWithIndex instances", async () => {
    expect(
      await AI.toArraySeq()(
        AIE.Filterable.filter(stream([E.right(1), E.right(2)]), (n) => n > 1),
      )(),
    ).toStrictEqual([E.right(2)]);
    expect(
      await AI.toArraySeq()(
        AIE.Filterable.partition(stream([E.right(1), E.left("e")]), () => true)
          .left,
      )(),
    ).toStrictEqual([E.left("e")]);
    expect(
      await AI.toArraySeq()(
        AIE.FilterableWithIndex.filterMapWithIndex(
          stream([E.right(1), E.right(2)]),
          (i, n) => (i === 0 ? O.none : O.some(n * 10)),
        ),
      )(),
    ).toStrictEqual([E.right(20)]);
    expect(
      await AI.toArraySeq()(
        AIE.Compactable.compact(stream([E.right(O.some(1)), E.right(O.none)])),
      )(),
    ).toStrictEqual([E.right(1)]);
  });
});

describe("fromIterableEither (MM-1193)", () => {
  test("reads an IterableEither element for element", async () => {
    expect(
      await pipe(
        [E.right(1), E.left("e"), E.right(2)],
        AIE.fromIterableEither,
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([E.right(1), E.left("e"), E.right(2)]);
  });
});
