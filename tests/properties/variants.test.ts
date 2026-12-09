import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import type * as T from "fp-ts/Task";
import { identity, pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import {
  delaysFor,
  drawFunction,
  drawOrder,
  drawPredicate,
  drawSource,
  drawSourceKind,
  hops,
  limitsFor,
  sorted,
  sourceOf,
  values,
  withDeadline,
} from "./support";

// Property 5 of MM-1101: the filter*, *Task and *WithIndex variants agree
// with Array, read in order and under parallel folds. Every task finishes
// after a number of hops set by its value, so tasks started in order finish
// out of order.

const later =
  <B>(a: number, b: B): T.Task<B> =>
  async () => {
    await hops(Math.abs(a) % 3);
    return b;
  };

const unsigned = (n: number) => n + 0;

// Order-insensitive comparison for values of any shape.
const canonical = (xs: ReadonlyArray<unknown>) =>
  xs.map((x) => JSON.stringify(x)).sort();

interface Variant {
  apply: (fa: AsyncIterable<number>) => AsyncIterable<number>;
  model: (xs: Array<number>) => Array<number>;
  // gives one output per input, so a parallel fold with keepOrder keeps the
  // source order
  oneToOne: boolean;
}

const variants = (
  f: (n: number) => number,
  p: (n: number) => boolean,
): Record<string, Variant> => ({
  mapWithIndex: {
    apply: AI.mapWithIndex((i, a: number) => f(a) + i * 100),
    model: (xs) => xs.map((a, i) => f(a) + i * 100),
    oneToOne: true,
  },
  filterWithIndex: {
    apply: AI.filterWithIndex((i, a: number) => p(a + i)),
    model: (xs) => xs.filter((a, i) => p(a + i)),
    oneToOne: false,
  },
  filterTask: {
    apply: AI.filterTask((a: number) => later(a, p(a))),
    model: (xs) => xs.filter(p),
    oneToOne: false,
  },
  filterTaskWithIndex: {
    apply: AI.filterTaskWithIndex((i, a: number) => later(a, p(a + i))),
    model: (xs) => xs.filter((a, i) => p(a + i)),
    oneToOne: false,
  },
  filterMapWithIndex: {
    apply: AI.filterMapWithIndex((i, a: number) =>
      p(a + i) ? O.some(f(a) + i * 100) : O.none,
    ),
    model: (xs) => xs.flatMap((a, i) => (p(a + i) ? [f(a) + i * 100] : [])),
    oneToOne: false,
  },
  filterMapTask: {
    apply: AI.filterMapTask((a: number) =>
      later(a, p(a) ? O.some(f(a)) : O.none),
    ),
    model: (xs) => xs.flatMap((a) => (p(a) ? [f(a)] : [])),
    oneToOne: false,
  },
  filterMapTaskWithIndex: {
    apply: AI.filterMapTaskWithIndex((i, a: number) =>
      later(a, p(a + i) ? O.some(f(a) + i * 100) : O.none),
    ),
    model: (xs) => xs.flatMap((a, i) => (p(a + i) ? [f(a) + i * 100] : [])),
    oneToOne: false,
  },
  flatMapTask: {
    apply: AI.flatMapTask((a: number) => later(a, f(a))),
    model: (xs) => xs.map(f),
    oneToOne: true,
  },
  flatMapTaskWithIndex: {
    apply: AI.flatMapTaskWithIndex((i, a: number) => later(a, f(a) + i * 100)),
    model: (xs) => xs.map((a, i) => f(a) + i * 100),
    oneToOne: true,
  },
  tapTask: {
    apply: AI.tapTask((a: number) => later(a, f(a))),
    model: identity,
    oneToOne: true,
  },
  flatMapWithIndex: {
    apply: AI.flatMapWithIndex((i, a: number) =>
      AI.fromIterable(p(a + i) ? [f(a) + i * 100, a] : []),
    ),
    model: (xs) => xs.flatMap((a, i) => (p(a + i) ? [f(a) + i * 100, a] : [])),
    oneToOne: false,
  },
  flatMapIO: {
    apply: AI.flatMapIO((a: number) => () => f(a)),
    model: (xs) => xs.map(f),
    oneToOne: true,
  },
  transformTask: {
    apply: AI.transformTask(
      (a: number) => later(a, p(a) ? O.some(f(a)) : O.none),
      () => later(1, 1000),
    ),
    model: (xs) => [...xs.flatMap((a) => (p(a) ? [f(a)] : [])), 1000],
    oneToOne: false,
  },
});

const names = Object.keys(variants(identity, () => true));

describe("AsyncIterable variants agree with Array", () => {
  test.each(names)("%s, read in order", (name) =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const { apply, model } = variants(drawFunction(tc), drawPredicate(tc))[
        name
      ];
      const source = drawSource(tc, xs);

      const out = await withDeadline(pipe(source, apply, AI.toArraySeq())());

      expect(out).toStrictEqual(model(xs));
    }),
  );

  // The index a *WithIndex variant passes is the element's position in the
  // source, whatever order parallel pulls finish in.
  test.each(names)("%s, under toArrayPar", (name) =>
    hegel.testAsync(async (tc) => {
      const xs = tc.draw(values, "xs");
      const { apply, model, oneToOne } = variants(
        drawFunction(tc),
        drawPredicate(tc),
      )[name];
      const limit = tc.draw(limitsFor(xs.length), "limit");
      const { keepOrder } = drawOrder(tc);
      const source = drawSource(tc, xs);

      const out = await withDeadline(
        pipe(source, apply, AI.toArrayPar(limit, { keepOrder }))(),
      );

      if (oneToOne && keepOrder) {
        expect(out).toStrictEqual(model(xs));
      } else {
        // a stable sort keeps -0 and +0 in input order, so compare without the sign
        expect(sorted(out.map(unsigned))).toStrictEqual(
          sorted(model(xs).map(unsigned)),
        );
      }
    }),
  );
});

describe("constructors from tasks agree with Array", () => {
  const counts = gs.oneOf(
    gs.integers({ minValue: 0, maxValue: 8 }),
    gs.integers({ minValue: 9, maxValue: 300 }),
  );

  const constructors = {
    makeByTaskWithIndex: (n: number, f: (n: number) => number) =>
      AI.makeByTaskWithIndex((i) => later(i, i < n ? O.some(f(i)) : O.none)),
    makeByTask: (n: number, f: (n: number) => number) => {
      let calls = 0;
      return AI.makeByTask(() => {
        const i = calls++;
        return later(i, i < n ? O.some(f(i)) : O.none);
      });
    },
    unfoldTask: (n: number, f: (n: number) => number) =>
      AI.unfoldTask(0, (i: number) =>
        later(i, i < n ? O.some([f(i), i + 1] as const) : O.none),
      ),
  };

  test.each(Object.keys(constructors) as Array<keyof typeof constructors>)(
    "%s, read in order and under toArrayPar",
    (name) =>
      hegel.testAsync(async (tc) => {
        const n = tc.draw(counts, "n");
        const f = drawFunction(tc);
        const limit = tc.draw(limitsFor(n), "limit");
        const { keepOrder, view } = drawOrder(tc);
        const expected = Array.from({ length: n }, (_, i) => f(i));

        expect(
          await withDeadline(pipe(constructors[name](n, f), AI.toArraySeq())()),
        ).toStrictEqual(expected);
        expect(
          view(
            await withDeadline(
              pipe(
                constructors[name](n, f),
                AI.toArrayPar(limit, { keepOrder }),
              )(),
            ),
          ),
        ).toStrictEqual(view(expected));
      }),
  );
});

// AsyncIterableEither and AsyncIterableOption variants, against the Array of
// Eithers or Options they should produce. Folding with AI.toArray* keeps
// every Left and None, so the whole stream is compared.

const toEither =
  (q: (n: number) => boolean) =>
  (x: number): E.Either<string, number> =>
    q(x) ? E.left(`left ${String(x)}`) : E.right(x);

const toOption =
  (q: (n: number) => boolean) =>
  (x: number): O.Option<number> =>
    q(x) ? O.none : O.some(x);

interface Lifted<F> {
  apply: (fa: AsyncIterable<F>) => AsyncIterable<F>;
  model: (xs: Array<F>) => Array<F>;
  oneToOne: boolean;
}

const eitherVariants = (
  f: (n: number) => number,
  p: (n: number) => boolean,
): Record<string, Lifted<E.Either<string, number>>> => {
  const keep = (i: number, a: number) => p(a + i);
  const filtered = (xs: Array<E.Either<string, number>>) =>
    xs.filter((x, i) => E.isLeft(x) || keep(i, x.right));
  const filterMapped = (
    xs: Array<E.Either<string, number>>,
  ): Array<E.Either<string, number>> =>
    xs.flatMap((x, i): Array<E.Either<string, number>> => {
      if (E.isLeft(x)) {
        return [x];
      }
      return keep(i, x.right) ? [E.right(f(x.right))] : [];
    });

  return {
    filterWithIndex: {
      apply: AIE.filterWithIndex(keep),
      model: filtered,
      oneToOne: false,
    },
    filterTaskWithIndex: {
      apply: AIE.filterTaskWithIndex((i, a: number) => later(a, keep(i, a))),
      model: filtered,
      oneToOne: false,
    },
    filterTaskEitherWithIndex: {
      apply: AIE.filterTaskEitherWithIndex((i, a: number) =>
        later(a, E.right(keep(i, a))),
      ),
      model: filtered,
      oneToOne: false,
    },
    filterMapTaskWithIndex: {
      apply: AIE.filterMapTaskWithIndex((i, a: number) =>
        later(a, keep(i, a) ? O.some(f(a)) : O.none),
      ),
      model: filterMapped,
      oneToOne: false,
    },
    filterMapTaskEitherWithIndex: {
      apply: AIE.filterMapTaskEitherWithIndex((i, a: number) =>
        later(a, E.right(keep(i, a) ? O.some(f(a)) : O.none)),
      ),
      model: filterMapped,
      oneToOne: false,
    },
    flatMapTask: {
      apply: AIE.flatMapTask((a: number) => later(a, f(a))),
      model: (xs) => xs.map(E.map(f)),
      oneToOne: true,
    },
    flatMapTaskEither: {
      apply: AIE.flatMapTaskEither((a: number) =>
        later(a, p(a) ? E.right(f(a)) : E.left(`failed ${String(a)}`)),
      ),
      model: (xs) =>
        xs.map(
          E.flatMap((a) =>
            p(a) ? E.right(f(a)) : E.left(`failed ${String(a)}`),
          ),
        ),
      oneToOne: true,
    },
    flatMapTaskOption: {
      apply: AIE.flatMapTaskOption(
        (a: number) => later(a, p(a) ? O.some(f(a)) : O.none),
        () => "none",
      ),
      model: (xs) =>
        xs.map(E.flatMap((a) => (p(a) ? E.right(f(a)) : E.left("none")))),
      oneToOne: true,
    },
    tapTaskEither: {
      apply: AIE.tapTaskEither((a: number) =>
        later(a, p(a) ? E.right(f(a)) : E.left(`tap ${String(a)}`)),
      ),
      model: (xs) =>
        xs.map(
          E.flatMap((a) => (p(a) ? E.right(a) : E.left(`tap ${String(a)}`))),
        ),
      oneToOne: true,
    },
    tapErrorTask: {
      apply: AIE.tapErrorTask((e: string) => later(e.length, e)),
      model: identity,
      oneToOne: true,
    },
    mapWithIndex: {
      apply: AIE.mapWithIndex((i, a: number) => f(a) + i * 100),
      model: (xs) =>
        xs.map((x, i) =>
          pipe(
            x,
            E.map((a) => f(a) + i * 100),
          ),
        ),
      oneToOne: true,
    },
    flatMapTaskWithIndex: {
      apply: AIE.flatMapTaskWithIndex((i, a: number) =>
        later(a, f(a) + i * 100),
      ),
      model: (xs) =>
        xs.map((x, i) =>
          pipe(
            x,
            E.map((a) => f(a) + i * 100),
          ),
        ),
      oneToOne: true,
    },
    flatMapWithIndex: {
      apply: AIE.flatMapWithIndex((i, a: number) =>
        keep(i, a)
          ? AIE.rightIterable<string, number>([f(a), a])
          : AIE.left<string, number>(`flat ${String(i)}`),
      ),
      model: (xs) =>
        xs.flatMap((x, i): Array<E.Either<string, number>> => {
          if (E.isLeft(x)) {
            return [x];
          }
          return keep(i, x.right)
            ? [E.right(f(x.right)), E.right(x.right)]
            : [E.left(`flat ${String(i)}`)];
        }),
      oneToOne: false,
    },
  };
};

const optionVariants = (
  f: (n: number) => number,
  p: (n: number) => boolean,
): Record<string, Lifted<O.Option<number>>> => {
  const keep = (i: number, a: number) => p(a + i);
  const filtered = (xs: Array<O.Option<number>>) =>
    xs.filter((x, i) => O.isNone(x) || keep(i, x.value));
  const filterMapped = (xs: Array<O.Option<number>>) =>
    xs.flatMap((x, i): Array<O.Option<number>> => {
      if (O.isNone(x)) {
        return [x];
      }
      return keep(i, x.value) ? [O.some(f(x.value))] : [];
    });
  const indexed = (xs: Array<O.Option<number>>) =>
    xs.map((x, i) =>
      pipe(
        x,
        O.map((a) => f(a) + i * 100),
      ),
    );

  return {
    filterWithIndex: {
      apply: AIO.filterWithIndex(keep),
      model: filtered,
      oneToOne: false,
    },
    filterTaskWithIndex: {
      apply: AIO.filterTaskWithIndex((i, a: number) => later(a, keep(i, a))),
      model: filtered,
      oneToOne: false,
    },
    filterMapWithIndex: {
      apply: AIO.filterMapWithIndex((i, a: number) =>
        keep(i, a) ? O.some(f(a)) : O.none,
      ),
      model: filterMapped,
      oneToOne: false,
    },
    filterMapTaskWithIndex: {
      apply: AIO.filterMapTaskWithIndex((i, a: number) =>
        later(a, keep(i, a) ? O.some(f(a)) : O.none),
      ),
      model: filterMapped,
      oneToOne: false,
    },
    mapWithIndex: {
      apply: AIO.mapWithIndex((i, a: number) => f(a) + i * 100),
      model: indexed,
      oneToOne: true,
    },
    flatMapTaskWithIndex: {
      apply: AIO.flatMapTaskWithIndex((i, a: number) =>
        later(a, f(a) + i * 100),
      ),
      model: indexed,
      oneToOne: true,
    },
    flatMapWithIndex: {
      apply: AIO.flatMapWithIndex((i, a: number) =>
        keep(i, a) ? AIO.someIterable([f(a), a]) : AIO.none(),
      ),
      model: (xs) =>
        xs.flatMap((x, i): Array<O.Option<number>> => {
          if (O.isNone(x)) {
            return [x];
          }
          return keep(i, x.value) ? [O.some(f(x.value)), x] : [O.none];
        }),
      oneToOne: false,
    },
    flatMapTask: {
      apply: AIO.flatMapTask((a: number) => later(a, f(a))),
      model: (xs) => xs.map(O.map(f)),
      oneToOne: true,
    },
    flatMapTaskOption: {
      apply: AIO.flatMapTaskOption((a: number) =>
        later(a, p(a) ? O.some(f(a)) : O.none),
      ),
      model: (xs) => xs.map(O.flatMap((a) => (p(a) ? O.some(f(a)) : O.none))),
      oneToOne: true,
    },
    flatMapTaskEither: {
      apply: AIO.flatMapTaskEither((a: number) =>
        later(a, p(a) ? E.right(f(a)) : E.left("no")),
      ),
      model: (xs) => xs.map(O.flatMap((a) => (p(a) ? O.some(f(a)) : O.none))),
      oneToOne: true,
    },
    tapTaskOption: {
      apply: AIO.tapTaskOption((a: number) =>
        later(a, p(a) ? O.some(f(a)) : O.none),
      ),
      model: (xs) => xs.map(O.flatMap((a) => (p(a) ? O.some(a) : O.none))),
      oneToOne: true,
    },
    tapTaskEither: {
      apply: AIO.tapTaskEither((a: number) =>
        later(a, p(a) ? E.right(f(a)) : E.left("no")),
      ),
      model: (xs) => xs.map(O.flatMap((a) => (p(a) ? O.some(a) : O.none))),
      oneToOne: true,
    },
  };
};

function liftedProperties<F>(
  label: string,
  table: (
    f: (n: number) => number,
    p: (n: number) => boolean,
  ) => Record<string, Lifted<F>>,
  lift: (q: (n: number) => boolean) => (x: number) => F,
) {
  describe(`${label} variants agree with Array`, () => {
    test.each(Object.keys(table(identity, () => true)))(
      "%s, read in order and under toArrayPar",
      (name) =>
        hegel.testAsync(async (tc) => {
          const xs = tc.draw(values, "xs").map(lift(drawPredicate(tc, "q")));
          const { apply, model, oneToOne } = table(
            drawFunction(tc),
            drawPredicate(tc),
          )[name];
          const limit = tc.draw(limitsFor(xs.length), "limit");
          const { keepOrder } = drawOrder(tc);
          const kind = drawSourceKind(tc);
          const delays = delaysFor(tc, xs.length);
          const expected = model(xs);

          expect(
            await withDeadline(
              pipe(sourceOf(kind, xs, delays), apply, AI.toArraySeq())(),
            ),
          ).toStrictEqual(expected);

          const par = await withDeadline(
            pipe(
              sourceOf(kind, xs, delays),
              apply,
              AI.toArrayPar(limit, { keepOrder }),
            )(),
          );
          if (oneToOne && keepOrder) {
            expect(par).toStrictEqual(expected);
          } else {
            expect(canonical(par)).toStrictEqual(canonical(expected));
          }
        }),
    );
  });
}

liftedProperties("AsyncIterableEither", eitherVariants, toEither);
liftedProperties("AsyncIterableOption", optionVariants, toOption);
