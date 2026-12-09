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

// MM-1095: Do is `of({})`, and `of` returns a single native async generator,
// so the first pipeline built from Do consumes it for every later one. The
// second pipeline then hangs, because bind over an empty source never settles
// (MM-1111). Flip to `test` when MM-1095 is fixed.
describe("Do can start two pipelines (MM-1095)", () => {
  test.fails("AsyncIterable", async () => {
    const build = () =>
      pipe(
        AI.Do,
        AI.bind("a", () => AI.of(1)),
        AI.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
  });

  test.fails("AsyncIterableEither", async () => {
    const build = () =>
      pipe(
        AIE.Do,
        AIE.bind("a", () => AIE.of(1)),
        AIE.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual(E.right([{ a: 1 }]));
    expect(await withDeadline(build()())).toStrictEqual(E.right([{ a: 1 }]));
  });

  test.fails("AsyncIterableOption", async () => {
    const build = () =>
      pipe(
        AIO.Do,
        AIO.bind("a", () => AIO.of(1)),
        AIO.toArraySeq(),
      );

    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
    expect(await withDeadline(build()())).toStrictEqual([{ a: 1 }]);
  });
});
