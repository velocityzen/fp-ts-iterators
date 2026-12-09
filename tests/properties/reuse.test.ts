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
import * as I from "../../lib/Iterable";
import {
  delaysFor,
  drawExpansion,
  drawFunction,
  drawPredicate,
  limits,
  pullSource,
  sorted,
  values,
  withDeadline,
} from "./support";

// Property 2 of MM-1101: running the same value twice gives the same result.
// Sources are single-use by design, so each run gets a fresh source; what is
// reused is the folder, the combinator or the sync Iterable.

const folders = {
  toArraySeq: () => AI.toArraySeq<number>(),
  toArrayPar: (limit: number) => AI.toArrayPar<number>(limit),
  toIterableSeq: () => AI.toIterableSeq<number>(),
  toIterablePar: (limit: number) => AI.toIterablePar<number>(limit),
};

describe("reuse", () => {
  test("a hoisted folder gives each run its own result", () =>
    hegel.testAsync(async (tc) => {
      const name = tc.draw(
        gs.sampledFrom(Object.keys(folders) as Array<keyof typeof folders>),
        "folder",
      );
      const collect = folders[name](tc.draw(limits, "limit"));
      const xs = tc.draw(values, "xs");
      const ys = tc.draw(values, "ys");

      const a = await withDeadline(
        collect(pullSource(xs, delaysFor(tc, xs.length)))(),
      );
      const b = await withDeadline(
        collect(pullSource(ys, delaysFor(tc, ys.length)))(),
      );

      expect(sorted(Array.from(a))).toStrictEqual(sorted(xs));
      expect(sorted(Array.from(b))).toStrictEqual(sorted(ys));
    }));

  test("a sync Iterable gives the same values when iterated twice", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const p = drawPredicate(tc);
      const g = drawExpansion(tc);
      const combinators: Record<
        string,
        (fa: Iterable<number>) => Iterable<number>
      > = {
        map: I.map(f),
        mapWithIndex: I.mapWithIndex((i: number, a: number) => i + a),
        filter: I.filter(p),
        filterWithIndex: I.filterWithIndex((i: number, _: number) => i < 2),
        filterMapWithIndex: I.filterMapWithIndex((i: number, a: number) =>
          i < 2 ? O.some(a) : O.none,
        ),
        flatMap: I.flatMap(g),
        uniq: I.uniq(N.Eq),
        uniqBy: I.uniqBy(f),
      };
      const name = tc.draw(
        gs.sampledFrom(Object.keys(combinators)),
        "combinator",
      );
      const iterable = (combinators[name] ?? I.map(f))(xs);

      expect([...iterable]).toStrictEqual([...iterable]);
    });
  });
});

// Do used to be one native async generator, so the first pipeline built from
// it consumed it for every later one (MM-1095).
describe("Do can start two pipelines", () => {
  test("AsyncIterable", async () => {
    const build = () =>
      pipe(
        AI.Do,
        AI.bind("a", () => AI.of(1)),
        AI.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
  });

  test("AsyncIterableEither", async () => {
    const build = () =>
      pipe(
        AIE.Do,
        AIE.bind("a", () => AIE.of(1)),
        AIE.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual(E.right([{ a: 1 }]));
    expect(await withDeadline(build()())).toStrictEqual(E.right([{ a: 1 }]));
  });

  test("AsyncIterableOption", async () => {
    const build = () =>
      pipe(
        AIO.Do,
        AIO.bind("a", () => AIO.of(1)),
        AIO.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
  });

  test("let and apS", async () => {
    const build = () =>
      pipe(
        AI.Do,
        AI.let("a", () => 1),
        AI.apS("b", AI.of(2)),
        AI.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual([{ a: 1, b: 2 }]);
    expect(await withDeadline(build()())).toStrictEqual([{ a: 1, b: 2 }]);
  });
});

describe("a source built from values starts any number of pipelines", () => {
  test("fromIterable gives every pipeline all of its values", () =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc);
      const limit = tc.draw(limits, "limit");
      const source = AI.fromIterable(xs);

      const seq = await withDeadline(
        pipe(source, AI.map(f), AI.toArraySeq())(),
      );
      const par = await withDeadline(
        pipe(source, AI.map(f), AI.toArrayPar(limit))(),
      );

      expect(seq).toStrictEqual(xs.map(f));
      expect(sorted(par)).toStrictEqual(sorted(xs.map(f)));
    }));

  test("of gives every pipeline its value", () =>
    hegel.testAsync(async (tc) => {
      const x = tc.draw(gs.integers({ minValue: -20, maxValue: 20 }), "x");
      const g = drawExpansion(tc);
      const source = AI.of(x);

      for (let run = 0; run < 2; run++) {
        expect(
          await withDeadline(
            pipe(
              source,
              AI.flatMap((n: number) => AI.fromIterable(g(n))),
              AI.toArraySeq(),
            )(),
          ),
        ).toStrictEqual(g(x));
      }
    }));
});
