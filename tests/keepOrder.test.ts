import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import * as S from "fp-ts/string";
import * as T from "fp-ts/Task";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";

// MM-1177: the parallel sinks keep source order only with `keepOrder: true`.
// Without it, values come as their pulls finish.

// element i finishes after (n - i) * 10 ms, so later elements finish first
function laterFirst<A>(items: ReadonlyArray<A>): AsyncIterable<A> {
  return pipe(
    AI.fromIterable(items.map((a, i) => [i, a] as const)),
    AI.flatMapTask(([i, a]) => T.delay((items.length - i) * 10)(T.of(a))),
  );
}

describe("AsyncIterable", () => {
  test("toArrayPar: as pulls finish by default, in order when asked", async () => {
    expect(await AI.toArrayPar(3)(laterFirst([1, 2, 3]))()).toStrictEqual([
      3, 2, 1,
    ]);
    expect(
      await AI.toArrayPar(3, { keepOrder: true })(laterFirst([1, 2, 3]))(),
    ).toStrictEqual([1, 2, 3]);
  });

  test("toIterablePar takes keepOrder too", async () => {
    expect([
      ...(await AI.toIterablePar(3)(laterFirst([1, 2, 3]))()),
    ]).toStrictEqual([3, 2, 1]);
    expect([
      ...(await AI.toIterablePar(3, { keepOrder: true })(
        laterFirst([1, 2, 3]),
      )()),
    ]).toStrictEqual([1, 2, 3]);
  });

  test("the sequential folds keep order without being asked", async () => {
    expect(await AI.toArraySeq()(laterFirst([1, 2, 3]))()).toStrictEqual([
      1, 2, 3,
    ]);
    expect(
      await AI.foldMapSeq(S.Monoid)((s: string) => s)(
        laterFirst(["a", "b", "c"]),
      )(),
    ).toBe("abc");
  });

  test("foldMapPar combines in source order when asked, for any monoid", async () => {
    const fold = (keepOrder?: boolean) =>
      AI.foldMapPar(S.Monoid, 3, { keepOrder })((s: string) => s)(
        laterFirst(["a", "b", "c"]),
      )();

    expect(await fold()).toBe("cba");
    expect(await fold(true)).toBe("abc");
  });

  test("foldMapWithIndexPar sees each value with its pull's index", async () => {
    const fold = (keepOrder?: boolean) =>
      AI.foldMapWithIndexPar(S.Monoid, 3, { keepOrder })(
        (i, s: string) => `${String(i)}${s}`,
      )(laterFirst(["a", "b", "c"]))();

    expect(await fold()).toBe("2c1b0a");
    expect(await fold(true)).toBe("0a1b2c");
  });

  test("foldMapPar with keepOrder folds what came after a gap", async () => {
    // filter under parallel pulls: a pull that finds the end can start
    // before a pull that still finds a value, which leaves a gap
    const out = await pipe(
      laterFirst(["a", "b", "c", "d", "e"]),
      AI.filter((s) => s !== "b" && s !== "d"),
      AI.foldMapPar(S.Monoid, 5, { keepOrder: true })((s: string) => s),
    )();

    expect(out).toBe("ace");
  });

  test("keepOrder: false is the default", async () => {
    expect(
      await AI.toArrayPar(3, { keepOrder: false })(laterFirst([1, 2, 3]))(),
    ).toStrictEqual([3, 2, 1]);
    expect(await AI.toArrayPar(3, {})(laterFirst([1, 2, 3]))()).toStrictEqual([
      3, 2, 1,
    ]);
  });
});

describe("AsyncIterableEither", () => {
  // the Left at position 0 finishes last
  const source = () =>
    laterFirst<E.Either<string, number>>([
      E.left("first"),
      E.right(1),
      E.left("third"),
    ]);

  test("toArrayPar stops at the first Left to arrive by default", async () => {
    expect(await AIE.toArrayPar(3)(source())()).toStrictEqual(E.left("third"));
  });

  test("toArrayPar stops at the first Left in source order when asked", async () => {
    expect(
      await AIE.toArrayPar(3, { keepOrder: true })(source())(),
    ).toStrictEqual(E.left("first"));
    expect(
      await AIE.toArrayPar(3, { keepOrder: true })(
        laterFirst([E.right(1), E.right(2), E.right(3)]),
      )(),
    ).toStrictEqual(E.right([1, 2, 3]));
  });

  test("toIterablePar takes keepOrder too", async () => {
    expect(
      await AIE.toIterablePar(3, { keepOrder: true })(source())(),
    ).toStrictEqual(E.left("first"));
    expect(
      pipe(
        await AIE.toIterablePar(3)(
          laterFirst([E.right(1), E.right(2), E.right(3)]),
        )(),
        E.map((values) => [...values]),
      ),
    ).toStrictEqual(E.right([3, 2, 1]));
  });
});

describe("AsyncIterableOption", () => {
  // the None at position 1 finishes before the Some at position 0
  const source = () => laterFirst([O.some(1), O.none, O.some(3)]);

  test("toArrayPar stops at the first None to arrive by default", async () => {
    // the Some at position 2 finishes first, then the None stops the fold
    expect(await AIO.toArrayPar(3)(source())()).toStrictEqual([3]);
  });

  test("toArrayPar keeps what came before the first None in order when asked", async () => {
    expect(
      await AIO.toArrayPar(3, { keepOrder: true })(source())(),
    ).toStrictEqual([1]);
    expect([
      ...(await AIO.toIterablePar(3, { keepOrder: true })(source())()),
    ]).toStrictEqual([1]);
  });
});

/* eslint-disable @typescript-eslint/no-deprecated -- testing the deprecated aliases */
describe("the deprecated *Limited folds pass keepOrder on", () => {
  test.each([
    [
      "AI.toArrayLimited",
      (keepOrder: boolean) =>
        AI.toArrayLimited<number>(3, { keepOrder })(laterFirst([1, 2, 3]))(),
    ],
    [
      "AI.toIterableLimited",
      async (keepOrder: boolean) => [
        ...(await AI.toIterableLimited<number>(3, { keepOrder })(
          laterFirst([1, 2, 3]),
        )()),
      ],
    ],
    [
      "AIO.toArrayLimited",
      (keepOrder: boolean) =>
        AIO.toArrayLimited<number>(3, { keepOrder })(
          laterFirst([O.some(1), O.some(2), O.some(3)]),
        )(),
    ],
    [
      "AIE.toArrayLimited",
      async (keepOrder: boolean) =>
        pipe(
          await AIE.toArrayLimited<never, number>(3, { keepOrder })(
            laterFirst([E.right(1), E.right(2), E.right(3)]),
          )(),
          E.getOrElse((): Array<number> => []),
        ),
    ],
  ] as const)("%s", async (_, run) => {
    expect(await run(false)).toStrictEqual([3, 2, 1]);
    expect(await run(true)).toStrictEqual([1, 2, 3]);
  });
});
/* eslint-enable @typescript-eslint/no-deprecated */
