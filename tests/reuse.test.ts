import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";
import * as I from "../lib/Iterable";

type Result = Iterable<number> | E.Either<unknown, Iterable<number>>;
type Collect = (values: Array<number>) => Promise<Result>;

function toArray(result: Result): Array<number> {
  if (Symbol.iterator in result) {
    return Array.from(result);
  }

  if (E.isLeft(result)) {
    throw new Error("expected Right");
  }

  return Array.from(result.right);
}

// Builds the folder once, the way a caller would hoist it into a constant.
// Sources are single-use, so every run gets a fresh one.
function hoisted<S>(
  from: (values: Array<number>) => S,
  folder: (source: S) => () => Promise<Result>,
): Collect {
  return (values) => folder(from(values))();
}

const folders: Array<[string, () => Collect]> = [
  ["AI.toArraySeq", () => hoisted(AI.fromIterable, AI.toArraySeq())],
  ["AI.toArrayPar", () => hoisted(AI.fromIterable, AI.toArrayPar(2))],
  ["AI.toIterableSeq", () => hoisted(AI.fromIterable, AI.toIterableSeq())],
  ["AI.toIterablePar", () => hoisted(AI.fromIterable, AI.toIterablePar(2))],
  ["AIE.toArraySeq", () => hoisted(AIE.fromIterable, AIE.toArraySeq())],
  ["AIE.toArrayPar", () => hoisted(AIE.fromIterable, AIE.toArrayPar(2))],
  ["AIE.toIterableSeq", () => hoisted(AIE.fromIterable, AIE.toIterableSeq())],
  ["AIE.toIterablePar", () => hoisted(AIE.fromIterable, AIE.toIterablePar(2))],
  ["AIO.toArraySeq", () => hoisted(AIO.fromIterable, AIO.toArraySeq())],
  ["AIO.toArrayPar", () => hoisted(AIO.fromIterable, AIO.toArrayPar(2))],
  ["AIO.toIterableSeq", () => hoisted(AIO.fromIterable, AIO.toIterableSeq())],
  ["AIO.toIterablePar", () => hoisted(AIO.fromIterable, AIO.toIterablePar(2))],
];

describe("a folder can be reused", () => {
  test.each(folders)("%s keeps earlier results intact", async (_, make) => {
    const collect = make();

    const a = await collect([1, 2]);
    const b = await collect([3, 4]);

    expect(toArray(a)).toStrictEqual([1, 2]);
    expect(toArray(b)).toStrictEqual([3, 4]);
  });

  test("rerunning a task does not mutate the first result", async () => {
    const task = pipe([1, 2], AI.fromIterable, AI.toArraySeq());

    const a = await task();
    const b = await task();

    expect(a).toStrictEqual([1, 2]);
    expect(b).not.toBe(a);
  });
});

describe("an Iterable can be iterated twice", () => {
  const unfoldTo3 = (n: number) =>
    n < 3 ? O.some([n, n + 1] as const) : O.none;
  const someEven = (n: number) => (n % 2 === 0 ? O.some(n) : O.none);

  const iterables: Array<[string, () => Iterable<unknown>]> = [
    [
      "makeByWithIndex",
      () => I.makeByWithIndex((i) => (i < 3 ? O.some(i) : O.none)),
    ],
    ["unfold", () => I.unfold(0, unfoldTo3)],
    ["fromIO", () => I.fromIO(() => 1)],
    ["of", () => I.of(1)],
    [
      "mapWithIndex",
      () =>
        pipe(
          [10, 20],
          I.mapWithIndex((i, a) => [i, a]),
        ),
    ],
    [
      "map",
      () =>
        pipe(
          [1, 2],
          I.map((a) => a * 2),
        ),
    ],
    [
      "ap",
      () =>
        pipe(
          [(a: number) => a + 1, (a: number) => a * 10],
          I.ap(I.unfold(1, unfoldTo3)),
        ),
    ],
    [
      "flatMap",
      () =>
        pipe(
          [1, 2],
          I.flatMap((a) => [a, a]),
        ),
    ],
    [
      "filterWithIndex",
      () =>
        pipe(
          [1, 2, 3, 4],
          I.filterWithIndex((i) => i < 2),
        ),
    ],
    [
      "filter",
      () =>
        pipe(
          [1, 2, 3, 4],
          I.filter((a) => a > 2),
        ),
    ],
    [
      "filterMapWithIndex",
      () =>
        pipe(
          [1, 2, 3, 4],
          I.filterMapWithIndex((i, a) => (i < 2 ? O.some(a * 10) : O.none)),
        ),
    ],
    ["filterMap", () => pipe([1, 2, 3, 4], I.filterMap(someEven))],
    ["compact", () => pipe([O.some(1), O.none, O.some(2)], I.compact)],
    ["rights", () => pipe([E.right(1), E.left("e"), E.right(2)], I.rights)],
    ["lefts", () => pipe([E.right(1), E.left("e"), E.right(2)], I.lefts)],
    ["uniq", () => pipe([1, 1, 2], I.uniq(N.Eq))],
    [
      "transform",
      () =>
        pipe(
          [1, 2, 3],
          I.transform(someEven, () => 0),
        ),
    ],
    [
      "tap",
      () =>
        pipe(
          [1, 2],
          I.tap((a) => [a]),
        ),
    ],
  ];

  test.each(iterables)("%s gives the same values twice", (_, make) => {
    const iterable = make();

    const first = [...iterable];
    const second = [...iterable];

    expect(first.length).toBeGreaterThan(0);
    expect(second).toStrictEqual(first);
  });
});
