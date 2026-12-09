import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import * as T from "fp-ts/Task";
import { identity, pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import { getAsyncIteratorNextTask } from "../../lib/AsyncIterableReduce";
import {
  Bag,
  ControlledSource,
  drawOrder,
  eagerSource,
  elements,
  hops,
  limitsFor,
  pullSource,
  sorted,
  values,
  withDeadline,
} from "./support";

// Property 6 of MM-1101: under any interleaving of concurrent pulls and any
// order in which the source answers them, a combinator delivers each expected
// value exactly once and then ends.

interface Pull {
  settled: boolean;
  value?: O.Option<number>;
  error?: unknown;
}

interface PullState {
  source: ControlledSource<number>;
  output: AsyncIterable<number>;
  expected: Array<number>;
  pulls: Array<Pull>;
  delivered: Array<number>;
}

const combinators = {
  map: {
    apply: AI.map((n: number) => n * 2),
    model: (xs: Array<number>) => xs.map((n) => n * 2),
  },
  filter: {
    apply: AI.filter((n: number) => n % 2 === 0),
    model: (xs: Array<number>) => xs.filter((n) => n % 2 === 0),
  },
  flatMap: {
    apply: AI.flatMap((n: number) =>
      pullSource(Array.from({ length: n % 3 }, (_, i) => n * 10 + i)),
    ),
    model: (xs: Array<number>) =>
      xs.flatMap((n) => Array.from({ length: n % 3 }, (_, i) => n * 10 + i)),
  },
  "flatMap, keeping order": {
    apply: AI.flatMap(
      (n: number) =>
        pullSource(Array.from({ length: n % 3 }, (_, i) => n * 10 + i)),
      { keepOrder: true },
    ),
    model: (xs: Array<number>) =>
      xs.flatMap((n) => Array.from({ length: n % 3 }, (_, i) => n * 10 + i)),
  },
  mapWithIndex: {
    apply: AI.mapWithIndex((i, n: number) => n * 100 + i),
    model: (xs: Array<number>) => xs.map((n, i) => n * 100 + i),
  },
  filterTaskWithIndex: {
    apply: AI.filterTaskWithIndex((i, n: number) => T.of((n + i) % 3 !== 0)),
    model: (xs: Array<number>) => xs.filter((n, i) => (n + i) % 3 !== 0),
  },
  flatMapTask: {
    apply: AI.flatMapTask((n: number) => T.of(n * 2)),
    model: (xs: Array<number>) => xs.map((n) => n * 2),
  },
  tapTask: {
    apply: AI.tapTask((n: number) => T.of(n)),
    model: (xs: Array<number>) => xs,
  },
  unfoldTask: {
    // each step reads one source element and emits its seed, so pulls that
    // overlap a step would emit a seed twice
    apply: (source: AsyncIterable<number>): AsyncIterable<number> => {
      const next = getAsyncIteratorNextTask(source);
      return AI.unfoldTask(0, (i: number) =>
        pipe(next, T.map(O.map((): readonly [number, number] => [i, i + 1]))),
      );
    },
    model: (xs: Array<number>) => xs.map((_, i) => i),
  },
  flatMapIterable: {
    apply: AI.flatMapIterable((n: number) =>
      Array.from({ length: n % 3 }, (_, i) => n * 10 + i),
    ),
    model: (xs: Array<number>) =>
      xs.flatMap((n) => Array.from({ length: n % 3 }, (_, i) => n * 10 + i)),
  },
};

function startPull(state: PullState): void {
  const pull: Pull = { settled: false };
  state.pulls.push(pull);

  getAsyncIteratorNextTask(state.output)().then(
    (value) => {
      pull.settled = true;
      pull.value = value;
      if (O.isSome(value)) {
        state.delivered.push(value.value);
      }
    },
    (error: unknown) => {
      pull.settled = true;
      pull.error = error;
    },
  );
}

// Answer everything and keep pulling until the most recent pull reports the
// end and nothing is left in flight.
async function drain(state: PullState): Promise<void> {
  for (let round = 0; round < 500; round++) {
    state.source.releaseAll();
    await hops(2);

    if (state.pulls.every((pull) => pull.settled)) {
      const last = state.pulls.at(-1);
      if (last?.value && O.isNone(last.value)) {
        return;
      }
      startPull(state);
    }
  }

  throw new Error("the output never reported its end");
}

const machine: hegel.stateful.StateMachine<PullState> = {
  rules: {
    pull: (_, state) => {
      startPull(state);
    },
    answerOnePull: async (tc, state) => {
      tc.assume(state.source.waiting.length > 0);
      const position = tc.draw(
        gs.integers({
          minValue: 0,
          maxValue: state.source.waiting.length - 1,
        }),
        "position",
      );
      state.source.release(position);
      await hops(1);
    },
    wait: async () => {
      await hops(2);
    },
  },
  invariants: {
    noErrors: (_, state) => {
      const failed = state.pulls.find((pull) => pull.error !== undefined);
      if (failed) {
        throw failed.error;
      }
    },
    deliversOnlyExpectedValues: (_, state) => {
      const remaining = [...state.expected];
      for (const value of state.delivered) {
        const index = remaining.indexOf(value);
        if (index === -1) {
          throw new Error(
            `delivered ${value}, which is unexpected or a duplicate`,
          );
        }
        remaining.splice(index, 1);
      }
    },
  },
};

function deliversEveryValueOnce(name: keyof typeof combinators) {
  return hegel.testAsync(async (tc) => {
    const count = tc.draw(
      gs.oneOf(
        gs.integers({ minValue: 0, maxValue: 6 }),
        gs.integers({ minValue: 7, maxValue: 20 }),
      ),
      "n",
    );
    const xs = Array.from({ length: count }, (_, i) => i + 1);
    const source = new ControlledSource(xs);
    // read the controlled source directly, through its iterators, or through
    // a library layer, whose pull function the combinator calls instead
    const throughLayer = tc.draw(gs.booleans(), "through a library layer");
    const { apply, model } = combinators[name];
    const state: PullState = {
      source,
      output: apply(throughLayer ? pipe(source, AI.map(identity)) : source),
      expected: model(xs),
      pulls: [],
      delivered: [],
    };

    const stepCount = tc.draw(gs.sampledFrom([10, 30, 100]), "steps");
    await hegel.stateful.runAsync(tc, machine, state, { stepCount });
    await withDeadline(drain(state), 2000);

    expect(sorted(state.delivered)).toStrictEqual(sorted(state.expected));
  });
}

describe("concurrent pulls", () => {
  // flatMap used to leave the second of two pulls outstanding at the end of
  // its output waiting for a later pull (MM-1113).
  test.each(Object.keys(combinators) as Array<keyof typeof combinators>)(
    "%s delivers every value exactly once",
    (name) => deliversEveryValueOnce(name),
  );

  test("toArrayPar collects every value, whatever order pulls finish in", () =>
    hegel.testAsync(async (tc) => {
      const count = tc.draw(
        gs.oneOf(
          gs.integers({ minValue: 0, maxValue: 6 }),
          gs.integers({ minValue: 7, maxValue: 40 }),
        ),
        "n",
      );
      const xs = tc.draw(
        gs.arrays(elements, { minSize: count, maxSize: count }),
        "xs",
      );
      const limit = tc.draw(limitsFor(count), "limit");
      const source = new ControlledSource(xs);

      let result: Array<number> | undefined;
      const fold = pipe(source, AI.toArrayPar(limit))().then((out) => {
        result = out;
      });

      for (let step = 0; result === undefined && step < 200; step++) {
        if (source.waiting.length > 0) {
          source.release(
            tc.draw(
              gs.integers({
                minValue: 0,
                maxValue: source.waiting.length - 1,
              }),
              "position",
            ),
          );
        }
        await hops(1);
      }

      // a large limit leaves more pulls than the drawn steps answer
      await withDeadline(
        (async () => {
          while (result === undefined) {
            source.releaseAll();
            await hops(1);
          }
        })(),
      );
      await withDeadline(fold);
      expect(sorted(result ?? [])).toStrictEqual(sorted(xs));
    }));
});

// MM-1104: the fold reducer defers starting the next pull, because some
// iterators resolve synchronously. These pin that down across a mix of
// immediate and delayed pulls, whatever the limit.
describe("folds over sources that answer immediately", () => {
  test("toArrayPar, foldMapPar and the AIE and AIO folds agree with Array", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const delays = tc.draw(
        gs.arrays(gs.integers({ minValue: 0, maxValue: 2 }), {
          minSize: xs.length,
          maxSize: xs.length,
        }),
        "delays",
      );
      const { keepOrder, view } = drawOrder(tc);

      expect(
        view(
          await withDeadline(
            AI.toArrayPar<number>(limit, { keepOrder })(
              eagerSource(xs, delays),
            )(),
          ),
        ),
      ).toStrictEqual(view(xs));
      expect(
        await withDeadline(
          AI.foldMapPar(Bag, limit)((n: number) => [n])(
            eagerSource(xs, delays),
          )(),
        ),
      ).toStrictEqual(sorted(xs));
      expect(
        pipe(
          await withDeadline(
            AIE.toArrayPar<never, number>(limit, { keepOrder })(
              eagerSource(
                xs.map((n) => E.right(n)),
                delays,
              ),
            )(),
          ),
          E.map(view),
        ),
      ).toStrictEqual(E.right(view(xs)));
      expect(
        view(
          await withDeadline(
            AIO.toArrayPar<number>(limit, { keepOrder })(
              eagerSource(
                xs.map((n) => O.some(n)),
                delays,
              ),
            )(),
          ),
        ),
      ).toStrictEqual(view(xs));
    }));
});
