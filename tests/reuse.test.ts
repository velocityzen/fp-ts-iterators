import * as E from "fp-ts/Either";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";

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
