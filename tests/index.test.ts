import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";
import * as AIR from "../lib/AsyncIterableReduce";
import * as root from "../lib/index";

describe("the root entry point (MM-1107)", () => {
  test("exports AsyncIterableReduce as a namespace, like every other module", () => {
    expect(root.AsyncIterableReduce.getAsyncIteratorNextTask).toBe(
      AIR.getAsyncIteratorNextTask,
    );
    expect(root.AsyncIterableReduce.reduceUntilWithIndexLimited).toBe(
      AIR.reduceUntilWithIndexLimited,
    );
  });
});

// 1.0.0 removed the names 0.6 had, rather than keep them as deprecated
// aliases: the *Limited folds are the *Par folds, and the flat reducer names
// live in AsyncIterableReduce.
describe("the 0.6 names are gone", () => {
  test("the root has no flat reducer names", () => {
    expect(Object.keys(root)).not.toContain("getAsyncIteratorNextTask");
    expect(Object.keys(root)).not.toContain("reduceUntilWithIndexLimited");
  });

  test("no module has the *Limited folds", () => {
    for (const module of [AI, AIE, AIO]) {
      expect(Object.keys(module)).not.toContain("toArrayLimited");
      expect(Object.keys(module)).not.toContain("toIterableLimited");
    }
  });
});
