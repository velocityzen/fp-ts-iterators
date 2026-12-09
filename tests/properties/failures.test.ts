import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import {
  delaysFor,
  drawFunction,
  drawOrder,
  drawSource,
  elements,
  failingSource,
  hops,
  limitsFor,
  sameValueZero,
  values,
  withDeadline,
} from "./support";

// Errors take the same paths as values: through every combinator, under any
// limit, from any source shape. A function that throws, or a task that
// rejects, makes the fold reject with that error as its cause; it never
// hangs and never resolves. Errors caught with tryCatch arrive in the place
// of the element they replace.

type Boom = (n: number) => void;

const combinators: Record<
  string,
  (boom: Boom) => (fa: AsyncIterable<number>) => AsyncIterable<unknown>
> = {
  map: (boom) =>
    AI.map((n: number) => {
      boom(n);
      return n;
    }),
  mapWithIndex: (boom) =>
    AI.mapWithIndex((_i, n: number) => {
      boom(n);
      return n;
    }),
  filter: (boom) =>
    AI.filter((n: number) => {
      boom(n);
      return true;
    }),
  filterMap: (boom) =>
    AI.filterMap((n: number) => {
      boom(n);
      return O.some(n);
    }),
  uniqBy: (boom) =>
    AI.uniqBy((n: number) => {
      boom(n);
      return n;
    }),
  flatMap: (boom) =>
    AI.flatMap((n: number) => {
      boom(n);
      return AI.of(n);
    }),
  "flatMap, keeping order": (boom) =>
    AI.flatMap(
      (n: number) => {
        boom(n);
        return AI.of(n);
      },
      { keepOrder: true },
    ),
  flatMapIterable: (boom) =>
    AI.flatMapIterable((n: number) => {
      boom(n);
      return [n];
    }),
  "flatMapTask, throwing when called": (boom) =>
    AI.flatMapTask((n: number) => {
      boom(n);
      return () => Promise.resolve(n);
    }),
  "flatMapTask, rejecting later": (boom) =>
    AI.flatMapTask((n: number) => async () => {
      await hops(1);
      boom(n);
      return n;
    }),
  tapTask: (boom) =>
    AI.tapTask((n: number) => async () => {
      await Promise.resolve();
      boom(n);
    }),
};

describe("a function that throws (MM-1169)", () => {
  test.each(Object.keys(combinators))(
    "%s: the fold rejects with the error as its cause",
    (name) =>
      hegel.testAsync(async (tc) => {
        const xs = tc.draw(values, "xs");
        // the poisoned element: every element with its value throws
        const at =
          xs.length === 0
            ? -1
            : tc.draw(
                gs.integers({ minValue: 0, maxValue: xs.length - 1 }),
                "poisoned element",
              );
        const poison = xs[at];
        const error = new Error("boom");
        const boom: Boom = (n) => {
          if (at !== -1 && sameValueZero(n, poison)) {
            throw error;
          }
        };
        const limit = tc.draw(limitsFor(xs.length), "limit");
        const source = drawSource(tc, xs);

        const outcome = await withDeadline(
          pipe(source, combinators[name](boom), AI.toArrayPar(limit))().then(
            (out) => ({ resolved: out }),
            (rejected: unknown) => ({ rejected }),
          ),
        );

        if (at === -1) {
          expect(outcome).toStrictEqual({ resolved: [] });
        } else {
          expect(outcome).toHaveProperty("rejected");
          const { rejected } = outcome as { rejected: Error };
          expect(rejected).toBeInstanceOf(Error);
          expect(rejected.cause).toBe(error);
        }
      }),
  );
});

describe("a source that fails part-way (MM-1169)", () => {
  // Pull i of a failing source either fails or reads element i, so a failure
  // takes the place of the element it replaces, and pulls after it go on.
  function expected<A, B>(
    items: ReadonlyArray<A>,
    failAt: ReadonlySet<number>,
    right: (a: A) => B,
  ): Array<E.Either<string, B>> {
    const out: Array<E.Either<string, B>> = [];
    for (let i = 0; ; i++) {
      if (failAt.has(i)) {
        out.push(E.left(`failed at ${i}`));
      } else if (i < items.length) {
        out.push(E.right(right(items[i])));
      } else {
        return out;
      }
    }
  }

  function drawFailures(tc: hegel.TestCase, length: number): Set<number> {
    // policy: no failures, a few, or every pull; the end pull can fail too
    const rate = tc.draw(gs.sampledFrom([0, 0.2, 1]), "failure rate");
    const flags = tc.draw(
      gs.arrays(gs.weightedBooleans(rate), {
        minSize: length + 1,
        maxSize: length + 1,
      }),
      "fails",
    );
    return new Set(flags.flatMap((fails, i) => (fails ? [i] : [])));
  }

  test("AIE.tryCatch gives a Left in place of each failed pull, through a map, in order and under toArrayPar", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const failAt = drawFailures(tc, xs.length);
      const f = drawFunction(tc);
      const delays = delaysFor(tc, xs.length + 1);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const caught = (fa: AsyncIterable<number>) =>
        pipe(
          fa,
          AI.map(f),
          AIE.tryCatch((e) => (e as Error).message),
        );

      expect(
        await withDeadline(
          pipe(failingSource(xs, failAt, delays), caught, AI.toArraySeq())(),
        ),
      ).toStrictEqual(expected(xs, failAt, f));
      expect(
        view(
          await withDeadline(
            pipe(
              failingSource(xs, failAt, delays),
              caught,
              AI.toArrayPar(limit, { keepOrder }),
            )(),
          ),
        ),
      ).toStrictEqual(view(expected(xs, failAt, f)));
    }));

  test("AIO.tryCatch gives a None in place of each failed pull", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const failAt = drawFailures(tc, xs.length);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder, view } = drawOrder(tc);

      const out = await withDeadline(
        pipe(
          failingSource(xs, failAt, delaysFor(tc, xs.length + 1)),
          AIO.tryCatch,
          AI.toArrayPar(limit, { keepOrder }),
        )(),
      );

      expect(view(out)).toStrictEqual(
        view(expected(xs, failAt, (x) => x).map(O.fromEither)),
      );
    }));

  test("without tryCatch, the fold rejects with a failure it reached as its cause", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const failAt = drawFailures(tc, xs.length);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder, view } = drawOrder(tc);

      const outcome = await withDeadline(
        pipe(
          failingSource(xs, failAt, delaysFor(tc, xs.length + 1)),
          AI.toArrayPar(limit, { keepOrder }),
        )().then(
          (out) => ({ resolved: view(out) }),
          (rejected: unknown) => ({ rejected }),
        ),
      );

      // a failure after the end pull is never reached
      const reached = [...failAt].filter((i) => i <= xs.length);
      if (reached.length === 0) {
        expect(outcome).toStrictEqual({ resolved: view(xs) });
      } else {
        expect(outcome).toHaveProperty("rejected");
        const { rejected } = outcome as { rejected: Error };
        expect(rejected.cause).toBeInstanceOf(Error);
        expect(reached.map((i) => `failed at ${i}`)).toContain(
          (rejected.cause as Error).message,
        );
      }
    }));
});

describe("values JavaScript treats specially (MM-1169)", () => {
  // folds fill slots by index and drop the gaps a parallel end leaves, so
  // undefined must survive as a value rather than look like a gap
  test("folds keep every value, undefined and null included, whatever the limit and source", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(
        gs.oneOf(
          gs.arrays(gs.oneOf(elements, gs.just(undefined), gs.just(null)), {
            maxSize: 8,
          }),
          gs.arrays(gs.oneOf(elements, gs.just(undefined), gs.just(null)), {
            minSize: 9,
            maxSize: 100,
          }),
        ),
        "xs",
      );
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder, view } = drawOrder(tc);

      expect(
        view(
          await withDeadline(
            AI.toArrayPar(limit, { keepOrder })(drawSource(tc, xs))(),
          ),
        ),
      ).toStrictEqual(view(xs));
      expect(
        await withDeadline(
          pipe(
            drawSource(tc, xs, "second source"),
            AI.map((x) => x),
            AI.toArraySeq(),
          )(),
        ),
      ).toStrictEqual(xs);
    }));
});
