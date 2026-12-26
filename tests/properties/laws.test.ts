import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as O from "fp-ts/Option";
import { flow, identity, pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import * as I from "../../lib/Iterable";
import {
  drawExpansion,
  drawFunction,
  drawPredicate,
  drawSources,
  elements,
  factors,
  limits,
  sorted,
  values,
  withDeadline,
} from "./support";

// Property 4 of MM-1101: the AsyncIterable instances obey the type-class
// laws, comparing both sides with toArraySeq. Sources are single-use, so each
// side builds its own.

const run = <A>(fa: AsyncIterable<A>) => withDeadline(AI.toArraySeq<A>()(fa)());

describe("Functor", () => {
  test("identity", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");

      expect(await run(pipe(src(xs), AI.map(identity)))).toStrictEqual(
        await run(src(xs)),
      );
    }));

  test("composition", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");

      expect(await run(pipe(src(xs), AI.map(flow(f, g))))).toStrictEqual(
        await run(pipe(src(xs), AI.map(f), AI.map(g))),
      );
    }));
});

describe("Monad", () => {
  test("left identity", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const a = tc.draw(elements, "a");
      const g = drawExpansion(tc);
      const f = (n: number) => src(g(n));

      expect(await run(pipe(AI.of(a), AI.flatMap(f)))).toStrictEqual(
        await run(f(a)),
      );
    }));

  test("right identity", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");

      expect(
        await run(
          pipe(
            src(xs),
            AI.flatMap((n: number) => AI.of(n)),
          ),
        ),
      ).toStrictEqual(await run(src(xs)));
    }));

  test("associativity", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const fx = drawExpansion(tc, "f");
      const gx = drawExpansion(tc, "g");
      const f = (n: number) => src(fx(n));
      const g = (n: number) => src(gx(n));

      expect(
        await run(pipe(src(xs), AI.flatMap(f), AI.flatMap(g))),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AI.flatMap((n: number) => pipe(f(n), AI.flatMap(g))),
          ),
        ),
      );
    }));
});

describe("Apply", () => {
  const drawFunctions = (tc: hegel.TestCase) => {
    const count = tc.draw(gs.integers({ minValue: 1, maxValue: 3 }), "fs");
    return Array.from({ length: count }, (_, i) => (n: number) => n * 10 + i);
  };

  test("ap applies every function to every value, ignoring order", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const fs = drawFunctions(tc);

      const out = await run(pipe(src(fs), AI.ap(src(xs))));

      expect(sorted(out)).toStrictEqual(sorted(fs.flatMap((f) => xs.map(f))));
    }));

  // ap used to keep `i`, `a` and `justStarted` in shared closure state, so
  // concurrent pulls raced: no values, one function and limit 2 gave [NaN]
  // (MM-1102).
  test("ap under toArrayPar, ignoring order", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const fs = drawFunctions(tc);
      const limit = tc.draw(limits, "limit");

      const out = await withDeadline(
        pipe(src(fs), AI.ap(src(xs)), AI.toArrayPar(limit))(),
      );

      expect(sorted(out)).toStrictEqual(sorted(fs.flatMap((f) => xs.map(f))));
    }));

  // Functions first, like Array.ap and Iterable.ap (MM-1102).
  test("ap agrees with flatMap", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const fs = drawFunctions(tc);

      expect(await run(pipe(src(fs), AI.ap(src(xs))))).toStrictEqual(
        await run(
          pipe(
            src(fs),
            AI.flatMap((f: (n: number) => number) => pipe(src(xs), AI.map(f))),
          ),
        ),
      );
    }));

  // ap with no functions used to reject (MM-1112).
  test("ap with no functions gives nothing", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");

      expect(
        await run(pipe(src<(n: number) => number>([]), AI.ap(src(xs)))),
      ).toStrictEqual([]);
    }));
});

// AsyncIterableEither and AsyncIterableOption: the sources mix in Lefts and
// Nones, and both sides are folded with AI.toArraySeq so every Left and
// None is compared too.

const toEither =
  (q: (n: number) => boolean) =>
  (x: number): E.Either<string, number> =>
    q(x) ? E.left(`left ${String(x)}`) : E.right(x);

const toOption =
  (q: (n: number) => boolean) =>
  (x: number): O.Option<number> =>
    q(x) ? O.none : O.some(x);

describe("AsyncIterableEither laws", () => {
  const draw = (tc: hegel.TestCase) =>
    tc.draw(values, "xs").map(toEither(drawPredicate(tc, "q")));
  const expand = (tc: hegel.TestCase, label: string) => {
    const g = drawExpansion(tc, label);
    const q = drawPredicate(tc, `${label} fails`);
    const src = drawSources(tc, `${label} source`);
    return (n: number) => src(g(n).map(toEither(q)));
  };

  test("Functor identity and composition", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");

      expect(await run(pipe(src(xs), AIE.map(identity)))).toStrictEqual(xs);
      expect(await run(pipe(src(xs), AIE.map(flow(f, g))))).toStrictEqual(
        await run(pipe(src(xs), AIE.map(f), AIE.map(g))),
      );
    }));

  test("Monad identities", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const a = tc.draw(elements, "a");
      const f = expand(tc, "f");

      expect(await run(pipe(AIE.of(a), AIE.flatMap(f)))).toStrictEqual(
        await run(f(a)),
      );
      expect(
        await run(
          pipe(
            src(xs),
            AIE.flatMap((n: number) => AIE.of(n)),
          ),
        ),
      ).toStrictEqual(xs);
    }));

  test("Monad associativity", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const f = expand(tc, "f");
      const g = expand(tc, "g");

      expect(
        await run(pipe(src(xs), AIE.flatMap(f), AIE.flatMap(g))),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AIE.flatMap((n: number) => pipe(f(n), AIE.flatMap(g))),
          ),
        ),
      );
    }));

  // fp-ts's EitherT ap turns a Left function into one Left per value, so the
  // functions are all Rights here; the values still carry Lefts.
  test("ap agrees with flatMap", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const count = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), "fs");
      const fs = Array.from({ length: count }, (_, i) =>
        E.right((n: number) => n * 10 + i),
      );

      expect(await run(pipe(src(fs), AIE.ap(src(xs))))).toStrictEqual(
        await run(
          pipe(
            src(fs),
            AIE.flatMap((f: (n: number) => number) =>
              pipe(src(xs), AIE.map(f)),
            ),
          ),
        ),
      );
    }));
});

describe("AsyncIterableOption laws", () => {
  const draw = (tc: hegel.TestCase) =>
    tc.draw(values, "xs").map(toOption(drawPredicate(tc, "q")));
  const expand = (tc: hegel.TestCase, label: string) => {
    const g = drawExpansion(tc, label);
    const q = drawPredicate(tc, `${label} fails`);
    const src = drawSources(tc, `${label} source`);
    return (n: number) => src(g(n).map(toOption(q)));
  };

  test("Functor identity and composition", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");

      expect(await run(pipe(src(xs), AIO.map(identity)))).toStrictEqual(xs);
      expect(await run(pipe(src(xs), AIO.map(flow(f, g))))).toStrictEqual(
        await run(pipe(src(xs), AIO.map(f), AIO.map(g))),
      );
    }));

  test("Monad identities", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const a = tc.draw(elements, "a");
      const f = expand(tc, "f");

      expect(await run(pipe(AIO.of(a), AIO.flatMap(f)))).toStrictEqual(
        await run(f(a)),
      );
      expect(
        await run(
          pipe(
            src(xs),
            AIO.flatMap((n: number) => AIO.of(n)),
          ),
        ),
      ).toStrictEqual(xs);
    }));

  test("Monad associativity", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const f = expand(tc, "f");
      const g = expand(tc, "g");

      expect(
        await run(pipe(src(xs), AIO.flatMap(f), AIO.flatMap(g))),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AIO.flatMap((n: number) => pipe(f(n), AIO.flatMap(g))),
          ),
        ),
      );
    }));

  test("ap agrees with flatMap", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = draw(tc);
      const count = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), "fs");
      const fs = Array.from({ length: count }, (_, i) =>
        O.some((n: number) => n * 10 + i),
      );

      expect(await run(pipe(src(fs), AIO.ap(src(xs))))).toStrictEqual(
        await run(
          pipe(
            src(fs),
            AIO.flatMap((f: (n: number) => number) =>
              pipe(src(xs), AIO.map(f)),
            ),
          ),
        ),
      );
    }));
});

// The sync Iterable instances, compared as arrays.

describe("Iterable laws", () => {
  const list = <A>(fa: Iterable<A>) => Array.from(fa);

  test("Functor identity and composition", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");

      expect(list(pipe(xs, I.map(identity)))).toStrictEqual(xs);
      expect(list(pipe(xs, I.map(flow(f, g))))).toStrictEqual(
        list(pipe(xs, I.map(f), I.map(g))),
      );
    });
  });

  test("Monad identities and associativity", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const a = tc.draw(elements, "a");
      const f = drawExpansion(tc, "f");
      const g = drawExpansion(tc, "g");

      expect(list(pipe(I.of(a), I.flatMap(f)))).toStrictEqual(f(a));
      expect(list(pipe(xs, I.flatMap(I.of)))).toStrictEqual(xs);
      expect(list(pipe(xs, I.flatMap(f), I.flatMap(g)))).toStrictEqual(
        list(
          pipe(
            xs,
            I.flatMap((n: number) => pipe(f(n), I.flatMap(g))),
          ),
        ),
      );
    });
  });

  test("ap agrees with flatMap and with Array.ap", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const count = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), "fs");
      const fs = Array.from(
        { length: count },
        (_, i) => (n: number) => n * 10 + i,
      );

      const out = list(pipe(fs, I.ap(xs)));
      expect(out).toStrictEqual(
        list(
          pipe(
            fs,
            I.flatMap((f) => pipe(xs, I.map(f))),
          ),
        ),
      );
      expect(out).toStrictEqual(fs.flatMap((f) => xs.map(f)));
    });
  });
});

// filter and filterMap relate as fp-ts's Filterable laws say, for
// AsyncIterable and Iterable. Neither module exports a Filterable instance,
// so the laws are checked on the functions.

describe("filtering laws", () => {
  const drawPartial = (tc: hegel.TestCase, label: string) => {
    const p = drawPredicate(tc, `${label} keeps`);
    const f = drawFunction(tc, label);
    return (n: number): O.Option<number> => (p(n) ? O.some(f(n)) : O.none);
  };

  test("AsyncIterable", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc, "p");
      const f = drawPartial(tc, "f");
      const g = drawPartial(tc, "g");

      // identity
      expect(await run(pipe(src(xs), AI.filterMap(O.some)))).toStrictEqual(xs);
      // composition
      expect(
        await run(pipe(src(xs), AI.filterMap(f), AI.filterMap(g))),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AI.filterMap((n: number) => pipe(f(n), O.flatMap(g))),
          ),
        ),
      );
      // filter is filterMap with fromPredicate
      expect(await run(pipe(src(xs), AI.filter(p)))).toStrictEqual(
        await run(pipe(src(xs), AI.filterMap(O.fromPredicate(p)))),
      );
    }));

  test("Iterable", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const p = drawPredicate(tc, "p");
      const f = drawPartial(tc, "f");
      const g = drawPartial(tc, "g");
      const list = <A>(fa: Iterable<A>) => Array.from(fa);

      expect(list(pipe(xs, I.filterMap(O.some)))).toStrictEqual(xs);
      expect(list(pipe(xs, I.filterMap(f), I.filterMap(g)))).toStrictEqual(
        list(
          pipe(
            xs,
            I.filterMap((n: number) => pipe(f(n), O.flatMap(g))),
          ),
        ),
      );
      expect(list(pipe(xs, I.filter(p)))).toStrictEqual(
        list(pipe(xs, I.filterMap(O.fromPredicate(p)))),
      );
    });
  });
});

// MM-1190: Alt (associativity, distributivity over map) for every module,
// and Alternative (identities, distributivity of ap, annihilation) for the
// modules whose alt concatenates. AsyncIterableOption's alt replaces each
// None, so its zero, a single None, is the identity of alt, but ap does not
// distribute over it: it has no Alternative instance.

describe("Alt and Alternative laws", () => {
  const drawFunctions = (tc: hegel.TestCase, label: string) => {
    const count = tc.draw(gs.integers({ minValue: 0, maxValue: 3 }), label);
    return Array.from(
      { length: count },
      (_, i) => (n: number) => n * 10 + i + (label === "gs" ? 5 : 0),
    );
  };

  test("AsyncIterable Alt", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const ys = tc.draw(values, "ys");
      const zs = tc.draw(values, "zs");
      const f = drawFunction(tc, "f");

      // associativity
      expect(
        await run(
          pipe(
            src(xs),
            AI.alt(() => src(ys)),
            AI.alt(() => src(zs)),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AI.alt(() =>
              pipe(
                src(ys),
                AI.alt(() => src(zs)),
              ),
            ),
          ),
        ),
      );
      // distributivity
      expect(
        await run(
          pipe(
            src(xs),
            AI.alt(() => src(ys)),
            AI.map(f),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AI.map(f),
            AI.alt(() => pipe(src(ys), AI.map(f))),
          ),
        ),
      );
    }));

  test("AsyncIterable Alternative", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const xs = tc.draw(values, "xs");
      const fs = drawFunctions(tc, "fs");
      const gs_ = drawFunctions(tc, "gs");

      // identities
      expect(
        await run(
          pipe(
            AI.zero<number>(),
            AI.alt(() => src(xs)),
          ),
        ),
      ).toStrictEqual(xs);
      expect(
        await run(
          pipe(
            src(xs),
            AI.alt(() => AI.zero()),
          ),
        ),
      ).toStrictEqual(xs);
      // distributivity
      expect(
        await run(
          pipe(
            src(fs),
            AI.alt(() => src(gs_)),
            AI.ap(src(xs)),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(fs),
            AI.ap(src(xs)),
            AI.alt(() => pipe(src(gs_), AI.ap(src(xs)))),
          ),
        ),
      );
      // annihilation
      expect(
        await run(pipe(AI.zero<(n: number) => number>(), AI.ap(src(xs)))),
      ).toStrictEqual([]);
    }));

  test("AsyncIterableEither Alt", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const draw = (label: string) =>
        tc
          .draw(factors, label)
          .map(toEither(drawPredicate(tc, `${label} lefts`)));
      const xs = draw("xs");
      const ys = draw("ys");
      const zs = draw("zs");
      const f = drawFunction(tc, "f");

      expect(
        await run(
          pipe(
            src(xs),
            AIE.alt(() => src(ys)),
            AIE.alt(() => src(zs)),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AIE.alt(() =>
              pipe(
                src(ys),
                AIE.alt(() => src(zs)),
              ),
            ),
          ),
        ),
      );
      expect(
        await run(
          pipe(
            src(xs),
            AIE.alt(() => src(ys)),
            AIE.map(f),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AIE.map(f),
            AIE.alt(() => pipe(src(ys), AIE.map(f))),
          ),
        ),
      );
    }));

  test("AsyncIterableOption Alt, with zero as the identity of alt", () =>
    hegel.testAsync(async (tc) => {
      const src = drawSources(tc);
      const draw = (label: string) =>
        tc
          .draw(factors, label)
          .map(toOption(drawPredicate(tc, `${label} nones`)));
      const xs = draw("xs");
      const ys = draw("ys");
      const zs = draw("zs");
      const f = drawFunction(tc, "f");

      expect(
        await run(
          pipe(
            src(xs),
            AIO.alt(() => src(ys)),
            AIO.alt(() => src(zs)),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AIO.alt(() =>
              pipe(
                src(ys),
                AIO.alt(() => src(zs)),
              ),
            ),
          ),
        ),
      );
      expect(
        await run(
          pipe(
            src(xs),
            AIO.alt(() => src(ys)),
            AIO.map(f),
          ),
        ),
      ).toStrictEqual(
        await run(
          pipe(
            src(xs),
            AIO.map(f),
            AIO.alt(() => pipe(src(ys), AIO.map(f))),
          ),
        ),
      );
      expect(
        await run(
          pipe(
            AIO.zero<number>(),
            AIO.alt(() => src(xs)),
          ),
        ),
      ).toStrictEqual(xs);
      expect(await run(pipe(src(xs), AIO.alt(AIO.zero)))).toStrictEqual(xs);
    }));

  test("Iterable Alt and Alternative", () => {
    hegel.test((tc) => {
      const list = <A>(fa: Iterable<A>) => Array.from(fa);
      const xs = tc.draw(values, "xs");
      const ys = tc.draw(values, "ys");
      const zs = tc.draw(values, "zs");
      const f = drawFunction(tc, "f");
      const fs = drawFunctions(tc, "fs");
      const gs_ = drawFunctions(tc, "gs");

      expect(
        list(
          pipe(
            xs,
            I.alt(() => ys),
            I.alt(() => zs),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            xs,
            I.alt(() =>
              pipe(
                ys,
                I.alt(() => zs),
              ),
            ),
          ),
        ),
      );
      expect(
        list(
          pipe(
            xs,
            I.alt(() => ys),
            I.map(f),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            xs,
            I.map(f),
            I.alt(() => pipe(ys, I.map(f))),
          ),
        ),
      );
      expect(
        list(
          pipe(
            I.zero<number>(),
            I.alt(() => xs),
          ),
        ),
      ).toStrictEqual(xs);
      expect(list(pipe(xs, I.alt(I.zero)))).toStrictEqual(xs);
      expect(
        list(
          pipe(
            fs,
            I.alt(() => gs_),
            I.ap(xs),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            fs,
            I.ap(xs),
            I.alt(() => pipe(gs_, I.ap(xs))),
          ),
        ),
      );
      expect(
        list(pipe(I.zero<(n: number) => number>(), I.ap(xs))),
      ).toStrictEqual([]);
    });
  });
});
