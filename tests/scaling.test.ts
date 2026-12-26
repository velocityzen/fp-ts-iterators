import * as O from "fp-ts/Option";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";

// A fold with a very large limit makes flatMap keep tens of thousands of
// things at once. Two of them used to cost more the more there were, so the
// same elements took about 50 to 250 times as long as with a small limit.
//
// - Pulls that wait for a value: they were in an array, and `shift` on an
//   array that long moves all of it. Long inner iterables show it.
// - Open inner iterables: every read looked through them, from the oldest on,
//   for one with room for another read. Many source elements show it.

const range = (length: number) => Array.from({ length }, (_, i) => i);

// each element comes in a turn of the event loop of its own, as from I/O
const slowly = (outer: number) =>
  AI.makeByTaskWithIndex((i) => async () => {
    await new Promise<void>((resolve) => setImmediate(resolve));
    return i < outer ? O.some(i) : O.none;
  });

type Form = (outer: number, inner: number) => AsyncIterable<number>;

const flatMap =
  (options?: AI.OrderOptions): Form =>
  (outer, inner) =>
    pipe(
      AI.fromIterable(range(outer)),
      AI.flatMap(() => AI.fromIterable(range(inner)), options),
    );

const flatMapIterable: Form = (outer, inner) =>
  pipe(
    slowly(outer),
    AI.flatMapIterable(() => range(inner)),
  );

const cases: Array<[string, number, number, Form]> = [
  ["flatMap", 50, 2_000, flatMap()],
  ["flatMap", 20_000, 10, flatMap()],
  ["flatMap, keepOrder", 50, 2_000, flatMap({ keepOrder: true })],
  ["flatMap, keepOrder", 20_000, 10, flatMap({ keepOrder: true })],
  ["flatMapIterable", 50, 2_000, flatMapIterable],
];

// the fastest of a few runs, which a busy machine disturbs least
async function fastest(run: () => Promise<unknown>): Promise<number> {
  let best = Infinity;
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    await run();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

describe("a very large limit costs about what a small one does", () => {
  test.each(cases)("%s, %i x %i", async (_, outer, inner, make) => {
    const collect = (limit: number) =>
      pipe(make(outer, inner), AI.toArrayPar(limit));

    expect(await collect(1_000_000)()).toHaveLength(outer * inner);

    const small = await fastest(() => collect(16)());
    const large = await fastest(() => collect(1_000_000)());

    // about 2 to 5 times now
    expect(large / small).toBeLessThan(20);
  });
});
