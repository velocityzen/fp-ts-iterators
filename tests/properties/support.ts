import type { TestCase } from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import type { Monoid } from "fp-ts/Monoid";
import * as O from "fp-ts/Option";
import * as AI from "../../lib/AsyncIterable";

/**
 * Shared generators, sources and helpers for the property tests.
 *
 * Sources come in the shapes the library meets in practice. `pullSource` follows
 * the library's own protocol: every `[Symbol.asyncIterator]()` call yields the
 * next element from a shared cursor, which is what lets folds pull in parallel.
 * `nativeSource` is a plain async generator, as streams and other libraries
 * produce.
 */

/**
 * Elements: a small range, so duplicates and repeated keys are common; the
 * whole safe-integer range; and the numbers arithmetic and equality treat
 * specially (`-0`, `NaN`, the infinities, the safe-integer bounds).
 */
export const elements = gs.oneOf(
  gs.integers({ minValue: -20, maxValue: 20 }),
  gs.integers(),
  gs.sampledFrom([
    0,
    -0,
    1,
    -1,
    NaN,
    Infinity,
    -Infinity,
    Number.MAX_SAFE_INTEGER,
    Number.MIN_SAFE_INTEGER,
  ]),
);

/**
 * Sources' contents in three size bands: short ones shrink well and cover
 * empty and single-element sources; longer ones outnumber any parallel limit
 * and keep queues and buffers busy.
 */
export const values = gs.oneOf(
  gs.arrays(elements, { maxSize: 8 }),
  gs.arrays(elements, { minSize: 9, maxSize: 64 }),
  gs.arrays(elements, { minSize: 65, maxSize: 300 }),
);

/**
 * Contents for sources whose lengths multiply, as `alt`'s do when it replaces
 * every element with a whole source. Three of these give at most 27,000
 * elements. Three of `values` gave up to 27 million, which took the nightly
 * run out of memory; the deadline can't stop a fold that answers in
 * microtasks.
 */
export const factors = gs.oneOf(
  gs.arrays(elements, { maxSize: 8 }),
  gs.arrays(elements, { minSize: 9, maxSize: 30 }),
);

/**
 * Parallel limits: small ones, where pulls queue; large ones, where every
 * element and the end are pulled at once; and the ramp folds use above 256
 * pulls (MM-1170), up to the largest limit there is.
 */
const largeLimits = [
  256,
  257,
  1000,
  10_000,
  1_000_000,
  Number.MAX_SAFE_INTEGER,
];

export const limits = gs.oneOf(
  gs.integers({ minValue: 1, maxValue: 6 }),
  gs.integers({ minValue: 7, maxValue: 100 }),
  gs.sampledFrom(largeLimits),
);

/**
 * Limits around a source's length, where pulls first outnumber elements, and
 * the menu above, up to `max`.
 */
export function limitsFor(length: number, max = Number.MAX_SAFE_INTEGER) {
  return gs.oneOf(
    gs.integers({ minValue: 1, maxValue: 6 }),
    gs.integers({ minValue: 7, maxValue: Math.min(100, max) }),
    gs.sampledFrom(largeLimits.filter((limit) => limit <= max)),
    gs.sampledFrom([
      Math.max(1, length - 1),
      Math.max(1, length),
      length + 1,
      2 * length + 1,
    ]),
  );
}

const delayPolicies = [
  "random",
  "none",
  "later elements faster",
  "one slow element",
] as const;

/**
 * Per-element delays, counted in macrotask hops so runs stay deterministic.
 * The policy is drawn per test case: no delays at all, where everything
 * settles in microtasks; independent delays; delays that shrink along the
 * source, so parallel pulls finish in reverse order; or one slow element
 * that the others overtake.
 */
export function delaysFor(tc: TestCase, length: number): Array<number> {
  const policy = tc.draw(gs.sampledFrom(delayPolicies), "delay policy");
  switch (policy) {
    case "none":
      return Array.from({ length }, () => 0);
    case "later elements faster":
      return Array.from({ length }, (_, i) => Math.min(length - 1 - i, 8));
    case "one slow element": {
      const slow = tc.draw(
        gs.integers({ minValue: 0, maxValue: Math.max(0, length - 1) }),
        "slow element",
      );
      return Array.from({ length }, (_, i) => (i === slow ? 10 : 0));
    }
    case "random":
      return tc.draw(
        gs.arrays(gs.integers({ minValue: 0, maxValue: 3 }), {
          minSize: length,
          maxSize: length,
        }),
        "delays",
      );
  }
}

export async function hops(count: number): Promise<void> {
  for (let i = 0; i < count; i++) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}

export function pullSource<A>(
  items: ReadonlyArray<A>,
  delays: ReadonlyArray<number> = [],
): AsyncIterable<A> {
  let cursor = 0;

  return {
    async *[Symbol.asyncIterator]() {
      const index = cursor++;
      if (index < items.length) {
        await hops(delays[index] ?? 0);
        yield items[index];
      }
    },
  };
}

// A pull-protocol source whose iterators skip the async generator machinery:
// with a delay of 0, `next()` returns an already-resolved promise, the
// "iterators that resolve synchronously" the fold reducer guards against.
export function eagerSource<A>(
  items: ReadonlyArray<A>,
  delays: ReadonlyArray<number> = [],
): AsyncIterable<A> {
  let cursor = 0;
  return {
    [Symbol.asyncIterator](): AsyncIterator<A> {
      let used = false;
      return {
        next(): Promise<IteratorResult<A>> {
          if (used) {
            return Promise.resolve({ done: true, value: undefined });
          }
          used = true;
          const index = cursor++;
          const result: IteratorResult<A> =
            index < items.length
              ? { done: false, value: items[index] }
              : { done: true, value: undefined };
          const delay = delays[index] ?? 0;
          return delay === 0
            ? Promise.resolve(result)
            : hops(delay).then(() => result);
        },
      };
    },
  };
}

export function nativeSource<A>(
  items: ReadonlyArray<A>,
  delays: ReadonlyArray<number> = [],
): AsyncIterable<A> {
  async function* generate() {
    for (const [index, item] of items.entries()) {
      await hops(delays[index] ?? 0);
      yield item;
    }
  }

  return generate();
}

/**
 * A pull source whose pulls only finish when the test releases them, so a
 * property can choose the order in which concurrent pulls complete.
 */
export class ControlledSource<A> implements AsyncIterable<A> {
  readonly waiting: Array<() => void> = [];
  private cursor = 0;

  constructor(private readonly items: ReadonlyArray<A>) {}

  async *[Symbol.asyncIterator](): AsyncGenerator<A> {
    const index = this.cursor++;
    await new Promise<void>((resolve) => this.waiting.push(resolve));
    if (index < this.items.length) {
      yield this.items[index];
    }
  }

  release(position: number): void {
    this.waiting.splice(position, 1).forEach((resolve) => {
      resolve();
    });
  }

  releaseAll(): void {
    this.waiting.splice(0).forEach((resolve) => {
      resolve();
    });
  }
}

/**
 * Rejects when `promise` has not settled after `ms`. Hegel has no per-test
 * timeout, and a hang is this library's most common failure, so every async
 * property runs under one: a hang becomes a failure Hegel can shrink.
 */
export function withDeadline<T>(promise: Promise<T>, ms = 2000): Promise<T> {
  let timer: NodeJS.Timeout | undefined;

  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`did not settle within ${ms} ms`));
    }, ms);
  });

  return Promise.race([promise, deadline]).finally(() => {
    clearTimeout(timer);
  });
}

const functions = {
  double: (n: number) => n * 2,
  increment: (n: number) => n + 1,
  negate: (n: number) => -n,
  mod3: (n: number) => n % 3,
};

const predicates = {
  even: (n: number) => n % 2 === 0,
  positive: (n: number) => n > 0,
  small: (n: number) => Math.abs(n) < 5,
  always: () => true,
  never: () => false,
};

type Name<T> = Extract<keyof T, string>;

/** Draws a function by name, so a failing example prints readably. */
export function drawFunction(tc: TestCase, label = "f"): (n: number) => number {
  const names = Object.keys(functions) as Array<Name<typeof functions>>;
  return functions[tc.draw(gs.sampledFrom(names), label)];
}

export function drawPredicate(
  tc: TestCase,
  label = "p",
): (n: number) => boolean {
  const names = Object.keys(predicates) as Array<Name<typeof predicates>>;
  return predicates[tc.draw(gs.sampledFrom(names), label)];
}

/**
 * Draws `n => an array of values derived from n`, for flatMap. The width
 * depends on `n`, from a drawn menu, so one source mixes empty, single and
 * wide expansions, runs of empty ones included.
 */
export function drawExpansion(
  tc: TestCase,
  label = "g",
): (n: number) => Array<number> {
  const widths = tc.draw(
    gs.arrays(
      gs.oneOf(
        gs.integers({ minValue: 0, maxValue: 3 }),
        gs.sampledFrom([0, 10]),
      ),
      { minSize: 1, maxSize: 4 },
    ),
    label,
  );
  return (n) => {
    const width = widths[Math.abs(Math.trunc(n) || 0) % widths.length];
    return Array.from({ length: width }, (_, i) => n * 10 + i);
  };
}

/**
 * A commutative monoid that keeps every element, so a fold over it shows each
 * element was combined exactly once, whatever order pulls finished in. Number
 * addition would not do: past 2^53 it rounds, and the order shows.
 */
export const Bag: Monoid<Array<number>> = {
  empty: [],
  concat: (a, b) => sorted([...a, ...b]),
};

/** A monoid whose result shows the order elements were combined in. */
export const InOrder: Monoid<Array<number>> = {
  empty: [],
  concat: (a, b) => [...a, ...b],
};

// A key that tells apart every value the properties fold: -0, NaN,
// undefined and null included, which JSON.stringify would merge.
function keyOf(x: unknown): string {
  if (typeof x === "number") {
    return Object.is(x, -0) ? "-0" : String(x);
  }
  if (x === undefined) {
    return "undefined";
  }
  if (Array.isArray(x)) {
    return `[${x.map(keyOf).join(",")}]`;
  }
  if (x !== null && typeof x === "object") {
    return `{${Object.entries(x)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${k}:${keyOf(v)}`)
      .join(",")}}`;
  }
  return JSON.stringify(x);
}

/** The items in one order, whatever order they came in. */
export function bagOf<A>(items: ReadonlyArray<A>): Array<A> {
  return items
    .map((item) => [keyOf(item), item] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, item]) => item);
}

/** Whether every item of `part` is in `whole`, as many times. */
export function isSubBag<A>(
  part: ReadonlyArray<A>,
  whole: ReadonlyArray<A>,
): boolean {
  const counts = new Map<string, number>();
  whole.forEach((item) => {
    const key = keyOf(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return part.every((item) => {
    const key = keyOf(item);
    const left = counts.get(key) ?? 0;
    counts.set(key, left - 1);
    return left > 0;
  });
}

/**
 * Draws whether a parallel fold keeps source order (MM-1177), and the view
 * its results are compared in: as they come when it does, as a bag when it
 * doesn't.
 */
export function drawOrder(tc: TestCase): {
  keepOrder: boolean;
  view: <A>(items: ReadonlyArray<A>) => ReadonlyArray<A>;
} {
  const keepOrder = tc.draw(gs.booleans(), "keepOrder");
  return {
    keepOrder,
    view: (items) => (keepOrder ? items : bagOf(items)),
  };
}

/** Equality as a `Set` compares its elements: like ===, but NaN equals NaN. */
export function sameValueZero(a: unknown, b: unknown): boolean {
  return a === b || (Number.isNaN(a) && Number.isNaN(b));
}

// A total order on numbers, NaN and -0 included, so two sorted arrays with
// the same elements come out identical.
function order(n: number): number {
  return Number.isNaN(n) ? Infinity : n;
}

export function sorted(items: ReadonlyArray<number>): Array<number> {
  return [...items].sort(
    (a, b) =>
      order(a) - order(b) ||
      Number(Number.isNaN(a)) - Number(Number.isNaN(b)) ||
      Number(Object.is(b, -0)) - Number(Object.is(a, -0)) ||
      0,
  );
}

/**
 * The shapes a source comes in, each read by a different path: hand-written
 * protocol iterables with an async generator or a plain iterator per pull
 * (read through their iterators), library sources (read through their pull
 * functions), and a standard async generator through the adapter.
 */
const sourceKinds = [
  "generator per pull",
  "iterator per pull",
  "library makeByTask",
  "library fromIterable",
  "fromAsyncIterable",
] as const;

export type SourceKind = (typeof sourceKinds)[number];

export function drawSourceKind(tc: TestCase, label = "source"): SourceKind {
  return tc.draw(gs.sampledFrom(sourceKinds), label);
}

export function sourceOf<A>(
  kind: SourceKind,
  items: ReadonlyArray<A>,
  delays: ReadonlyArray<number> = [],
): AsyncIterable<A> {
  switch (kind) {
    case "generator per pull":
      return pullSource(items, delays);
    case "iterator per pull":
      return eagerSource(items, delays);
    case "library makeByTask":
      return AI.makeByTaskWithIndex((i) => async () => {
        if (i >= items.length) {
          return O.none;
        }
        await hops(delays[i] ?? 0);
        return O.some(items[i]);
      });
    case "library fromIterable":
      return AI.fromIterable(items);
    case "fromAsyncIterable":
      return AI.fromAsyncIterable(nativeSource(items, delays));
  }
}

/**
 * Draws one source shape for a test case, and gives a function that builds a
 * source of that shape, without delays, for any contents.
 */
export function drawSources(
  tc: TestCase,
  label = "sources",
): <A>(items: ReadonlyArray<A>) => AsyncIterable<A> {
  const kind = drawSourceKind(tc, label);
  return (items) => sourceOf(kind, items);
}

/** A source of `items` in a drawn shape, with drawn delays. */
export function drawSource<A>(
  tc: TestCase,
  items: ReadonlyArray<A>,
  label = "source",
): AsyncIterable<A> {
  return sourceOf(
    drawSourceKind(tc, label),
    items,
    delaysFor(tc, items.length),
  );
}

/**
 * A pull-protocol source whose pulls at `failAt` positions throw, and whose
 * other pulls go on with the next element.
 */
export function failingSource<A>(
  items: ReadonlyArray<A>,
  failAt: ReadonlySet<number>,
  delays: ReadonlyArray<number> = [],
): AsyncIterable<A> {
  let cursor = 0;

  return {
    async *[Symbol.asyncIterator]() {
      const index = cursor++;
      await hops(delays[index] ?? 0);
      if (failAt.has(index)) {
        throw new Error(`failed at ${index}`);
      }
      if (index < items.length) {
        yield items[index];
      }
    },
  };
}
