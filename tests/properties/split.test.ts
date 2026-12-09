import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import { Separated } from "fp-ts/Separated";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import * as I from "../../lib/Iterable";
import {
  bagOf,
  delaysFor,
  drawFunction,
  drawPredicate,
  drawSource,
  failingSource,
  limitsFor,
  values,
  withDeadline,
} from "./support";

// MM-1191: partition splits one read of the source in two. Each half is the
// filter it stands for (the Filterable law), on every source shape, whichever
// half is read first and however the reads overlap; with one pull at a time
// each half is in source order; a failure rejects one pull and the halves go
// on.

type Halves = Separated<AsyncIterable<unknown>, AsyncIterable<unknown>>;

const schedules = [
  "one half, then the other, one pull at a time",
  "one half, then the other, in parallel",
  "both at once, in parallel",
] as const;

/**
 * Reads both halves on a drawn schedule. One pull at a time, the halves come
 * in source order; otherwise in the order their reads finish, so they are
 * compared as bags.
 */
async function readHalves(
  tc: hegel.TestCase,
  halves: Halves,
  length: number,
): Promise<{
  left: ReadonlyArray<unknown>;
  right: ReadonlyArray<unknown>;
  view: (items: ReadonlyArray<unknown>) => ReadonlyArray<unknown>;
}> {
  const schedule = tc.draw(gs.sampledFrom(schedules), "schedule");
  const leftFirst = tc.draw(gs.booleans(), "left first");
  const read = (limit: number | undefined) => (fa: AsyncIterable<unknown>) =>
    withDeadline(
      (limit === undefined ? AI.toArraySeq() : AI.toArrayPar(limit))(fa)(),
    );
  const inOrder = schedule === schedules[0];
  const leftRead = read(
    inOrder ? undefined : tc.draw(limitsFor(length), "left limit"),
  );
  const rightRead = read(
    inOrder ? undefined : tc.draw(limitsFor(length), "right limit"),
  );
  const view = inOrder
    ? (items: ReadonlyArray<unknown>) => items
    : (items: ReadonlyArray<unknown>) => bagOf(items);

  if (schedule === "both at once, in parallel") {
    const [left, right] = await Promise.all([
      leftRead(halves.left),
      rightRead(halves.right),
    ]);
    return { left, right, view };
  }
  if (leftFirst) {
    const left = await leftRead(halves.left);
    return { left, right: await rightRead(halves.right), view };
  }
  const right = await rightRead(halves.right);
  return { left: await leftRead(halves.left), right, view };
}

describe("partition splits one read in two (MM-1191)", () => {
  test("AsyncIterable: each half is its filter, on every source and read schedule", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const f = drawFunction(tc);
      // an index rule, so a wrong index puts elements in the wrong half
      const every = tc.draw(gs.integers({ minValue: 1, maxValue: 4 }), "every");
      const q = (i: number, a: number) => p(a) !== (i % every === 0);
      const variants: Record<
        string,
        () => {
          build: (fa: AsyncIterable<number>) => Halves;
          left: Array<unknown>;
          right: Array<unknown>;
        }
      > = {
        partition: () => ({
          build: AI.partition(p),
          left: xs.filter((a) => !p(a)),
          right: xs.filter(p),
        }),
        partitionWithIndex: () => ({
          build: AI.partitionWithIndex(q),
          left: xs.filter((a, i) => !q(i, a)),
          right: xs.filter((a, i) => q(i, a)),
        }),
        partitionMap: () => ({
          build: AI.partitionMap((a: number) =>
            p(a) ? E.right(f(a)) : E.left(-a),
          ),
          left: xs.filter((a) => !p(a)).map((a) => -a),
          right: xs.filter(p).map(f),
        }),
        partitionMapWithIndex: () => ({
          build: AI.partitionMapWithIndex((i, a: number) =>
            q(i, a) ? E.right(f(a)) : E.left(i),
          ),
          left: xs.flatMap((a, i) => (q(i, a) ? [] : [i])),
          right: xs.filter((a, i) => q(i, a)).map(f),
        }),
        separate: () => ({
          build: (fa) =>
            pipe(
              fa,
              AI.map((a) => (p(a) ? E.right(a) : E.left(a))),
              AI.separate,
            ),
          left: xs.filter((a) => !p(a)),
          right: xs.filter(p),
        }),
        "Filterable.partition": () => ({
          build: (fa) => AI.Filterable.partition(fa, p),
          left: xs.filter((a) => !p(a)),
          right: xs.filter(p),
        }),
      };
      const name = tc.draw(gs.sampledFrom(Object.keys(variants)), "variant");
      const variant = variants[name]();

      const { left, right, view } = await readHalves(
        tc,
        variant.build(drawSource(tc, xs)),
        xs.length,
      );

      expect(view(left)).toStrictEqual(view(variant.left));
      expect(view(right)).toStrictEqual(view(variant.right));
    }));

  test("AsyncIterable: a failure rejects one pull, and both halves go on", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const rate = tc.draw(gs.sampledFrom([0, 0.2, 1]), "failure rate");
      const fails = tc.draw(
        gs.arrays(gs.weightedBooleans(rate), {
          minSize: xs.length + 1,
          maxSize: xs.length + 1,
        }),
        "fails",
      );
      const failAt = new Set(fails.flatMap((fail, i) => (fail ? [i] : [])));
      const caught = AIE.tryCatch((e) => (e as Error).message);
      const halves = pipe(
        failingSource(xs, failAt, delaysFor(tc, xs.length + 1)),
        AI.partition(p),
      );

      const { left, right, view } = await readHalves(
        tc,
        { left: caught(halves.left), right: caught(halves.right) },
        xs.length,
      );

      const read = xs.filter((_, i) => !failAt.has(i));
      const failures = [...failAt].map((i) => `failed at ${i}`);
      const rightsOf = (out: ReadonlyArray<unknown>) =>
        (out as Array<E.Either<string, number>>).flatMap((x) =>
          E.isRight(x) ? [x.right] : [],
        );
      const leftsOf = (out: ReadonlyArray<unknown>) =>
        (out as Array<E.Either<string, number>>).flatMap((x) =>
          E.isLeft(x) ? [x.left] : [],
        );

      expect(view(rightsOf(left))).toStrictEqual(
        view(read.filter((a) => !p(a))),
      );
      expect(view(rightsOf(right))).toStrictEqual(view(read.filter(p)));
      // every failure reaches exactly one pull, of either half
      expect(bagOf([...leftsOf(left), ...leftsOf(right)])).toStrictEqual(
        bagOf(failures),
      );
    }));

  test("AsyncIterableEither: each Left goes to both halves, so each half is its filter", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const lefts = drawPredicate(tc, "lefts");
      const p = drawPredicate(tc);
      const items = xs.map((a): E.Either<number, number> =>
        lefts(a) ? E.left(a) : E.right(a),
      );
      const asMap = tc.draw(gs.booleans(), "partitionMap");
      const halves: Halves = asMap
        ? pipe(
            drawSource(tc, items),
            AIE.partitionMap((a: number) => (p(a) ? E.right(a) : E.left(a))),
          )
        : pipe(drawSource(tc, items), AIE.partition(p));

      const { left, right, view } = await readHalves(tc, halves, xs.length);

      const expectedLeft = items.filter((x) => E.isLeft(x) || !p(x.right));
      const expectedRight = items.filter((x) => E.isLeft(x) || p(x.right));
      expect(view(left)).toStrictEqual(view(expectedLeft));
      expect(view(right)).toStrictEqual(view(expectedRight));
      // the Filterable law, against the module's own filter
      expect(
        await withDeadline(
          pipe(
            drawSource(tc, items, "filter source"),
            AIE.filter(p),
            AI.toArraySeq(),
          )(),
        ),
      ).toStrictEqual(expectedRight);
    }));

  test("AsyncIterableOption: each None goes to both halves, so each half is its filter", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const nones = drawPredicate(tc, "nones");
      const p = drawPredicate(tc);
      const items = xs.map((a) => (nones(a) ? O.none : O.some(a)));
      const asMap = tc.draw(gs.booleans(), "partitionMap");
      const halves: Halves = asMap
        ? pipe(
            drawSource(tc, items),
            AIO.partitionMap((a: number) => (p(a) ? E.right(a) : E.left(a))),
          )
        : pipe(drawSource(tc, items), AIO.partition(p));

      const { left, right, view } = await readHalves(tc, halves, xs.length);

      const expectedLeft = items.filter((x) => O.isNone(x) || !p(x.value));
      const expectedRight = items.filter((x) => O.isNone(x) || p(x.value));
      expect(view(left)).toStrictEqual(view(expectedLeft));
      expect(view(right)).toStrictEqual(view(expectedRight));
      expect(
        await withDeadline(
          pipe(
            drawSource(tc, items, "filter source"),
            AIO.filter(p),
            AI.toArraySeq(),
          )(),
        ),
      ).toStrictEqual(expectedRight);
    }));

  test("Iterable: each half is its filter, however their iterations interleave, from one read of the source", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const singleUse = tc.draw(gs.booleans(), "single-use source");
      let reads = 0;
      function* generate() {
        for (const x of xs) {
          reads++;
          yield x;
        }
      }
      const source: Iterable<number> = singleUse
        ? generate()
        : { [Symbol.iterator]: generate };
      const { left, right } = pipe(source, I.partition(p));
      const steps = tc.draw(
        gs.arrays(gs.booleans(), { maxSize: 2 * xs.length + 2 }),
        "steps",
      );

      const iterators = [left[Symbol.iterator](), right[Symbol.iterator]()];
      const out: [Array<number>, Array<number>] = [[], []];
      const step = (side: 0 | 1) => {
        const next = iterators[side].next();
        if (next.done !== true) {
          out[side].push(next.value);
        }
        return next.done !== true;
      };
      steps.forEach((isLeft) => step(isLeft ? 0 : 1));
      while (step(0) || step(1)) {
        // drain both
      }

      expect(out[0]).toStrictEqual(xs.filter((a) => !p(a)));
      expect(out[1]).toStrictEqual(xs.filter(p));
      expect(reads).toBe(xs.length);
      if (!singleUse) {
        // a half iterated again starts a new read, and the other joins it
        expect(Array.from(left)).toStrictEqual(xs.filter((a) => !p(a)));
        expect(Array.from(right)).toStrictEqual(xs.filter(p));
        expect(reads).toBe(2 * xs.length);
      }
    });
  });
});
