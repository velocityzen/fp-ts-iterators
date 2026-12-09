import type { TestCase } from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";

/**
 * Shared generators, sources and helpers for the property tests.
 *
 * Sources come in the shapes the library meets in practice. `pullSource` follows
 * the library's own protocol: every `[Symbol.asyncIterator]()` call yields the
 * next element from a shared cursor, which is what lets folds pull in parallel.
 * `nativeSource` is a plain async generator, as streams and other libraries
 * produce.
 */

export const values = gs.arrays(gs.integers({ minValue: -20, maxValue: 20 }), {
  maxSize: 8,
});

export const limits = gs.integers({ minValue: 1, maxValue: 6 });

/** Per-element delays, counted in macrotask hops so runs stay deterministic. */
export function delaysFor(tc: TestCase, length: number): Array<number> {
  return tc.draw(
    gs.arrays(gs.integers({ minValue: 0, maxValue: 3 }), {
      minSize: length,
      maxSize: length,
    }),
    "delays",
  );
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
export function withDeadline<T>(promise: Promise<T>, ms = 500): Promise<T> {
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

/** Draws `n => an array of up to 3 values derived from n`, for flatMap. */
export function drawExpansion(
  tc: TestCase,
  label = "g",
): (n: number) => Array<number> {
  const width = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), label);
  return (n) => Array.from({ length: width }, (_, i) => n * 10 + i);
}

export function sorted(items: ReadonlyArray<number>): Array<number> {
  return [...items].sort((a, b) => a - b);
}
