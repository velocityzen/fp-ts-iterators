import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import * as T from "fp-ts/Task";
import * as TE from "fp-ts/TaskEither";
import { flow, pipe } from "fp-ts/function";
import { expectRightEither } from "jest-fp-ts-matchers";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import { simpleFaker } from "@faker-js/faker";

describe("Memory leaks and callstacks", () => {
  test("run iterators with thousands of items", () => {
    // seeded, so a failure can be reproduced
    simpleFaker.seed(1101);
    let length = 0;

    function makeIterators(i: number, j: number) {
      return () => {
        if (i === 0) {
          return T.of(O.none);
        }

        i--;
        const items = simpleFaker.helpers.multiple(
          () => simpleFaker.string.uuid(),
          {
            count: {
              min: 500,
              max: j,
            },
          },
        );

        length += items.length;
        return T.of(O.some(items));
      };
    }

    const test = pipe(
      AI.makeByTask(makeIterators(1000, 1000)),
      AIE.fromAsyncIterable,
      AIE.flattenIterable,
      AIE.toArrayPar(10),
      T.map(
        expectRightEither((values) => {
          expect(values.length).toBe(length);
        }),
      ),
    );

    return test();
  });
});

describe("a long run of rejected elements keeps one read open per pull (MM-1150)", () => {
  // The filters used to start a nested read for every rejected element while
  // the current read stayed open, so a run of rejected elements held one open
  // read, and its async generators, per element: 1 GB for a million of them,
  // and out of memory at four million. The loop closes each read before
  // starting the next.
  const count = 20_000;

  // a source in the library's protocol that counts the reads open at once
  function counted() {
    let cursor = 0;
    let open = 0;
    const stats = { maxOpen: 0 };
    const source: AsyncIterable<number> = {
      async *[Symbol.asyncIterator]() {
        const i = cursor++;
        open++;
        stats.maxOpen = Math.max(stats.maxOpen, open);
        try {
          if (i < count) {
            yield i;
          }
        } finally {
          open--;
        }
      },
    };
    return { source, stats };
  }

  const reject = (n: number) => n >= 0;

  const filters: Array<
    [string, (fa: AsyncIterable<number>) => AsyncIterable<unknown>]
  > = [
    ["AI.filter", AI.filter((n: number) => !reject(n))],
    ["AI.filterTask", AI.filterTask((n: number) => T.of(!reject(n)))],
    [
      "AI.filterMapWithIndex",
      AI.filterMapWithIndex((_, n: number) => (reject(n) ? O.none : O.some(n))),
    ],
    [
      "AI.rights",
      flow(
        AI.map((n: number) => E.left(n)),
        AI.rights,
      ),
    ],
    [
      "AI.uniq",
      flow(
        AI.map(() => 0),
        AI.uniq(N.Eq),
      ),
    ],
    [
      "AI.transformTask",
      AI.transformTask((n: number) => T.of(reject(n) ? O.none : O.some(n))),
    ],
    [
      "AIE.filterMapTaskEitherWithIndex",
      flow(
        AI.map((n: number) => E.right(n)),
        AIE.filterMapTaskEitherWithIndex((_, n: number) =>
          TE.right(reject(n) ? O.none : O.some(n)),
        ),
      ),
    ],
  ];

  test.each(filters)("%s", async (_, filter) => {
    const { source, stats } = counted();

    await pipe(source, filter, AI.toArraySeq())();

    expect(stats.maxOpen).toBe(1);
  });

  test("parallel pulls hold one open read each", async () => {
    const { source, stats } = counted();

    await pipe(
      source,
      AI.filter((n: number) => !reject(n)),
      AI.toArrayPar(4),
    )();

    expect(stats.maxOpen).toBeLessThanOrEqual(4);
  });
});
