import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import { getAsyncIteratorNextTask } from "../../lib/AsyncIterableReduce";
import {
  Bag,
  bagOf,
  delaysFor,
  drawExpansion,
  drawFunction,
  drawOrder,
  drawPredicate,
  drawSource,
  drawSourceKind,
  hops,
  InOrder,
  isSubBag,
  limitsFor,
  pullSource,
  sameValueZero,
  sorted,
  sourceOf,
  values,
  withDeadline,
} from "./support";

// Property 1 of MM-1101: every combinator agrees with its Array equivalent.

describe("AsyncIterable agrees with Array", () => {
  test("map", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.map(f), AI.toArraySeq())(),
      );

      expect(out).toStrictEqual(xs.map(f));
    }));

  test("mapWithIndex", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = (i: number, a: number) => i * 100 + a;
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.mapWithIndex(f), AI.toArraySeq())(),
      );

      expect(out).toStrictEqual(xs.map((a, i) => f(i, a)));
    }));

  test("filter", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.filter(p), AI.toArraySeq())(),
      );

      expect(out).toStrictEqual(xs.filter(p));
    }));

  test("filterMap", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const f = drawFunction(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(
          source,
          AI.filterMap((a: number) => (p(a) ? O.some(f(a)) : O.none)),
          AI.toArraySeq(),
        )(),
      );

      expect(out).toStrictEqual(xs.filter(p).map(f));
    }));

  test("flatMap", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const g = drawExpansion(tc);
      const inner = drawSourceKind(tc, "inner source");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(
          source,
          AI.flatMap((a: number) => sourceOf(inner, g(a))),
          AI.toArraySeq(),
        )(),
      );

      expect(out).toStrictEqual(xs.flatMap(g));
    }));

  test("flatMapIterable", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const g = drawExpansion(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.flatMapIterable(g), AI.toArraySeq())(),
      );

      expect(out).toStrictEqual(xs.flatMap(g));
    }));

  test("flatMapIterable reports errors and goes on, like flatMap over fromIterable", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const fails = drawPredicate(tc, "fails");
      const g = drawFunction(tc, "g");
      const f = (a: number): Iterable<number> => {
        if (fails(a)) {
          throw new Error(`no ${String(a)}`);
        }
        return Array.from({ length: Math.abs(g(a)) % 4 }, (_, i) => a + i);
      };

      // pulls one at a time until the end, recording values and errors
      const outcomes = async (fb: AsyncIterable<number>) => {
        const next = getAsyncIteratorNextTask(fb);
        const out: Array<number | string> = [];
        for (let i = 0; i <= xs.length * 4; i++) {
          const outcome = await next().then(
            (b) => (O.isSome(b) ? b.value : "end"),
            (error: unknown) => (error as Error).message,
          );
          out.push(outcome);
          if (outcome === "end") {
            break;
          }
        }
        return out;
      };

      const out = await withDeadline(
        outcomes(pipe(drawSource(tc, xs), AI.flatMapIterable(f))),
      );

      expect(out).toStrictEqual([
        ...xs.flatMap((a): Array<number | string> =>
          fails(a) ? [`no ${String(a)}`] : [...f(a)],
        ),
        "end",
      ]);
    }));

  test("uniq", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.uniq(N.Eq), AI.toArraySeq())(),
      );

      // N.Eq is ===: -0 and 0 are duplicates, and NaN is never one
      expect(out).toStrictEqual(
        xs.filter((x, i) => !xs.slice(0, i).some((y) => N.Eq.equals(y, x))),
      );
    }));

  test("uniqBy keeps the first element with each key", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.uniqBy(f), AI.toArraySeq())(),
      );

      // keys compare as a Set compares them: NaN is a duplicate of NaN
      expect(out).toStrictEqual(
        xs.filter(
          (x, i) => !xs.slice(0, i).some((y) => sameValueZero(f(y), f(x))),
        ),
      );
    }));

  test("uniqBy under toArrayPar keeps one element per key", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.uniqBy(f), AI.toArrayPar(limit))(),
      );

      // a Set stores -0 as +0, so both sides go through one
      const keys = new Set(xs.map(f));
      expect(out).toHaveLength(keys.size);
      expect(sorted([...new Set(out.map(f))])).toStrictEqual(sorted([...keys]));
    }));

  test("foldMapPar", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(
          source,
          AI.foldMapPar(Bag, limit)((n: number) => [f(n)]),
        )(),
      );

      // combined in the order pulls finish: a commutative monoid's result
      expect(out).toStrictEqual(sorted(xs.map(f)));
    }));

  test("foldMapSeq combines in source order, for any monoid", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(
          source,
          AI.foldMapSeq(InOrder)((n: number) => [f(n)]),
        )(),
      );

      expect(out).toStrictEqual(xs.map(f));
    }));

  // MM-1177: with keepOrder, foldMapPar combines in the order pulls started,
  // which for a source read directly is source order: foldMapSeq's result
  // for any monoid, whatever order the pulls finish in.
  test("foldMapPar with keepOrder combines in source order, for any monoid", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const taskDelays = delaysFor(tc, xs.length);

      const out = await withDeadline(
        pipe(
          drawSource(tc, xs),
          AI.mapWithIndex((i, n: number) => [i, n] as const),
          AI.flatMapTask(([i, n]) => async () => {
            await hops(taskDelays[i] ?? 0);
            return n;
          }),
          AI.foldMapPar(InOrder, limit, { keepOrder: true })((n: number) => [
            f(n),
          ]),
        )(),
      );

      expect(out).toStrictEqual(xs.map(f));
    }));
});

describe("parallel folds collect every element", () => {
  test("toArrayPar, ignoring order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(pipe(source, AI.toArrayPar(limit))());

      expect(sorted(out)).toStrictEqual(sorted(xs));
    }));

  test("filter under toArrayPar, ignoring order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.filter(p), AI.toArrayPar(limit))(),
      );

      expect(sorted(out)).toStrictEqual(sorted(xs.filter(p)));
    }));

  test("flatMap under toArrayPar, ignoring order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const g = drawExpansion(tc);
      const inner = drawSourceKind(tc, "inner source");
      const waits = delaysFor(tc, xs.length);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(
          source,
          AI.mapWithIndex((i, a: number) => [i, a] as const),
          AI.flatMap(([i, a]) => {
            const items = g(a);
            return sourceOf(
              inner,
              items,
              Array.from({ length: items.length + 1 }, () => waits[i]),
            );
          }),
          AI.toArrayPar(limit),
        )(),
      );

      expect(sorted(out)).toStrictEqual(sorted(xs.flatMap(g)));
    }));

  // MM-1167: with keepOrder, flatMap hands values out in source order under
  // any limit, even when later inner iterables answer first.
  test("flatMap with keepOrder under toArrayPar keeps source order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const g = drawExpansion(tc);
      const inner = drawSourceKind(tc, "inner source");
      // how long each inner iterable's elements take, by its source position
      const waits = delaysFor(tc, xs.length);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(
          source,
          AI.mapWithIndex((i, a: number) => [i, a] as const),
          AI.flatMap(
            ([i, a]) => {
              const items = g(a);
              return sourceOf(
                inner,
                items,
                Array.from({ length: items.length + 1 }, () => waits[i]),
              );
            },
            { keepOrder: true },
          ),
          AI.toArrayPar(limit),
        )(),
      );

      expect(out).toStrictEqual(xs.flatMap(g));
    }));

  // MM-1167: flatMap used to keep a read on the oldest inner iterable for
  // every waiting pull, so each inner iterable's end cost up to the limit in
  // wasted pulls. An inner iterable now gets one read at first and one more
  // for every value it brings.
  test("flatMap pulls an inner iterable at most twice its length, plus one", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const g = drawExpansion(tc);
      const waits = delaysFor(tc, xs.length);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const keepOrder = tc.draw(gs.booleans(), "keepOrder");
      const source = drawSource(tc, xs);
      const pulls = xs.map(() => 0);

      const out = await withDeadline(
        pipe(
          source,
          AI.mapWithIndex((i, a: number) => [i, a] as const),
          AI.flatMap(
            ([i, a]) => {
              const items = g(a);
              return AI.makeByTaskWithIndex((j) => {
                pulls[i]++;
                return async () => {
                  await hops(waits[i]);
                  return j < items.length ? O.some(items[j]) : O.none;
                };
              });
            },
            { keepOrder },
          ),
          AI.toArrayPar(limit),
        )(),
      );

      expect(sorted(out)).toStrictEqual(sorted(xs.flatMap(g)));
      xs.forEach((a, i) => {
        expect(pulls[i]).toBeLessThanOrEqual(2 * g(a).length + 1);
      });
    }));

  // MM-1098: toArrayPar is documented as order-preserving but returns
  // completion order. Flip to `test` when that ticket is fixed.
  // MM-1111: flatMap, and everything built on it, used to hang on an empty
  // source.
  test.each([
    ["flatMap", AI.flatMap((a: number) => AI.of(a))],
    ["flatMapIterable", AI.flatMapIterable((a: number) => [a])],
    ["tap", AI.tap((a: number) => AI.of(a))],
  ] as const)("%s over an empty source settles (MM-1111)", async (_, f) => {
    const out = await withDeadline(
      pipe(pullSource<number>([]), f, AI.toArraySeq())(),
    );

    expect(out).toStrictEqual([]);
  });

  // toArrayPar used to return completion order (MM-1098); since MM-1177 it
  // keeps source order when asked.
  test("toArrayPar with keepOrder keeps source order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, AI.toArrayPar(limit, { keepOrder: true }))(),
      );

      expect(out).toStrictEqual(xs);
    }));

  test("toArrayPar keeps source order when asked, with tasks finishing out of order", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const f = drawFunction(tc);
      const taskDelays = delaysFor(tc, xs.length);

      const out = await withDeadline(
        pipe(
          drawSource(tc, xs),
          AI.mapWithIndex((i, n: number) => [i, n] as const),
          AI.flatMapTask(([i, n]) => async () => {
            await hops(taskDelays[i] ?? 0);
            return f(n);
          }),
          AI.toArrayPar(limit, { keepOrder }),
        )(),
      );

      expect(view(out)).toStrictEqual(view(xs.map(f)));
    }));
});

describe("AsyncIterableEither stops at the first Left", () => {
  test("map then toArraySeq", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const lefts = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "lefts",
      );
      const f = drawFunction(tc);
      const items = xs.map((n, i): E.Either<string, number> =>
        lefts[i] ? E.left(`e${i}`) : E.right(n),
      );
      const source = drawSource(tc, items);

      const out = await withDeadline(
        pipe(source, AIE.map(f), AIE.toArraySeq())(),
      );

      const firstLeft = items.find(E.isLeft);
      expect(out).toStrictEqual(firstLeft ?? E.right(xs.map(f)));
    }));

  // toArrayPar used to return any of the Lefts, in completion order
  // (MM-1098); since MM-1177 it gives toArraySeq's result when asked.
  test("toArrayPar with keepOrder gives the same result as toArraySeq", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const lefts = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "lefts",
      );
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const items = xs.map((n, i): E.Either<string, number> =>
        lefts[i] ? E.left(`e${String(i)}`) : E.right(n),
      );
      const source = drawSource(tc, items);

      const out = await withDeadline(
        pipe(source, AIE.toArrayPar(limit, { keepOrder: true }))(),
      );

      expect(out).toStrictEqual(items.find(E.isLeft) ?? E.right(xs));
    }));

  // Without keepOrder the fold stops at the first Left to arrive, which can
  // be any of them, and collects the Rights as their pulls finish.
  test("toArrayPar by default gives one of the Lefts, or every Right", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const lefts = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "lefts",
      );
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const items = xs.map((n, i): E.Either<string, number> =>
        lefts[i] ? E.left(`e${String(i)}`) : E.right(n),
      );
      const source = drawSource(tc, items);

      const out = await withDeadline(pipe(source, AIE.toArrayPar(limit))());

      if (items.some(E.isLeft)) {
        expect(items.filter(E.isLeft)).toContainEqual(out);
      } else {
        expect(pipe(out, E.map(bagOf))).toStrictEqual(E.right(bagOf(xs)));
      }
    }));
});

describe("AsyncIterableOption stops at the first None", () => {
  test("map then toArraySeq", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const nones = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "nones",
      );
      const f = drawFunction(tc);
      const items = xs.map((n, i) => (nones[i] ? O.none : O.some(n)));
      const source = drawSource(tc, items);

      const out = await withDeadline(
        pipe(source, AIO.map(f), AIO.toArraySeq())(),
      );

      const end = items.findIndex(O.isNone);
      expect(out).toStrictEqual(
        xs.slice(0, end === -1 ? xs.length : end).map(f),
      );
    }));

  test("toArrayPar with keepOrder gives the same result as toArraySeq", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const nones = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "nones",
      );
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const items = xs.map((n, i) => (nones[i] ? O.none : O.some(n)));
      const source = drawSource(tc, items);

      const out = await withDeadline(
        pipe(source, AIO.toArrayPar(limit, { keepOrder: true }))(),
      );

      const end = items.findIndex(O.isNone);
      expect(out).toStrictEqual(xs.slice(0, end === -1 ? xs.length : end));
    }));

  // Without keepOrder the fold stops at the first None to arrive and keeps
  // the values that arrived before it: some of the Somes, in any order.
  test("toArrayPar by default gives Somes that arrived before a None", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const nones = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "nones",
      );
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const items = xs.map((n, i) => (nones[i] ? O.none : O.some(n)));
      const source = drawSource(tc, items);

      const out = await withDeadline(pipe(source, AIO.toArrayPar(limit))());

      const somes = xs.filter((_, i) => !nones[i]);
      if (items.some(O.isNone)) {
        expect(isSubBag(out, somes)).toBe(true);
      } else {
        expect(bagOf(out)).toStrictEqual(bagOf(xs));
      }
    }));
});

// MM-1189: the indexed flatMap and the reduce folds.

describe("AsyncIterable flatMapWithIndex and reduce folds", () => {
  test("flatMapWithIndex passes each element's source position", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const g = drawExpansion(tc);
      const inner = drawSourceKind(tc, "inner source");
      const waits = delaysFor(tc, xs.length);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const keepOrder = tc.draw(gs.booleans(), "flatMap keepOrder");
      const source = drawSource(tc, xs);
      const expand = (i: number, a: number) => g(a).map((b) => b + i * 1000);

      const out = await withDeadline(
        pipe(
          source,
          AI.flatMapWithIndex(
            (i, a: number) => {
              const items = expand(i, a);
              return sourceOf(
                inner,
                items,
                Array.from({ length: items.length + 1 }, () => waits[i]),
              );
            },
            { keepOrder },
          ),
          AI.toArrayPar(limit),
        )(),
      );

      const expected = xs.flatMap((a, i) => expand(i, a));
      if (keepOrder) {
        expect(out).toStrictEqual(expected);
      } else {
        expect(bagOf(out)).toStrictEqual(bagOf(expected));
      }
    }));

  // reduceWithIndexPar reduces every element once, with the index its pull
  // started in; with keepOrder it reduces in that order, which for a source
  // read directly is source order: reduceWithIndexSeq's result.
  test("reduceWithIndexPar reduces each element once, in order when asked", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const taskDelays = delaysFor(tc, xs.length);
      const pairs = (
        b: Array<readonly [number, number]>,
        i: number,
        a: number,
      ) => [...b, [i, f(a)] as const];

      const out = await withDeadline(
        pipe(
          drawSource(tc, xs),
          AI.mapWithIndex((i, n: number) => [i, n] as const),
          AI.flatMapTask(([i, n]) => async () => {
            await hops(taskDelays[i] ?? 0);
            return n;
          }),
          AI.reduceWithIndexPar(
            [] as Array<readonly [number, number]>,
            (i, b, a: number) => pairs(b, i, a),
            limit,
            { keepOrder },
          ),
        )(),
      );

      const expected = xs.map((a, i) => [i, f(a)] as const);
      expect(view(out)).toStrictEqual(view(expected));
      expect(
        await withDeadline(
          pipe(
            drawSource(tc, xs, "seq source"),
            AI.reduceWithIndexSeq(
              [] as Array<readonly [number, number]>,
              (i, b, a: number) => pairs(b, i, a),
            ),
          )(),
        ),
      ).toStrictEqual(expected);
    }));
});

describe("AsyncIterableEither folds stop at the first Left", () => {
  const draw = (tc: hegel.TestCase) => {
    const xs = tc.draw(values, "xs");
    const lefts = tc.draw(
      gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
      "lefts",
    );
    const items = xs.map((n, i): E.Either<string, number> =>
      lefts[i] ? E.left(`e${String(i)}`) : E.right(n),
    );
    return { xs, items };
  };

  test("foldMapSeq and foldMapPar with keepOrder give the first Left, or every Right in order", () =>
    hegel.testAsync(async (tc) => {
      const { xs, items } = draw(tc);
      const f = drawFunction(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const expected = pipe(
        items.find(E.isLeft) ?? E.right(xs),
        E.map((ys) => ys.map(f)),
      );

      expect(
        await withDeadline(
          pipe(
            drawSource(tc, items),
            AIE.foldMapSeq(InOrder)((n: number) => [f(n)]),
          )(),
        ),
      ).toStrictEqual(expected);
      expect(
        await withDeadline(
          pipe(
            drawSource(tc, items, "par source"),
            AIE.foldMapPar(InOrder, limit, { keepOrder: true })((n: number) => [
              f(n),
            ]),
          )(),
        ),
      ).toStrictEqual(expected);
    }));

  test("reducePar by default gives one of the Lefts, or every Right", () =>
    hegel.testAsync(async (tc) => {
      const { xs, items } = draw(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");

      const out = await withDeadline(
        pipe(
          drawSource(tc, items),
          AIE.reducePar(
            [] as Array<number>,
            (b, n: number) => [...b, n],
            limit,
          ),
        )(),
      );

      if (items.some(E.isLeft)) {
        expect(items.filter(E.isLeft)).toContainEqual(out);
      } else {
        expect(pipe(out, E.map(bagOf))).toStrictEqual(E.right(bagOf(xs)));
      }
    }));
});

describe("AsyncIterableOption folds stop at the first None", () => {
  const draw = (tc: hegel.TestCase) => {
    const xs = tc.draw(values, "xs");
    const nones = tc.draw(
      gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
      "nones",
    );
    const items = xs.map((n, i) => (nones[i] ? O.none : O.some(n)));
    return { xs, nones, items };
  };

  test("foldMapSeq and foldMapPar with keepOrder combine the Somes before the first None, in order", () =>
    hegel.testAsync(async (tc) => {
      const { xs, items } = draw(tc);
      const f = drawFunction(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const end = items.findIndex(O.isNone);
      const expected = xs.slice(0, end === -1 ? xs.length : end).map(f);

      expect(
        await withDeadline(
          pipe(
            drawSource(tc, items),
            AIO.foldMapSeq(InOrder)((n: number) => [f(n)]),
          )(),
        ),
      ).toStrictEqual(expected);
      expect(
        await withDeadline(
          pipe(
            drawSource(tc, items, "par source"),
            AIO.foldMapPar(InOrder, limit, { keepOrder: true })((n: number) => [
              f(n),
            ]),
          )(),
        ),
      ).toStrictEqual(expected);
    }));

  test("reducePar by default reduces Somes that arrived before a None", () =>
    hegel.testAsync(async (tc) => {
      const { xs, nones, items } = draw(tc);
      const limit = tc.draw(limitsFor(xs.length), "limit");

      const out = await withDeadline(
        pipe(
          drawSource(tc, items),
          AIO.reducePar(
            [] as Array<number>,
            (b, n: number) => [...b, n],
            limit,
          ),
        )(),
      );

      if (items.some(O.isNone)) {
        expect(
          isSubBag(
            out,
            xs.filter((_, i) => !nones[i]),
          ),
        ).toBe(true);
      } else {
        expect(bagOf(out)).toStrictEqual(bagOf(xs));
      }
    }));
});

// MM-1190: alt concatenates; orElse and the Option alt replace each Left or
// None, as flatMap replaces each value.

describe("alt and orElse agree with Array", () => {
  test("AsyncIterable alt concatenates, in order under keepOrder", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const ys = tc.draw(values, "ys");
      const limit = tc.draw(limitsFor(xs.length + ys.length), "limit");
      const { keepOrder, view } = drawOrder(tc);
      const expected = [...xs, ...ys];
      const build = (label: string) =>
        pipe(
          drawSource(tc, xs, `${label} first`),
          AI.alt(() => drawSource(tc, ys, `${label} second`)),
        );

      expect(
        await withDeadline(pipe(build("seq"), AI.toArraySeq())()),
      ).toStrictEqual(expected);
      expect(
        view(
          await withDeadline(
            pipe(build("par"), AI.toArrayPar(limit, { keepOrder }))(),
          ),
        ),
      ).toStrictEqual(view(expected));
    }));

  test("AsyncIterableEither orElse replaces each Left with onLeft's elements", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const lefts = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "lefts",
      );
      const g = drawExpansion(tc);
      const q = drawPredicate(tc, "q");
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const items = xs.map((n, i): E.Either<number, number> =>
        lefts[i] ? E.left(n) : E.right(n),
      );
      const recover = (e: number): Array<E.Either<number, number>> =>
        g(e).map((n) => (q(n) ? E.left(n) : E.right(n)));
      const inner = drawSourceKind(tc, "inner source");
      const expected = items.flatMap((x) =>
        E.isLeft(x) ? recover(x.left) : [x],
      );
      const build = (label: string) =>
        pipe(
          drawSource(tc, items, label),
          AIE.orElse((e: number) => sourceOf(inner, recover(e))),
        );

      expect(
        await withDeadline(pipe(build("seq source"), AI.toArraySeq())()),
      ).toStrictEqual(expected);
      expect(
        bagOf(
          await withDeadline(pipe(build("par source"), AI.toArrayPar(limit))()),
        ),
      ).toStrictEqual(bagOf(expected));
    }));

  test("AsyncIterableOption alt replaces each None with second's elements", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const nones = tc.draw(
        gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
        "nones",
      );
      const ys = tc.draw(values, "ys");
      const q = drawPredicate(tc, "q");
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const items = xs.map((n, i) => (nones[i] ? O.none : O.some(n)));
      const second = ys.map((n) => (q(n) ? O.none : O.some(n)));
      const inner = drawSourceKind(tc, "inner source");
      const expected = items.flatMap((x) => (O.isNone(x) ? second : [x]));
      const build = (label: string) =>
        pipe(
          drawSource(tc, items, label),
          AIO.alt(() => sourceOf(inner, second)),
        );

      expect(
        await withDeadline(pipe(build("seq source"), AI.toArraySeq())()),
      ).toStrictEqual(expected);
      expect(
        bagOf(
          await withDeadline(pipe(build("par source"), AI.toArrayPar(limit))()),
        ),
      ).toStrictEqual(bagOf(expected));
    }));
});
