import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { pipe } from "fp-ts/function";
import { expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import { delaysFor, pullSource, sorted, values, withDeadline } from "./support";

// Property 5 of MM-1101: any limit either is rejected up front with a
// RangeError, or is a positive integer and the fold collects every element.

const anyLimit = gs.oneOf(
  gs.integers({ minValue: -3, maxValue: 12 }),
  gs.sampledFrom([NaN, Infinity, -Infinity, 0.5, 1.5, 2 ** 53]),
);

test("a parallel fold rejects a bad limit or collects every element", () =>
  hegel.testAsync(async (tc) => {
    const limit = tc.draw(anyLimit, "limit");
    const xs = tc.draw(values, "xs");
    const valid = Number.isSafeInteger(limit) && limit >= 1;

    if (!valid) {
      expect(() => AI.toArrayPar(limit)).toThrow(RangeError);
      return;
    }

    const source = pullSource(xs, delaysFor(tc, xs.length));
    const out = await withDeadline(pipe(source, AI.toArrayPar(limit))());

    expect(sorted(out)).toStrictEqual(sorted(xs));
  }));
