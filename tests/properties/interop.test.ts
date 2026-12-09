import * as readline from "node:readline";
import { Readable } from "node:stream";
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
  limits,
  nativeSource,
  pullSource,
  sorted,
  values,
  withDeadline,
} from "./support";

// Property 3 of MM-1101: values cross the boundary with standard async
// iterables intact, in both directions, through the adapters (MM-1094).
//
// The library's iterables yield one element per [Symbol.asyncIterator]() call
// so they can be pulled in parallel. Standard ones come in through
// AI.fromAsyncIterable or AI.fromAsyncGenerator, and go out through
// AI.toAsyncGenerator.

// A standard async iterator written by hand. Unlike an async generator it
// does not queue its own `next()` calls, so it can count the ones that overlap.
// It fails at `failAt`, if given.
function handWritten(
  items: ReadonlyArray<number>,
  delays: ReadonlyArray<number>,
  failAt = Infinity,
) {
  const stats = { calls: 0, pending: 0, maxPending: 0 };
  let cursor = 0;
  const iterator: AsyncIterator<number> = {
    async next(): Promise<IteratorResult<number>> {
      stats.calls++;
      stats.pending++;
      stats.maxPending = Math.max(stats.maxPending, stats.pending);
      try {
        const index = cursor++;
        await hops(delays[index] ?? 0);
        if (index === failAt) {
          throw new Error("boom");
        }
        return index < items.length
          ? { done: false, value: items[index] }
          : { done: true, value: undefined };
      } finally {
        stats.pending--;
      }
    },
  };
  const iterable: AsyncIterable<number> = {
    [Symbol.asyncIterator]: () => iterator,
  };
  return { iterable, stats };
}

async function collect<A>(iterable: AsyncIterable<A>): Promise<Array<A>> {
  const out: Array<A> = [];
  for await (const a of iterable) {
    out.push(a);
  }
  return out;
}

// A standard async iterable that starts again on every iteration, like a
// class with an `async *[Symbol.asyncIterator]()` method.
function reiterable<A>(items: ReadonlyArray<A>): AsyncIterable<A> {
  return {
    async *[Symbol.asyncIterator]() {
      for (const item of items) {
        await hops(1);
        yield item;
      }
    },
  };
}

describe("standard async iterables (MM-1094)", () => {
  test("toAsyncGenerator gives for await every element of library output", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const source = pullSource(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(
        collect(pipe(source, AI.map(f), AI.toAsyncGenerator)),
      );

      expect(out).toStrictEqual(xs.map(f));
    }));

  test("fromAsyncIterable reads every element of a native generator", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const source = nativeSource(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(
        pipe(source, AI.fromAsyncIterable, AI.toArraySeq())(),
      );

      expect(out).toStrictEqual(xs);
    }));

  test("fromAsyncIterable can be pulled in parallel", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limits, "limit");
      const source = nativeSource(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(
        pipe(source, AI.fromAsyncIterable, AI.map(f), AI.toArrayPar(limit))(),
      );

      expect(sorted(out)).toStrictEqual(sorted(xs.map(f)));
    }));

  test("fromAsyncIterable never overlaps next() calls, however many pulls are in flight", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limits, "limit");
      const { iterable, stats } = handWritten(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(
        pipe(iterable, AI.fromAsyncIterable, AI.map(f), AI.toArrayPar(limit))(),
      );

      // each pull takes the next element in the order pulls started
      expect(out).toStrictEqual(xs.map(f));
      expect(stats.maxPending).toBe(1);
    }));

  test("fromAsyncIterable stops reading a standard iterator once it fails", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const failAt = tc.draw(
        gs.integers({ minValue: 0, maxValue: xs.length }),
        "failAt",
      );
      const limit = tc.draw(limits, "limit");
      const { iterable, stats } = handWritten(
        xs,
        delaysFor(tc, xs.length + 1),
        failAt,
      );

      const out = await withDeadline(
        pipe(
          iterable,
          AI.fromAsyncIterable,
          AIE.tryCatch(() => "failed"),
          AI.toArrayPar(limit),
        )(),
      );

      expect(out).toStrictEqual([
        ...xs.slice(0, failAt).map((x) => E.right(x)),
        E.left("failed"),
      ]);
      expect(stats.calls).toBe(failAt + 1);
      expect(stats.maxPending).toBe(1);
    }));

  test("fromAsyncIterable reads a re-iterable object once", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");

      const out = await withDeadline(
        pipe(reiterable(xs), AI.fromAsyncIterable, AI.toArraySeq())(),
      );

      expect(out).toStrictEqual(xs);
    }));

  test("fromAsyncGenerator reads every element of a native generator", () =>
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
    }));

  test("fromAsyncGenerator gives every pipeline its own generator", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const source = AI.fromAsyncGenerator(async function* () {
        for (const x of xs) {
          await hops(1);
          yield x;
        }
      });

      expect(
        await withDeadline(AI.toArraySeq<number>()(source)()),
      ).toStrictEqual(xs);
      expect(
        await withDeadline(AI.toArraySeq<number>()(source)()),
      ).toStrictEqual(xs);
    }));

  test("toAsyncGenerator then fromAsyncIterable gives the values back", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const source = pullSource(xs, delaysFor(tc, xs.length));

      const out = await withDeadline(
        pipe(
          source,
          AI.toAsyncGenerator,
          AI.fromAsyncIterable,
          AI.toArraySeq(),
        )(),
      );

      expect(out).toStrictEqual(xs);
    }));

  test("AIE.tryCatch keeps a native generator's error", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const failAt = tc.draw(
        gs.integers({ minValue: 0, maxValue: xs.length }),
        "failAt",
      );
      async function* failing() {
        for (const [i, x] of xs.entries()) {
          if (i === failAt) {
            throw new Error(`failed at ${String(i)}`);
          }
          await hops(1);
          yield x;
        }
        if (failAt === xs.length) {
          throw new Error(`failed at ${String(failAt)}`);
        }
      }

      const out = await withDeadline(
        pipe(
          failing(),
          AI.fromAsyncIterable,
          AIE.tryCatchToError(),
          AIE.toArraySeq(),
        )(),
      );

      expect(out).toStrictEqual(
        E.left(new Error(`failed at ${String(failAt)}`)),
      );
    }));
});

describe("Node streams as input (MM-1101)", () => {
  test("fromAsyncIterable reads every element of a Readable, in order under toArrayPar", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const limit = tc.draw(limits, "limit");
      const stream = Readable.from(nativeSource(xs, delaysFor(tc, xs.length)), {
        highWaterMark: 1,
      });

      const out = await withDeadline(
        pipe(stream, AI.fromAsyncIterable, AI.toArrayPar(limit))(),
      );

      expect(out).toStrictEqual(xs);
    }));

  test("AIE.tryCatch keeps a Readable's error", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      let sent = 0;
      const stream = new Readable({
        objectMode: true,
        read() {
          if (sent < xs.length) {
            this.push(xs[sent++]);
          } else {
            this.destroy(new Error("broken"));
          }
        },
      });

      const out = await withDeadline(
        pipe(
          stream,
          AI.fromAsyncIterable<number>,
          AIE.tryCatchToError(),
          AI.toArraySeq(),
        )(),
      );

      expect(out).toStrictEqual([
        ...xs.map((x) => E.right(x)),
        E.left(new Error("broken")),
      ]);
    }));

  // the README's readline example
  test("fromAsyncIterable reads the lines of a readline interface", () =>
    hegel.testAsync(async (tc) => {
      const lines = tc.draw(values, "xs").map(String);
      const input = Readable.from([lines.map((line) => `${line}\n`).join("")]);

      const out = await withDeadline(
        pipe(
          AI.fromAsyncIterable(readline.createInterface({ input })),
          AI.filter((line: string) => line.length > 0),
          AI.toArraySeq(),
        )(),
      );

      expect(out).toStrictEqual(lines);
    }));
});
