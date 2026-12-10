import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";
import { reduceUntilWithIndexLimited } from "../lib/AsyncIterableReduce";

const invalidLimits = [0, -1, 1.5, NaN, Infinity, -Infinity];

const folders: Array<[string, (limit: number) => unknown]> = [
  ["AI.toArrayPar", (limit) => AI.toArrayPar(limit)],
  // eslint-disable-next-line @typescript-eslint/no-deprecated -- the deprecated alias must still check its limit
  ["AI.toArrayLimited", (limit) => AI.toArrayLimited(limit)],
  ["AI.toIterablePar", (limit) => AI.toIterablePar(limit)],
  ["AIE.toArrayPar", (limit) => AIE.toArrayPar(limit)],
  ["AIE.toIterablePar", (limit) => AIE.toIterablePar(limit)],
  ["AIO.toArrayPar", (limit) => AIO.toArrayPar(limit)],
  ["AIO.toIterablePar", (limit) => AIO.toIterablePar(limit)],
  [
    "AI.foldMapPar",
    (limit) =>
      pipe(
        [1],
        AI.fromIterable,
        AI.foldMapPar(N.MonoidSum, limit)((a: number) => a),
      ),
  ],
  ["AI.reducePar", (limit) => AI.reducePar(0, (b: number) => b, limit)],
  [
    "AI.reduceWithIndexPar",
    (limit) => AI.reduceWithIndexPar(0, (_, b: number) => b, limit),
  ],
  [
    "AI.foldMapWithIndexPar",
    (limit) => AI.foldMapWithIndexPar(N.MonoidSum, limit)((_, a: number) => a),
  ],
  ["AIE.reducePar", (limit) => AIE.reducePar(0, (b: number) => b, limit)],
  [
    "AIE.foldMapPar",
    (limit) => AIE.foldMapPar(N.MonoidSum, limit)((a: number) => a),
  ],
  ["AIO.reducePar", (limit) => AIO.reducePar(0, (b: number) => b, limit)],
  [
    "AIO.foldMapPar",
    (limit) => AIO.foldMapPar(N.MonoidSum, limit)((a: number) => a),
  ],
  ["AI.findFirstPar", (limit) => AI.findFirstPar(() => true, limit)],
  ["AI.findFirstMapPar", (limit) => AI.findFirstMapPar(O.some, limit)],
  ["AI.somePar", (limit) => AI.somePar(() => true, limit)],
  ["AI.everyPar", (limit) => AI.everyPar(() => true, limit)],
  [
    "reduceUntilWithIndexLimited",
    (limit) =>
      reduceUntilWithIndexLimited(
        limit,
        () => true,
        0,
        (_, b) => b,
      ),
  ],
];

describe("an invalid limit is rejected up front", () => {
  describe.each(folders)("%s", (_, make) => {
    test.each(invalidLimits)("limit %s throws a RangeError", (limit) => {
      expect(() => make(limit)).toThrow(RangeError);
    });
  });
});

describe("valid limits still work", () => {
  test.each([1, 2, 3, 10, 100])("AI.toArrayPar(%s)", async (limit) => {
    const values = await pipe(
      [1, 2, 3, 4, 5],
      AI.fromIterable,
      AI.toArrayPar(limit),
    )();

    expect(values).toStrictEqual([1, 2, 3, 4, 5]);
  });

  test.each([1, 3, 100])("AIE.toArrayPar(%s)", async (limit) => {
    const values = await pipe(
      [1, 2, 3],
      AIE.fromIterable,
      AIE.toArrayPar(limit),
    )();

    expect(values).toStrictEqual(E.right([1, 2, 3]));
  });
});

// MM-1170: folds used to start `limit` pulls at once, so a huge limit hung
// even on a tiny source.
describe("large limits", () => {
  // a source whose pulls never answer, counting the pulls started
  function stalled() {
    const stats = { pulls: 0 };
    const source = AI.makeByTask<number>(() => () => {
      stats.pulls++;
      return new Promise<never>(() => undefined);
    });
    return { source, stats };
  }

  test.each([1, 64, 256])(
    "a limit up to 256 starts every pull at once (%s)",
    async (limit) => {
      const { source, stats } = stalled();
      void AI.toArrayPar(limit)(source)();
      // the fold starts on a later job; no pull ever answers, so no more start
      await new Promise((resolve) => setImmediate(resolve));

      expect(stats.pulls).toBe(limit);
    },
  );

  test.each([257, 10_000, Number.MAX_SAFE_INTEGER])(
    "a larger limit starts 256 pulls, then ramps up (%s)",
    async (limit) => {
      const { source, stats } = stalled();
      void AI.toArrayPar(limit)(source)();
      // the fold starts on a later job; no pull ever answers, so no more start
      await new Promise((resolve) => setImmediate(resolve));

      expect(stats.pulls).toBe(256);
    },
  );

  test("Number.MAX_SAFE_INTEGER over a short source returns at once", async () => {
    let pulls = 0;
    const source = AI.makeByWithIndex((i) => {
      pulls++;
      return i < 3 ? O.some(i) : O.none;
    });

    expect(
      await AI.toArrayPar<number>(Number.MAX_SAFE_INTEGER)(source)(),
    ).toStrictEqual([0, 1, 2]);
    expect(pulls).toBeLessThanOrEqual(256 + 2 * 3);
  });

  test("a slow source still reaches the limit", async () => {
    let inFlight = 0;
    let peak = 0;
    const source = AI.makeByTaskWithIndex((i) => async () => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight--;
      return i < 3000 ? O.some(i) : O.none;
    });

    const values = await AI.toArrayPar<number>(1000)(source)();

    expect(values).toHaveLength(3000);
    expect(peak).toBe(1000);
  });
});
