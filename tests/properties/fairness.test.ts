import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import { expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import * as AIR from "../../lib/AsyncIterableReduce";
import { YIELD_EVERY } from "../../lib/internalReduce";
import { hops, sorted, withDeadline } from "./support";

// MM-1285: a parallel fold gives the event loop a turn every YIELD_EVERY
// finished pulls, so a pull waiting on a macrotask finishes while the others
// answer in microtasks. Before, such a pull never finished: a fold that stops
// early hung on an endless source, and timers elsewhere never fired.

// Limits above 1: a fold with one pull in flight can't starve itself. The
// menu has the ramp's edges (MM-1170) and limits that rival YIELD_EVERY.
const parallelLimits = gs.oneOf(
  gs.integers({ minValue: 2, maxValue: 8 }),
  gs.integers({ minValue: 9, maxValue: 300 }),
  gs.sampledFrom([255, 256, 257, 1000, 5000]),
);

/**
 * 0, 1, 2, … ending before `cap`, counting its reads. Element `at` takes
 * `slowHops` macrotask hops; the others answer in microtasks.
 */
function slowSource<A>(
  at: number,
  slowHops: number,
  cap: number,
  value: (i: number) => A,
) {
  const read = { count: 0 };
  const source = AI.makeByTaskWithIndex((i) => async () => {
    read.count++;
    if (i === at) {
      await hops(slowHops);
    }
    return i < cap ? O.some(value(i)) : O.none;
  });
  return { source, read };
}

type From = <A>(value: (i: number) => A) => AsyncIterable<A>;

/** a fold that the slow element at `at` stops, and the answer that gives */
type Stopping = (
  limit: number,
  at: number,
  from: From,
) => { answer: Promise<unknown>; expected: unknown };

const leftAt =
  (at: number) =>
  (i: number): E.Either<string, number> =>
    i === at ? E.left("slow") : E.right(i);

const noneAt =
  (at: number) =>
  (i: number): O.Option<number> =>
    i === at ? O.none : O.some(i);

const stopping: Record<string, Stopping> = {
  somePar: (limit, at, from) => ({
    answer: AI.somePar((n: number) => n === at, limit)(from((i) => i))(),
    expected: true,
  }),
  everyPar: (limit, at, from) => ({
    answer: AI.everyPar((n: number) => n !== at, limit)(from((i) => i))(),
    expected: false,
  }),
  findFirstPar: (limit, at, from) => ({
    answer: AI.findFirstPar((n: number) => n === at, limit)(from((i) => i))(),
    expected: O.some(at),
  }),
  findFirstMapPar: (limit, at, from) => ({
    answer: AI.findFirstMapPar(
      (n: number) => (n === at ? O.some(`#${n}`) : O.none),
      limit,
    )(from((i) => i))(),
    expected: O.some(`#${at}`),
  }),
  "AsyncIterableEither.toArrayPar": (limit, at, from) => ({
    answer: AIE.toArrayPar(limit)(from(leftAt(at)))(),
    expected: E.left("slow"),
  }),
  "AsyncIterableEither.toArrayPar, keepOrder": (limit, at, from) => ({
    answer: AIE.toArrayPar(limit, { keepOrder: true })(from(leftAt(at)))(),
    expected: E.left("slow"),
  }),
  "AsyncIterableEither.reducePar": (limit, at, from) => ({
    answer: AIE.reducePar(0, N.MonoidSum.concat, limit)(from(leftAt(at)))(),
    expected: E.left("slow"),
  }),
  "AsyncIterableEither.foldMapPar, keepOrder": (limit, at, from) => ({
    answer: AIE.foldMapPar(N.MonoidSum, limit, { keepOrder: true })(
      (n: number) => n,
    )(from(leftAt(at)))(),
    expected: E.left("slow"),
  }),
  "AsyncIterableOption.toArrayPar, keepOrder": (limit, at, from) => ({
    answer: AIO.toArrayPar(limit, { keepOrder: true })(from(noneAt(at)))(),
    expected: Array.from({ length: at }, (_, i) => i),
  }),
  "AsyncIterableOption.reducePar, keepOrder": (limit, at, from) => ({
    answer: AIO.reducePar(0, N.MonoidSum.concat, limit, { keepOrder: true })(
      from(noneAt(at)),
    )(),
    expected: Array.from({ length: at }, (_, i) => i).reduce(
      (sum, n) => sum + n,
      0,
    ),
  }),
  "AsyncIterableReduce.reduceUntilWithIndexLimited": (limit, at, from) => ({
    answer: AIR.reduceUntilWithIndexLimited(
      limit,
      (n: number) => n !== at,
      false,
      (_, seen, n) => seen || n === at,
    )(from((i) => i))(),
    expected: true,
  }),
};

test("an early-stopping parallel fold answers from a slow element among fast ones", () =>
  hegel.testAsync(async (tc) => {
    const name = tc.draw(gs.sampledFrom(Object.keys(stopping)), "fold");
    const limit = tc.draw(parallelLimits, "limit");
    const at = tc.draw(
      gs.oneOf(
        gs.integers({ minValue: 0, maxValue: 3 }),
        gs.sampledFrom([limit - 1, limit, limit + 1]),
        gs.integers({ minValue: 0, maxValue: 3 * limit }),
        gs.sampledFrom([YIELD_EVERY - 1, YIELD_EVERY, YIELD_EVERY + 1]),
      ),
      "slow element",
    );
    const slowHops = tc.draw(
      gs.integers({ minValue: 1, maxValue: 8 }),
      "slow hops",
    );

    // Every hop the slow element waits for, the fold reads at most
    // YIELD_EVERY + limit elements; then the pulls in flight finish. A fold
    // that starves the slow pull reads up to the cap instead, so the source
    // ends there, far past the bound, rather than hanging the test.
    const bound = at + 1 + (slowHops + 2) * (YIELD_EVERY + limit) + limit;
    const cap = 2 * bound;
    let read = { count: 0 };
    const from: From = (value) => {
      const made = slowSource(at, slowHops, cap, value);
      read = made.read;
      return made.source;
    };

    const { answer, expected } = stopping[name](limit, at, from);

    expect(await withDeadline(answer, 10_000)).toStrictEqual(expected);
    expect(read.count).toBeLessThanOrEqual(bound);
  }));

/** a fold over every element of 0, 1, 2, … and what it gives for `length` */
type Full = (limit: number, source: AsyncIterable<number>) => Promise<unknown>;

const full: Record<string, [Full, (length: number) => unknown]> = {
  toArrayPar: [
    (limit, source) => AI.toArrayPar<number>(limit)(source)().then(sorted),
    (length) => Array.from({ length }, (_, i) => i),
  ],
  "toArrayPar, keepOrder": [
    (limit, source) =>
      AI.toArrayPar<number>(limit, { keepOrder: true })(source)(),
    (length) => Array.from({ length }, (_, i) => i),
  ],
  "somePar, never found": [
    (limit, source) => AI.somePar(() => false, limit)(source)(),
    () => false,
  ],
  "AsyncIterableEither.toArrayPar, keepOrder": [
    (limit, source) =>
      AIE.toArrayPar(limit, { keepOrder: true })(
        AI.map((n: number) => E.right(n))(source),
      )(),
    (length) => E.right(Array.from({ length }, (_, i) => i)),
  ],
};

test("a parallel fold gives the event loop a turn every YIELD_EVERY + limit reads", () =>
  hegel.testAsync(async (tc) => {
    const name = tc.draw(gs.sampledFrom(Object.keys(full)), "fold");
    const limit = tc.draw(parallelLimits, "limit");
    const length = tc.draw(
      gs.oneOf(
        gs.integers({ minValue: 0, maxValue: 3 * YIELD_EVERY + limit }),
        gs.sampledFrom([
          YIELD_EVERY - 1,
          YIELD_EVERY,
          YIELD_EVERY + 1,
          YIELD_EVERY + limit,
          2 * YIELD_EVERY + limit + 1,
        ]),
      ),
      "length",
    );
    const [fold, expected] = full[name];

    let reads = 0;
    const source = AI.makeByTaskWithIndex((i) => () => {
      reads++;
      return Promise.resolve(i < length ? O.some(i) : O.none);
    });

    // the reads so far at every event-loop turn while the fold runs
    const atTurns = [0];
    let isRunning = true;
    const tick = () => {
      if (isRunning) {
        atTurns.push(reads);
        setImmediate(tick);
      }
    };
    setImmediate(tick);

    const out = await withDeadline(fold(limit, source), 10_000);
    isRunning = false;
    atTurns.push(reads);

    const longest = Math.max(
      ...atTurns.slice(1).map((count, k) => count - atTurns[k]),
    );
    expect(longest).toBeLessThanOrEqual(YIELD_EVERY + limit);
    expect(out).toStrictEqual(expected(length));
  }));
