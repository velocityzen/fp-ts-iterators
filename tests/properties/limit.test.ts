import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { pipe } from "fp-ts/function";
import { expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as O from "fp-ts/Option";
import {
  delaysFor,
  drawOrder,
  drawSource,
  hops,
  limitsFor,
  sorted,
  values,
  withDeadline,
} from "./support";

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

    const source = drawSource(tc, xs);
    const out = await withDeadline(pipe(source, AI.toArrayPar(limit))());

    expect(sorted(out)).toStrictEqual(sorted(xs));
  }));

// MM-1170: whatever the limit, a fold starts at most 256 pulls at once and at
// most two more for each value a pull brings, so a short source is never
// pulled anywhere near a huge limit's count. A limit up to 256 starts every
// pull at once.
test("a parallel fold's pulls are bounded by the source, not the limit", () =>
  hegel.testAsync(async (tc) => {
    const xs = tc.draw(values, "xs");
    const limit = tc.draw(limitsFor(xs.length), "limit");
    const { keepOrder, view } = drawOrder(tc);
    const delays = delaysFor(tc, xs.length + 1);
    let pulls = 0;
    // the pulls started when the first answer comes: the fold starts more
    // only after it sees an answer
    let startedAtOnce: number | undefined;
    const source = AI.makeByTaskWithIndex((i) => {
      pulls++;
      return async () => {
        await hops(delays[i] ?? 0);
        startedAtOnce ??= pulls;
        return i < xs.length ? O.some(xs[i]) : O.none;
      };
    });

    const out = await withDeadline(
      pipe(source, AI.toArrayPar(limit, { keepOrder }))(),
    );

    expect(view(out)).toStrictEqual(view(xs));
    expect(startedAtOnce).toBe(Math.min(limit, 256));
    expect(pulls).toBeLessThanOrEqual(Math.min(limit, 256) + 2 * xs.length);
    expect(pulls).toBeGreaterThanOrEqual(xs.length + 1);
  }));
