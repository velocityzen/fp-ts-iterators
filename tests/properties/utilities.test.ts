import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import * as RA from "fp-ts/ReadonlyArray";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as I from "../../lib/Iterable";
import {
  bagOf,
  delaysFor,
  drawFunction,
  drawOrder,
  drawPredicate,
  drawSource,
  elements,
  failingSource,
  hops,
  limitsFor,
  values,
  withDeadline,
} from "./support";

// MM-1192: the stream utilities against ReadonlyArray's, on every source
// shape, one pull at a time and in parallel; what they read of an endless
// source; and how a failure goes through the ones that decide in order.

// The count rule fp-ts documents ("normalized to a non negative integer"):
// rounded toward zero, NaN as 0. ReadonlyArray.takeLeft itself keeps
// everything for a negative n, so the model spells the rule out.
const normal = (n: number) => (Number.isNaN(n) ? 0 : Math.trunc(n));

function countsFor(length: number) {
  return gs.oneOf(
    gs.integers({ minValue: -2, maxValue: length + 2 }),
    gs.sampledFrom([0, 1, length, length + 1, 2.5, NaN, Infinity, -Infinity]),
  );
}

// ReadonlyArray.chunksOf never returns for NaN, so the model draws no NaN
function chunkSizesFor(length: number) {
  return gs.oneOf(
    gs.integers({ minValue: -1, maxValue: Math.max(1, length + 1) }),
    gs.sampledFrom([1, 2, 3, 2.5, Infinity]),
  );
}

interface Case {
  build: (label: string) => AsyncIterable<unknown>;
  expected: ReadonlyArray<unknown>;
  // whether pull k gives the k-th result, so keepOrder gives the model's order
  oneToOne: boolean;
}

type Variant = (
  tc: hegel.TestCase,
  xs: ReadonlyArray<number>,
  p: (n: number) => boolean,
  f: (n: number) => number,
) => Case;

const combinators: Record<string, Variant> = {
  takeLeft: (tc, xs) => {
    const n = tc.draw(countsFor(xs.length), "n");
    return {
      build: (label) => pipe(drawSource(tc, xs, label), AI.takeLeft(n)),
      expected: xs.slice(0, Math.max(0, normal(n))),
      oneToOne: true,
    };
  },
  dropLeft: (tc, xs) => {
    const n = tc.draw(countsFor(xs.length), "n");
    return {
      build: (label) => pipe(drawSource(tc, xs, label), AI.dropLeft(n)),
      expected: RA.dropLeft(n)(xs),
      oneToOne: false,
    };
  },
  takeLeftWhile: (tc, xs, p) => ({
    build: (label) => pipe(drawSource(tc, xs, label), AI.takeLeftWhile(p)),
    expected: RA.takeLeftWhile(p)(xs),
    oneToOne: true,
  }),
  dropLeftWhile: (tc, xs, p) => ({
    build: (label) => pipe(drawSource(tc, xs, label), AI.dropLeftWhile(p)),
    expected: RA.dropLeftWhile(p)(xs),
    oneToOne: false,
  }),
  zip: (tc, xs) => {
    const ys = tc.draw(values, "ys");
    return {
      build: (label) =>
        pipe(
          drawSource(tc, xs, label),
          AI.zip(drawSource(tc, ys, `${label} ys`)),
        ),
      expected: RA.zip(xs, ys),
      oneToOne: true,
    };
  },
  zipWith: (tc, xs, _, f) => {
    const ys = tc.draw(values, "ys");
    const g = (a: number, b: number) => f(a) - b;
    return {
      build: (label) =>
        pipe(
          drawSource(tc, xs, label),
          AI.zipWith(drawSource(tc, ys, `${label} ys`), g),
        ),
      expected: RA.zipWith(xs, ys, g),
      oneToOne: true,
    };
  },
  scanLeft: (tc, xs, _, f) => {
    const b = tc.draw(elements, "b");
    const g = (acc: number, a: number) => f(acc) + a;
    return {
      build: (label) => pipe(drawSource(tc, xs, label), AI.scanLeft(b, g)),
      expected: RA.scanLeft(b, g)(xs),
      oneToOne: true,
    };
  },
  chunksOf: (tc, xs) => {
    const size = tc.draw(chunkSizesFor(xs.length), "size");
    return {
      build: (label) => pipe(drawSource(tc, xs, label), AI.chunksOf(size)),
      expected: RA.chunksOf(size)(xs),
      oneToOne: true,
    };
  },
  concat: (tc, xs) => {
    const ys = tc.draw(values, "ys");
    return {
      build: (label) =>
        pipe(
          drawSource(tc, xs, label),
          AI.concat(drawSource(tc, ys, `${label} ys`)),
        ),
      expected: RA.concat(ys)(xs),
      oneToOne: true,
    };
  },
  append: (tc, xs) => {
    const end = tc.draw(elements, "end");
    return {
      build: (label) => pipe(drawSource(tc, xs, label), AI.append(end)),
      expected: RA.append(end)(xs),
      oneToOne: true,
    };
  },
  prepend: (tc, xs) => {
    const head = tc.draw(elements, "head");
    return {
      build: (label) => pipe(drawSource(tc, xs, label), AI.prepend(head)),
      expected: RA.prepend(head)(xs),
      oneToOne: true,
    };
  },
  replicate: (tc) => {
    const n = tc.draw(
      gs.oneOf(
        gs.integers({ minValue: -2, maxValue: 40 }),
        gs.sampledFrom([2.5, NaN, -Infinity]),
      ),
      "n",
    );
    const a = tc.draw(elements, "a");
    return {
      build: () => AI.replicate(n, a),
      expected: Array.from(
        { length: Math.max(0, normal(Math.floor(n))) },
        () => a,
      ),
      oneToOne: true,
    };
  },
};

describe("stream utilities agree with ReadonlyArray (MM-1192)", () => {
  test("AsyncIterable combinators, one pull at a time and in parallel", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const f = drawFunction(tc);
      const name = tc.draw(
        gs.sampledFrom(Object.keys(combinators)),
        "combinator",
      );
      const { build, expected, oneToOne } = combinators[name](tc, xs, p, f);
      const limit = tc.draw(limitsFor(expected.length), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const inParallel = oneToOne ? view : bagOf;

      expect(
        await withDeadline(pipe(build("seq"), AI.toArraySeq())()),
      ).toStrictEqual(expected);
      expect(
        inParallel(
          await withDeadline(
            pipe(build("par"), AI.toArrayPar(limit, { keepOrder }))(),
          ),
        ),
      ).toStrictEqual(inParallel(expected));
    }));

  test("AsyncIterable folds give ReadonlyArray's answer, one pull at a time and in parallel", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const f = drawFunction(tc);
      const g = (a: number) => (p(a) ? O.some(f(a)) : O.none);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const folds: Record<
        string,
        [
          (fa: AsyncIterable<number>) => () => Promise<unknown>,
          (fa: AsyncIterable<number>) => () => Promise<unknown>,
          unknown,
        ]
      > = {
        findFirst: [
          AI.findFirstSeq(p),
          AI.findFirstPar(p, limit),
          RA.findFirst(p)(xs),
        ],
        findFirstMap: [
          AI.findFirstMapSeq(g),
          AI.findFirstMapPar(g, limit),
          RA.findFirstMap(g)(xs),
        ],
        some: [AI.someSeq(p), AI.somePar(p, limit), xs.some(p)],
        every: [AI.everySeq(p), AI.everyPar(p, limit), xs.every(p)],
        head: [AI.head, AI.head, RA.head(xs)],
      };
      const name = tc.draw(gs.sampledFrom(Object.keys(folds)), "fold");
      const [seq, par, expected] = folds[name];

      expect(
        await withDeadline(seq(drawSource(tc, xs, "seq source"))()),
      ).toStrictEqual(expected);
      expect(
        await withDeadline(par(drawSource(tc, xs, "par source"))()),
      ).toStrictEqual(expected);
    }));

  test("on an endless source, the utilities that stop read no further than they must", () =>
    hegel.testAsync(async (tc) => {
      const m = tc.draw(gs.integers({ minValue: 0, maxValue: 40 }), "m");
      const limit = tc.draw(limitsFor(m), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const delays = delaysFor(tc, m + 1);
      let pulls = 0;
      const endless = AI.makeByTaskWithIndex((i) => async () => {
        pulls++;
        await hops(delays[i] ?? 0);
        return O.some(i);
      });
      const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
      // The predicates are monotone (false, then true from m on), so every
      // read before the answer is of a position below m, and the reads are
      // at most m plus the pulls in flight.
      const cases = [
        "takeLeft",
        "takeLeftWhile",
        "findFirstSeq",
        "findFirstPar",
        "somePar",
        "zip",
      ] as const;
      const name = tc.draw(gs.sampledFrom(cases), "utility");

      switch (name) {
        case "takeLeft":
          expect(
            view(
              await withDeadline(
                pipe(
                  endless,
                  AI.takeLeft(m),
                  AI.toArrayPar(limit, { keepOrder }),
                )(),
              ),
            ),
          ).toStrictEqual(view(upTo(m)));
          // exactly the first m positions
          expect(pulls).toBe(m);
          break;
        case "takeLeftWhile":
          expect(
            view(
              await withDeadline(
                pipe(
                  endless,
                  AI.takeLeftWhile((i) => i < m),
                  AI.toArrayPar(limit, { keepOrder }),
                )(),
              ),
            ),
          ).toStrictEqual(view(upTo(m)));
          // the deciding element, and at most the pulls in flight past it
          expect(pulls).toBeLessThanOrEqual(m + limit);
          break;
        case "findFirstSeq":
          expect(
            await withDeadline(
              AI.findFirstSeq((i: number) => i === m)(endless)(),
            ),
          ).toStrictEqual(O.some(m));
          expect(pulls).toBe(m + 1);
          break;
        case "findFirstPar":
          expect(
            await withDeadline(
              AI.findFirstPar((i: number) => i >= m, limit)(endless)(),
            ),
          ).toStrictEqual(O.some(m));
          expect(pulls).toBeLessThanOrEqual(m + limit);
          break;
        case "somePar":
          expect(
            await withDeadline(
              AI.somePar((i: number) => i >= m, limit)(endless)(),
            ),
          ).toBe(true);
          expect(pulls).toBeLessThanOrEqual(m + limit);
          break;
        case "zip":
          expect(
            view(
              await withDeadline(
                pipe(
                  AI.fromIterable(upTo(m)),
                  AI.zip(endless),
                  AI.toArrayPar(limit, { keepOrder }),
                )(),
              ),
            ),
          ).toStrictEqual(view(upTo(m).map((i) => [i, i])));
          break;
      }
    }));

  test("a failure rejects one pull, and the utilities that decide in order go on", () =>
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
      const size = tc.draw(gs.integers({ minValue: 1, maxValue: 4 }), "size");

      // the positions a failing source gives: a failure, an element, the end
      const positions: Array<E.Either<string, number>> = [];
      for (let i = 0; failAt.has(i) || i < xs.length; i++) {
        positions.push(
          failAt.has(i) ? E.left(`failed at ${i}`) : E.right(xs[i]),
        );
      }

      type Model = Array<E.Either<string, unknown>>;
      const utilities: Record<
        string,
        [(fa: AsyncIterable<number>) => AsyncIterable<unknown>, Model, boolean]
      > = {
        takeLeftWhile: [
          AI.takeLeftWhile(p),
          (() => {
            const out: Model = [];
            for (const x of positions) {
              if (E.isRight(x) && !p(x.right)) {
                break;
              }
              out.push(x);
            }
            return out;
          })(),
          true,
        ],
        dropLeftWhile: [
          AI.dropLeftWhile(p),
          (() => {
            let isDropping = true;
            return positions.filter((x) => {
              if (E.isLeft(x)) {
                return true;
              }
              isDropping &&= p(x.right);
              return !isDropping;
            });
          })(),
          false,
        ],
        scanLeft: [
          AI.scanLeft(0, (b: number, a: number) => b + a),
          (() => {
            let acc = 0;
            const out: Model = [E.right(acc)];
            for (const x of positions) {
              if (E.isRight(x)) {
                acc += x.right;
              }
              out.push(E.isRight(x) ? E.right(acc) : x);
            }
            return out;
          })(),
          true,
        ],
        chunksOf: [
          AI.chunksOf(size),
          RA.chunksOf(size)(positions).map((chunk) => {
            const failure = chunk.find(E.isLeft);
            return (
              failure ?? E.right(chunk.map((x) => (x as E.Right<number>).right))
            );
          }),
          true,
        ],
      };
      const name = tc.draw(gs.sampledFrom(Object.keys(utilities)), "utility");
      const [utility, expected, oneToOne] = utilities[name];
      const limit = tc.draw(limitsFor(expected.length), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const inParallel = oneToOne ? view : bagOf;
      const build = () =>
        pipe(
          failingSource(xs, failAt, delaysFor(tc, xs.length + 1)),
          utility,
          AIE.tryCatch((e) => (e as Error).message),
        );

      expect(
        await withDeadline(pipe(build(), AI.toArraySeq())()),
      ).toStrictEqual(expected);
      expect(
        inParallel(
          await withDeadline(
            pipe(build(), AI.toArrayPar(limit, { keepOrder }))(),
          ),
        ),
      ).toStrictEqual(inParallel(expected));
    }));

  test("Iterable utilities, from a single-use source, read no further than they must", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const n = tc.draw(countsFor(xs.length), "n");
      let reads = 0;
      function* generate() {
        for (const x of xs) {
          reads++;
          yield x;
        }
      }
      // how many elements a reader that stops after position i has read
      const through = (i: number) => Math.min(i + 1, xs.length);
      const firstFail = xs.findIndex((x) => !p(x));
      const firstPass = xs.findIndex(p);
      const until = (i: number) => (i === -1 ? xs.length : through(i));

      const utilities: Record<string, () => [unknown, unknown, number]> = {
        takeLeft: () => [
          Array.from(I.takeLeft(n)(generate())),
          xs.slice(0, Math.max(0, normal(n))),
          Math.min(Math.max(0, normal(n)), xs.length),
        ],
        dropLeft: () => [
          Array.from(I.dropLeft(n)(generate())),
          RA.dropLeft(n)(xs),
          xs.length,
        ],
        takeLeftWhile: () => [
          Array.from(I.takeLeftWhile(p)(generate())),
          RA.takeLeftWhile(p)(xs),
          until(firstFail),
        ],
        dropLeftWhile: () => [
          Array.from(I.dropLeftWhile(p)(generate())),
          RA.dropLeftWhile(p)(xs),
          xs.length,
        ],
        scanLeft: () => [
          Array.from(
            I.scanLeft(0, (b: number, a: number) => b - a)(generate()),
          ),
          RA.scanLeft(0, (b: number, a: number) => b - a)(xs),
          xs.length,
        ],
        chunksOf: () => [
          Array.from(I.chunksOf(Number.isNaN(n) ? 1 : n)(generate())),
          RA.chunksOf(Number.isNaN(n) ? 1 : n)(xs),
          xs.length,
        ],
        zip: () => [
          Array.from(I.zip(xs.slice(1))(generate())),
          RA.zip(xs, xs.slice(1)),
          xs.length,
        ],
        concat: () => [
          Array.from(
            pipe(generate(), I.concat([1, 2]), I.append(3), I.prepend(0)),
          ),
          [0, ...xs, 1, 2, 3],
          xs.length,
        ],
        findFirst: () => [
          I.findFirst(p)(generate()),
          RA.findFirst(p)(xs),
          until(firstPass),
        ],
        findFirstMap: () => [
          I.findFirstMap((x: number) => (p(x) ? O.some(-x) : O.none))(
            generate(),
          ),
          RA.findFirstMap((x: number) => (p(x) ? O.some(-x) : O.none))(xs),
          until(firstPass),
        ],
        some: () => [I.some(p)(generate()), xs.some(p), until(firstPass)],
        every: () => [I.every(p)(generate()), xs.every(p), until(firstFail)],
        head: () => [I.head(generate()), RA.head(xs), Math.min(1, xs.length)],
      };
      const name = tc.draw(gs.sampledFrom(Object.keys(utilities)), "utility");
      const [actual, expected, read] = utilities[name]();

      expect(actual).toStrictEqual(expected);
      expect(reads).toBe(read);
    });
  });
});
