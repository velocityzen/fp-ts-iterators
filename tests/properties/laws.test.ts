import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import { flow, identity, pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import {
  drawExpansion,
  drawFunction,
  limits,
  nonEmptyValues,
  pullSource,
  sorted,
  values,
  withDeadline,
} from "./support";

// Property 4 of MM-1101: the AsyncIterable instances obey the type-class
// laws, comparing both sides with toArraySeq. Sources are single-use, so each
// side builds its own.
//
// Until MM-1111 is fixed (flatMap never settles on an empty source), the
// flatMap laws draw non-empty sources and expansions of at least one element.

const run = <A>(fa: AsyncIterable<A>) => withDeadline(AI.toArraySeq<A>()(fa)());

function drawNonEmptyExpansion(tc: hegel.TestCase, label: string) {
  const g = drawExpansion(tc, label);
  return (n: number) => {
    const out = g(n);
    return out.length > 0 ? out : [n];
  };
}

describe("Functor", () => {
  test("identity", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");

      expect(await run(pipe(pullSource(xs), AI.map(identity)))).toStrictEqual(
        await run(pullSource(xs)),
      );
    }));

  test("composition", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");

      expect(await run(pipe(pullSource(xs), AI.map(flow(f, g))))).toStrictEqual(
        await run(pipe(pullSource(xs), AI.map(f), AI.map(g))),
      );
    }));
});

describe("Monad", () => {
  test("left identity", () =>
    hegel.testAsync(async (tc) => {
      const a = tc.draw(gs.integers({ minValue: -20, maxValue: 20 }), "a");
      const g = drawExpansion(tc);
      const f = (n: number) => pullSource(g(n));

      expect(await run(pipe(AI.of(a), AI.flatMap(f)))).toStrictEqual(
        await run(f(a)),
      );
    }));

  test("right identity", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(nonEmptyValues, "xs");

      expect(
        await run(
          pipe(
            pullSource(xs),
            AI.flatMap((n: number) => AI.of(n)),
          ),
        ),
      ).toStrictEqual(await run(pullSource(xs)));
    }));

  test("associativity", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(nonEmptyValues, "xs");
      const fx = drawNonEmptyExpansion(tc, "f");
      const gx = drawExpansion(tc, "g");
      const f = (n: number) => pullSource(fx(n));
      const g = (n: number) => pullSource(gx(n));

      expect(
        await run(pipe(pullSource(xs), AI.flatMap(f), AI.flatMap(g))),
      ).toStrictEqual(
        await run(
          pipe(
            pullSource(xs),
            AI.flatMap((n: number) => pipe(f(n), AI.flatMap(g))),
          ),
        ),
      );
    }));
});

describe("Apply", () => {
  const drawFunctions = (tc: hegel.TestCase) => {
    const count = tc.draw(gs.integers({ minValue: 1, maxValue: 3 }), "fs");
    return Array.from({ length: count }, (_, i) => (n: number) => n * 10 + i);
  };

  test("ap applies every function to every value, ignoring order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const fs = drawFunctions(tc);

      const out = await run(pipe(pullSource(fs), AI.ap(pullSource(xs))));

      expect(sorted(out)).toStrictEqual(sorted(fs.flatMap((f) => xs.map(f))));
    }));

  // MM-1102: ap keeps `i`, `a` and `justStarted` in shared closure state, so
  // concurrent pulls race. Shrunk counterexample: no values, one function,
  // limit 2 gives [NaN]: the second pull applies the function to an `a` that
  // was never set. Flip to `test` when ap drops the shared state.
  test.fails("ap under toArrayPar, ignoring order (MM-1102)", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const fs = drawFunctions(tc);
      const limit = tc.draw(limits, "limit");

      const out = await withDeadline(
        pipe(pullSource(fs), AI.ap(pullSource(xs)), AI.toArrayPar(limit))(),
      );

      expect(sorted(out)).toStrictEqual(sorted(fs.flatMap((f) => xs.map(f))));
    }),
  );

  // MM-1102: ap applies "for each value, each function"; fp-ts, Array.ap and
  // this library's Iterable.ap apply "for each function, each value", which is
  // what flatMap gives. Flip to `test` when MM-1102 is fixed.
  test.fails("ap agrees with flatMap (MM-1102)", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(nonEmptyValues, "xs");
      const fs = drawFunctions(tc);

      expect(
        await run(pipe(pullSource(fs), AI.ap(pullSource(xs)))),
      ).toStrictEqual(
        await run(
          pipe(
            pullSource(fs),
            AI.flatMap((f: (n: number) => number) =>
              pipe(pullSource(xs), AI.map(f)),
            ),
          ),
        ),
      );
    }),
  );

  // MM-1112: ap with no functions rejects instead of giving an empty result.
  test.fails("ap with no functions gives nothing (MM-1112)", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");

      expect(
        await run(
          pipe(pullSource<(n: number) => number>([]), AI.ap(pullSource(xs))),
        ),
      ).toStrictEqual([]);
    }),
  );
});
