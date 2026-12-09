import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import {
  delaysFor,
  drawFunction,
  hops,
  nativeSource,
  pullSource,
  values,
  withDeadline,
} from "./support";

// Property 3 of MM-1101: values cross the boundary with native async
// iterables intact, in both directions.
//
// Every property here fails today (MM-1094). The library's iterables yield one
// element per [Symbol.asyncIterator]() call so they can be pulled in
// parallel, and nothing converts at the boundary. Flip each to `test` as the
// adapters land.

async function collect<A>(iterable: AsyncIterable<A>): Promise<Array<A>> {
  const out: Array<A> = [];
  for await (const a of iterable) {
    out.push(a);
  }
  return out;
}

describe("native iterables (MM-1094)", () => {
  test.fails("for await reads every element of library output", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const source = pullSource(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(collect(pipe(source, AI.map(f))));

      expect(out).toStrictEqual(xs.map(f));
    }),
  );

  test.fails("toArraySeq reads every element of a native generator", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const source = nativeSource(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(pipe(source, AI.toArraySeq())());

      expect(out).toStrictEqual(xs);
    }),
  );

  test.fails(
    "fromAsyncGenerator reads every element of a native generator",
    () =>
      hegel.testAsync(async (tc) => {
        const xs = tc.draw(values, "xs");
        const generator = nativeSource(xs, delaysFor(tc, xs.length));

        const out = await withDeadline(
          pipe(
            AI.fromAsyncGenerator(() => generator as AsyncGenerator<number>),
            AI.toArraySeq(),
          )(),
        );

        expect(out).toStrictEqual(xs);
      }),
  );

  test.fails("AIE.tryCatch keeps a native generator's error", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const failAt = tc.draw(
        gs.integers({ minValue: 0, maxValue: xs.length }),
        "failAt",
      );
      async function* failing() {
        for (const [i, x] of xs.entries()) {
          if (i === failAt) {
            throw new Error(`failed at ${i}`);
          }
          await hops(1);
          yield x;
        }
        if (failAt === xs.length) {
          throw new Error(`failed at ${failAt}`);
        }
      }

      const out = await withDeadline(
        pipe(failing(), AIE.tryCatchToError(), AIE.toArraySeq())(),
      );

      expect(E.isLeft(out)).toBe(true);
    }),
  );
});
