import * as O from "fp-ts/lib/Option.js";
import { pipe } from "fp-ts/lib/function.js";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";

// Library iterables carry their one-element read as a function, and build
// `[Symbol.asyncIterator]()` on it for consumers outside the library (MM-1153).
// These pin that boundary to what the per-pull async generators did before.

function counted(items: ReadonlyArray<number>) {
  const stats = { reads: 0 };
  let cursor = 0;
  const source = AI.makeBy(() => {
    stats.reads++;
    const index = cursor++;
    return index < items.length ? O.some(items[index]) : O.none;
  });
  return { source, stats };
}

describe("the iterator of a library iterable (MM-1153)", () => {
  test("gives one element, then ends", async () => {
    const { source, stats } = counted([1, 2]);
    const iterator = source[Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ done: false, value: 1 });
    expect(await iterator.next()).toEqual({ done: true, value: undefined });
    expect(stats.reads).toBe(1);
  });

  test("reads nothing until next() is called", async () => {
    const { source, stats } = counted([1]);
    const iterator = pipe(source, AI.map(String))[Symbol.asyncIterator]();

    expect(stats.reads).toBe(0);
    await iterator.next();
    expect(stats.reads).toBe(1);
  });

  test("reads nothing after return()", async () => {
    const { source, stats } = counted([1]);
    const iterator = source[Symbol.asyncIterator]();

    expect(await iterator.return?.()).toEqual({
      done: true,
      value: undefined,
    });
    expect(await iterator.next()).toEqual({ done: true, value: undefined });
    expect(stats.reads).toBe(0);
  });

  test("answers a second concurrent next() with the end, losing no element", async () => {
    const { source, stats } = counted([1, 2]);
    const iterator = source[Symbol.asyncIterator]();

    const [first, second] = await Promise.all([
      iterator.next(),
      iterator.next(),
    ]);

    expect(first).toEqual({ done: false, value: 1 });
    expect(second).toEqual({ done: true, value: undefined });
    expect(stats.reads).toBe(1);
    expect(await AI.toArraySeq<number>()(source)()).toEqual([2]);
  });

  test("ends at the end of the source", async () => {
    const { source } = counted([]);
    const iterator = source[Symbol.asyncIterator]();

    expect(await iterator.next()).toEqual({ done: true, value: undefined });
  });

  test("rejects with the source's error", async () => {
    const source = AI.makeByTask<number>(
      () => () => Promise.reject(Error("boom")),
    );
    const iterator = pipe(source, AI.map(String))[Symbol.asyncIterator]();

    await expect(iterator.next()).rejects.toThrow("boom");
  });

  test("is itself iterable, like an async generator", () => {
    const iterator = AI.fromIterable([1])[Symbol.asyncIterator]();

    expect(
      (iterator as AsyncIterableIterator<number>)[Symbol.asyncIterator](),
    ).toBe(iterator);
  });

  test("for await reads one element, as before", async () => {
    const out: Array<number> = [];
    for await (const n of AI.fromIterable([1, 2, 3])) {
      out.push(n);
    }

    expect(out).toEqual([1]);
  });
});

describe("iterables written by hand in the protocol (MM-1153)", () => {
  test("are read through their iterators, which are closed after each read", async () => {
    const stats = { open: 0, closed: 0 };
    let cursor = 0;
    const items = [1, 2, 3];
    const source: AsyncIterable<number> = {
      async *[Symbol.asyncIterator]() {
        stats.open++;
        try {
          const index = cursor++;
          if (index < items.length) {
            yield items[index];
          }
        } finally {
          stats.closed++;
        }
      },
    };

    expect(
      await pipe(
        source,
        AI.map((n) => n * 2),
        AI.toArraySeq(),
      )(),
    ).toEqual([2, 4, 6]);
    expect(stats).toEqual({ open: 4, closed: 4 });
  });
});
