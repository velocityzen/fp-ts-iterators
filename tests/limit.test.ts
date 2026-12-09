import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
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
