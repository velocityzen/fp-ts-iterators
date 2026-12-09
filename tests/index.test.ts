/* eslint-disable @typescript-eslint/no-deprecated -- testing the deprecated aliases */
import { describe, expect, test } from "vitest";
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

  test("keeps the flat names as deprecated aliases", () => {
    expect(root.getAsyncIteratorNextTask).toBe(AIR.getAsyncIteratorNextTask);
    expect(root.reduceUntilWithIndexLimited).toBe(
      AIR.reduceUntilWithIndexLimited,
    );
  });
});
