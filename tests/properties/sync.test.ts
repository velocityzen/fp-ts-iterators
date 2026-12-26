import * as hegel from "@hegeldev/hegel";
import * as gs from "@hegeldev/hegel/generators";
import * as E from "fp-ts/Either";
import * as IOE from "fp-ts/IOEither";
import * as O from "fp-ts/Option";
import * as T from "fp-ts/Task";
import * as TE from "fp-ts/TaskEither";
import { pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../../lib/AsyncIterable";
import * as AIE from "../../lib/AsyncIterableEither";
import * as AIO from "../../lib/AsyncIterableOption";
import * as I from "../../lib/Iterable";
import * as IE from "../../lib/IterableEither";
import * as IO from "../../lib/IterableOption";
import {
  drawExpansion,
  drawFunction,
  drawPredicate,
  factors,
  InOrder,
  values,
  withDeadline,
} from "./support";

// MM-1193: IterableEither is the sync twin of AsyncIterableEither, so every
// combinator gives, element for element and Lefts included, what its twin
// gives read one pull at a time. A drawn chain of combinators runs through
// both; the folds are checked against the array model.

type Ei = E.Either<string, number>;

const toEither =
  (q: (n: number) => boolean) =>
  (x: number): Ei =>
    q(x) ? E.left(`left ${String(x)}`) : E.right(x);

const syncKinds = [
  "array",
  "restartable generator",
  "single-use generator",
] as const;

type SyncKind = (typeof syncKinds)[number];

function syncSourceOf<A>(kind: SyncKind, items: ReadonlyArray<A>): Iterable<A> {
  switch (kind) {
    case "array":
      return items;
    case "restartable generator":
      return {
        *[Symbol.iterator]() {
          yield* items;
        },
      };
    case "single-use generator":
      return (function* () {
        yield* items;
      })();
  }
}

// one combinator, through the sync module and through its async twin
interface Twin<X> {
  readonly sync: (fa: Iterable<X>) => Iterable<X>;
  readonly async: (fa: AsyncIterable<X>) => AsyncIterable<X>;
}

type Table<X> = Record<string, (tc: hegel.TestCase, label: string) => Twin<X>>;

// every combinator runs in every test case, so each is reached as often as
// the chain below reaches all of them together
async function agreeAlone<X>(
  tc: hegel.TestCase,
  items: ReadonlyArray<X>,
  table: Table<X>,
): Promise<void> {
  const kind = tc.draw(gs.sampledFrom(syncKinds), "sync source");

  for (const name of Object.keys(table)) {
    const op = table[name](tc, name);
    const expected = await withDeadline(
      AI.toArraySeq<X>()(op.async(AI.fromIterable(items)))(),
    );

    expect(Array.from(op.sync(syncSourceOf(kind, items))), name).toStrictEqual(
      expected,
    );
  }
}

async function agreeChain<X>(
  tc: hegel.TestCase,
  items: ReadonlyArray<X>,
  table: Table<X>,
): Promise<void> {
  const kind = tc.draw(gs.sampledFrom(syncKinds), "sync source");
  const count = tc.draw(gs.integers({ minValue: 1, maxValue: 4 }), "ops");
  const chain = Array.from({ length: count }, (_, k) => {
    const name = tc.draw(gs.sampledFrom(Object.keys(table)), `op ${String(k)}`);
    return table[name](tc, `op ${String(k)}`);
  });

  const sync = chain.reduce<Iterable<X>>(
    (fa, op) => op.sync(fa),
    syncSourceOf(kind, items),
  );
  const async = chain.reduce<AsyncIterable<X>>(
    (fa, op) => op.async(fa),
    AI.fromIterable(items),
  );
  const expected = await withDeadline(AI.toArraySeq<X>()(async)());

  expect(Array.from(sync)).toStrictEqual(expected);
  if (kind !== "single-use generator") {
    // a pipeline over a restartable source reads it again
    expect(Array.from(sync)).toStrictEqual(expected);
  }
}

// each operation draws what it needs; inner iterables are arrays on the sync
// side and AI.fromIterable of the same array on the async side
const operations: Table<Ei> = {
  map: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    return { sync: IE.map(f), async: AIE.map(f) };
  },
  mapWithIndex: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const g = (i: number, n: number) => f(n) + i;
    return { sync: IE.mapWithIndex(g), async: AIE.mapWithIndex(g) };
  },
  mapError: () => {
    const g = (e: string) => `${e}!`;
    return { sync: IE.mapError(g), async: AIE.mapError(g) };
  },
  mapBoth: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const g = (e: string) => `${e}?`;
    return { sync: IE.mapBoth(g, f), async: AIE.mapBoth(g, f) };
  },
  flatMap: (tc, label) => {
    const inner = drawInner(tc, label);
    return {
      sync: IE.flatMap(inner),
      async: AIE.flatMap((n: number) => AI.fromIterable(inner(n))),
    };
  },
  flatMapWithIndex: (tc, label) => {
    const inner = drawInner(tc, label);
    return {
      sync: IE.flatMapWithIndex((i, n: number) => inner(n + i)),
      async: AIE.flatMapWithIndex((i, n: number) =>
        AI.fromIterable(inner(n + i)),
      ),
    };
  },
  flatMapIterable: (tc, label) => {
    const g = drawExpansion(tc, `${label} g`);
    return { sync: IE.flatMapIterable(g), async: AIE.flatMapIterable(g) };
  },
  flatMapEither: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number): Ei => (q(n) ? E.left(`fe ${n}`) : E.right(f(n)));
    return { sync: IE.flatMapEither(g), async: AIE.flatMapEither(g) };
  },
  flatMapOption: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? O.none : O.some(n));
    const onNone = () => "none";
    return {
      sync: IE.flatMapOption(g, onNone),
      async: AIE.flatMapOption(g, onNone),
    };
  },
  flatMapNullable: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? null : n);
    const onNull = (n: number) => `null ${n}`;
    return {
      sync: IE.flatMapNullable(g, onNull),
      async: AIE.flatMapNullable(g, onNull),
    };
  },
  "flatMapIO against flatMapTask": (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    return {
      sync: IE.flatMapIO((n: number) => () => f(n)),
      async: AIE.flatMapTask((n: number) => T.of(f(n))),
    };
  },
  "flatMapIOEither against flatMapTaskEither": (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    return {
      sync: IE.flatMapIOEither((n: number) =>
        q(n) ? IOE.left(`io ${n}`) : IOE.right(n),
      ),
      async: AIE.flatMapTaskEither((n: number) =>
        q(n) ? TE.left(`io ${n}`) : TE.right(n),
      ),
    };
  },
  filter: (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    return { sync: IE.filter(p), async: AIE.filter(p) };
  },
  filterWithIndex: (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    const g = (i: number, n: number) => p(n + i);
    return { sync: IE.filterWithIndex(g), async: AIE.filterWithIndex(g) };
  },
  filterMap: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? O.none : O.some(f(n)));
    return { sync: IE.filterMap(g), async: AIE.filterMap(g) };
  },
  filterMapWithIndex: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (i: number, n: number) => (q(n + i) ? O.none : O.some(n - i));
    return {
      sync: IE.filterMapWithIndex(g),
      async: AIE.filterMapWithIndex(g),
    };
  },
  filterOrElse: (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    const onFalse = (n: number) => `else ${n}`;
    return {
      sync: IE.filterOrElse(p, onFalse),
      async: AIE.filterOrElse(p, onFalse),
    };
  },
  orElse: (tc, label) => {
    const inner = drawInner(tc, label);
    return {
      sync: IE.orElse((e: string) => inner(e.length)),
      async: AIE.orElse((e: string) => AI.fromIterable(inner(e.length))),
    };
  },
  alt: (tc, label) => {
    const ys = tc
      .draw(values, `${label} ys`)
      .map(toEither(drawPredicate(tc, `${label} q`)));
    return {
      sync: IE.alt(() => ys),
      async: AIE.alt(() => AI.fromIterable(ys)),
    };
  },
  "orLeft, IO against Task": () => ({
    sync: IE.orLeft((e: string) => () => `${e}#`),
    async: AIE.orLeft((e: string) => T.of(`${e}#`)),
  }),
  tap: (tc, label) => {
    const inner = drawInner(tc, label);
    return {
      sync: IE.tap(inner),
      async: AIE.tap((n: number) => AI.fromIterable(inner(n))),
    };
  },
  tapEither: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? E.left(`tap ${n}`) : E.right(null));
    return { sync: IE.tapEither(g), async: AIE.tapEither(g) };
  },
  tapError: (tc, label) => {
    const inner = drawInner(tc, label);
    return {
      sync: IE.tapError((e: string) => inner(e.length)),
      async: AIE.tapError((e: string) => AI.fromIterable(inner(e.length))),
    };
  },
  "tapIO and tapErrorIO": () => ({
    sync: (fa) =>
      pipe(
        fa,
        IE.tapIO(() => () => undefined),
        IE.tapErrorIO(() => () => undefined),
      ),
    async: (fa) =>
      pipe(
        fa,
        AIE.tapIO(() => () => undefined),
        AIE.tapErrorIO(() => () => undefined),
      ),
  }),
  "partition, left half": (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    return {
      sync: (fa) => pipe(fa, IE.partition(p)).left,
      async: (fa) => pipe(fa, AIE.partition(p)).left,
    };
  },
  "partition, right half": (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    return {
      sync: (fa) => pipe(fa, IE.partition(p)).right,
      async: (fa) => pipe(fa, AIE.partition(p)).right,
    };
  },
  "partitionMapWithIndex, left half": (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const q = drawPredicate(tc, `${label} q`);
    const g = (i: number, n: number) => (q(n + i) ? E.left(f(n)) : E.right(n));
    return {
      sync: (fa) => pipe(fa, IE.partitionMapWithIndex(g)).left,
      async: (fa) => pipe(fa, AIE.partitionMapWithIndex(g)).left,
    };
  },
  "the stream utilities": (tc, label) => {
    const n = tc.draw(gs.integers({ minValue: -1, maxValue: 6 }), `${label} n`);
    const utility = tc.draw(
      gs.sampledFrom([
        "takeLeft",
        "dropLeft",
        "takeLeftWhile",
        "dropLeftWhile",
      ] as const),
      `${label} utility`,
    );
    switch (utility) {
      case "takeLeft":
        return { sync: I.takeLeft(n), async: AI.takeLeft(n) };
      case "dropLeft":
        return { sync: I.dropLeft(n), async: AI.dropLeft(n) };
      case "takeLeftWhile":
        return {
          sync: I.takeLeftWhile(E.isRight),
          async: AI.takeLeftWhile(E.isRight),
        };
      case "dropLeftWhile":
        return {
          sync: I.dropLeftWhile(E.isRight),
          async: AI.dropLeftWhile(E.isRight),
        };
    }
  },
};

function drawInner(
  tc: hegel.TestCase,
  label: string,
): (n: number) => Array<Ei> {
  const g = drawExpansion(tc, `${label} g`);
  const q = drawPredicate(tc, `${label} inner lefts`);
  return (n) => g(n).map(toEither(q));
}

const drawItems = (tc: hegel.TestCase, label = "xs", from = values) => {
  const xs = tc.draw(from, label);
  const lefts = tc.draw(
    gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
    `${label} lefts`,
  );
  return xs.map((n, i): Ei =>
    lefts[i] ? E.left(`e${String(i)}`) : E.right(n),
  );
};

describe("IterableEither agrees with AsyncIterableEither (MM-1193)", () => {
  test("every combinator alone gives the same elements, Lefts included", () =>
    hegel.testAsync((tc) => agreeAlone(tc, drawItems(tc), operations)));

  test("a drawn chain of combinators gives the same elements, Lefts included", () =>
    hegel.testAsync((tc) => agreeChain(tc, drawItems(tc), operations)));

  test("the folds give every Right in order, or the first Left, as the async folds do", () =>
    hegel.testAsync(async (tc) => {
      const items = drawItems(tc);
      const kind = tc.draw(gs.sampledFrom(syncKinds), "sync source");
      const f = drawFunction(tc);
      const rights = items.flatMap((x) => (E.isRight(x) ? [x.right] : []));
      const firstLeft = items.find(E.isLeft);
      const model = <B>(b: B) => firstLeft ?? E.right(b);
      const source = () => syncSourceOf(kind, items);

      expect(IE.toArray(source())).toStrictEqual(model(rights));
      expect(
        pipe(
          source(),
          IE.reduceWithIndex([] as Array<number>, (i, b, n: number) => [
            ...b,
            i,
            n,
          ]),
        ),
      ).toStrictEqual(
        await withDeadline(
          pipe(
            AI.fromIterable(items),
            AIE.reduceWithIndexSeq([] as Array<number>, (i, b, n: number) => [
              ...b,
              i,
              n,
            ]),
          )(),
        ),
      );
      expect(
        pipe(
          source(),
          IE.foldMap(InOrder)((n: number) => [f(n)]),
        ),
      ).toStrictEqual(model(rights.map(f)));
      expect(
        pipe(
          source(),
          IE.foldMapWithIndex(InOrder)((i, n: number) => [f(n) + i]),
        ),
      ).toStrictEqual(
        await withDeadline(
          pipe(
            AI.fromIterable(items),
            AIE.foldMapWithIndexSeq(InOrder)((i, n: number) => [f(n) + i]),
          )(),
        ),
      );
    }));

  test("the folds read no further than the first Left, and close the source", () => {
    hegel.test((tc) => {
      const items = drawItems(tc);
      const state = { reads: 0, closed: false };
      const source: Iterable<Ei> = {
        *[Symbol.iterator]() {
          try {
            for (const item of items) {
              state.reads++;
              yield item;
            }
          } finally {
            state.closed = true;
          }
        },
      };
      const firstLeft = items.findIndex(E.isLeft);

      IE.toArray(source);

      expect(state.reads).toBe(firstLeft === -1 ? items.length : firstLeft + 1);
      expect(state.closed).toBe(true);
    });
  });
});

describe("IterableEither tryCatch (MM-1193)", () => {
  test("gives the elements before a throw as Rights, then one Left, and closes the source when the reader stops", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const throwsAt = tc.draw(
        gs.oneOf(
          gs.just(undefined),
          gs.integers({ minValue: 0, maxValue: xs.length }),
        ),
        "throws after",
      );
      const stopAt = tc.draw(
        gs.integers({ minValue: 0, maxValue: xs.length + 2 }),
        "reader stops after",
      );
      const state = { closed: false };
      function* generate() {
        try {
          for (const [i, x] of xs.entries()) {
            if (i === throwsAt) {
              throw new Error(`at ${String(i)}`);
            }
            yield x;
          }
          if (throwsAt === xs.length) {
            throw new Error(`at ${String(xs.length)}`);
          }
        } finally {
          state.closed = true;
        }
      }
      const expected: Array<E.Either<string, number>> =
        throwsAt === undefined
          ? xs.map(E.right)
          : [
              ...xs.slice(0, throwsAt).map(E.right),
              E.left(`Error: at ${String(throwsAt)}`),
            ];

      const out: Array<E.Either<string, number>> = [];
      for (const ea of IE.tryCatch<string, number>(String)(generate())) {
        if (out.length === stopAt) {
          break;
        }
        out.push(ea);
      }

      expect(out).toStrictEqual(expected.slice(0, stopAt));
      expect(state.closed).toBe(true);
    });
  });
});

// The sync instances obey the laws as the async ones do; both sides are
// read as arrays.

describe("IterableEither laws (MM-1193)", () => {
  const list = <A>(fa: Iterable<A>) => Array.from(fa);

  test("Functor, Monad and Apply", () => {
    hegel.test((tc) => {
      const xs = drawItems(tc);
      const a = tc.draw(gs.integers({ minValue: -5, maxValue: 5 }), "a");
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");
      const h = drawInner(tc, "h");
      const k = drawInner(tc, "k");

      expect(
        list(
          pipe(
            xs,
            IE.map((n: number) => n),
          ),
        ),
      ).toStrictEqual(xs);
      expect(
        list(
          pipe(
            xs,
            IE.map((n: number) => g(f(n))),
          ),
        ),
      ).toStrictEqual(list(pipe(xs, IE.map(f), IE.map(g))));
      expect(list(pipe(IE.of<string, number>(a), IE.flatMap(h)))).toStrictEqual(
        h(a),
      );
      expect(
        list(
          pipe(
            xs,
            IE.flatMap((n: number) => IE.of(n)),
          ),
        ),
      ).toStrictEqual(xs);
      expect(list(pipe(xs, IE.flatMap(h), IE.flatMap(k)))).toStrictEqual(
        list(
          pipe(
            xs,
            IE.flatMap((n: number) => pipe(h(n), IE.flatMap(k))),
          ),
        ),
      );

      const fs = [E.right(f), E.right(g)];
      expect(list(pipe(fs, IE.ap(xs)))).toStrictEqual(
        list(
          pipe(
            fs,
            IE.flatMap((fn: (n: number) => number) => pipe(xs, IE.map(fn))),
          ),
        ),
      );
    });
  });

  test("Alt associativity and distributivity", () => {
    hegel.test((tc) => {
      const xs = drawItems(tc, "xs", factors);
      const ys = drawItems(tc, "ys", factors);
      const zs = drawItems(tc, "zs", factors);
      const f = drawFunction(tc, "f");

      expect(
        list(
          pipe(
            xs,
            IE.alt(() => ys),
            IE.alt(() => zs),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            xs,
            IE.alt(() =>
              pipe(
                ys,
                IE.alt(() => zs),
              ),
            ),
          ),
        ),
      );
      expect(
        list(
          pipe(
            xs,
            IE.alt(() => ys),
            IE.map(f),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            xs,
            IE.map(f),
            IE.alt(() => pipe(ys, IE.map(f))),
          ),
        ),
      );
    });
  });

  test("Filterable: partition equals the two filters, and compact undoes map(some)", () => {
    hegel.test((tc) => {
      const xs = drawItems(tc);
      const p = drawPredicate(tc);
      const { left, right } = pipe(xs, IE.partition(p));

      expect(list(right)).toStrictEqual(list(pipe(xs, IE.filter(p))));
      expect(list(left)).toStrictEqual(
        list(
          pipe(
            xs,
            IE.filter((n: number) => !p(n)),
          ),
        ),
      );
      expect(list(IE.compact(pipe(xs, IE.map(O.some))))).toStrictEqual(xs);
      expect(list(pipe(xs, IE.filter(p)))).toStrictEqual(
        list(pipe(xs, IE.filterMap(O.fromPredicate(p)))),
      );
    });
  });
});

// MM-1194: IterableOption is the sync twin of AsyncIterableOption, checked
// the same way, with Nones where the Either streams have Lefts.

type Oi = O.Option<number>;

const toOption =
  (q: (n: number) => boolean) =>
  (x: number): Oi =>
    q(x) ? O.none : O.some(x);

function drawInnerOption(
  tc: hegel.TestCase,
  label: string,
): (n: number) => Array<Oi> {
  const g = drawExpansion(tc, `${label} g`);
  const q = drawPredicate(tc, `${label} inner nones`);
  return (n) => g(n).map(toOption(q));
}

const drawOptions = (tc: hegel.TestCase, label = "xs", from = values) => {
  const xs = tc.draw(from, label);
  const nones = tc.draw(
    gs.arrays(gs.booleans(), { minSize: xs.length, maxSize: xs.length }),
    `${label} nones`,
  );
  return xs.map((n, i): Oi => (nones[i] ? O.none : O.some(n)));
};

const optionOperations: Table<Oi> = {
  map: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    return { sync: IO.map(f), async: AIO.map(f) };
  },
  mapWithIndex: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const g = (i: number, n: number) => f(n) + i;
    return { sync: IO.mapWithIndex(g), async: AIO.mapWithIndex(g) };
  },
  flatMap: (tc, label) => {
    const inner = drawInnerOption(tc, label);
    return {
      sync: IO.flatMap(inner),
      async: AIO.flatMap((n: number) => AI.fromIterable(inner(n))),
    };
  },
  flatMapWithIndex: (tc, label) => {
    const inner = drawInnerOption(tc, label);
    return {
      sync: IO.flatMapWithIndex((i, n: number) => inner(n + i)),
      async: AIO.flatMapWithIndex((i, n: number) =>
        AI.fromIterable(inner(n + i)),
      ),
    };
  },
  flatMapIterable: (tc, label) => {
    const g = drawExpansion(tc, `${label} g`);
    return { sync: IO.flatMapIterable(g), async: AIO.flatMapIterable(g) };
  },
  flatMapEither: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? E.left(n) : E.right(f(n)));
    return { sync: IO.flatMapEither(g), async: AIO.flatMapEither(g) };
  },
  flatMapOption: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? O.none : O.some(n));
    return { sync: IO.flatMapOption(g), async: AIO.flatMapOption(g) };
  },
  flatMapNullable: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? undefined : n);
    return { sync: IO.flatMapNullable(g), async: AIO.flatMapNullable(g) };
  },
  "flatMapIO against flatMapTask": (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    return {
      sync: IO.flatMapIO((n: number) => () => f(n)),
      async: AIO.flatMapTask((n: number) => T.of(f(n))),
    };
  },
  filter: (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    return { sync: IO.filter(p), async: AIO.filter(p) };
  },
  filterWithIndex: (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    const g = (i: number, n: number) => p(n + i);
    return { sync: IO.filterWithIndex(g), async: AIO.filterWithIndex(g) };
  },
  filterMap: (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? O.none : O.some(f(n)));
    return { sync: IO.filterMap(g), async: AIO.filterMap(g) };
  },
  filterMapWithIndex: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (i: number, n: number) => (q(n + i) ? O.none : O.some(n - i));
    return {
      sync: IO.filterMapWithIndex(g),
      async: AIO.filterMapWithIndex(g),
    };
  },
  alt: (tc, label) => {
    const ys = tc
      .draw(values, `${label} ys`)
      .map(toOption(drawPredicate(tc, `${label} q`)));
    return {
      sync: IO.alt(() => ys),
      async: AIO.alt(() => AI.fromIterable(ys)),
    };
  },
  tap: (tc, label) => {
    const inner = drawInnerOption(tc, label);
    return {
      sync: IO.tap(inner),
      async: AIO.tap((n: number) => AI.fromIterable(inner(n))),
    };
  },
  tapEither: (tc, label) => {
    const q = drawPredicate(tc, `${label} q`);
    const g = (n: number) => (q(n) ? E.left(n) : E.right(null));
    return { sync: IO.tapEither(g), async: AIO.tapEither(g) };
  },
  tapIO: () => ({
    sync: IO.tapIO(() => () => undefined),
    async: AIO.tapIO(() => () => undefined),
  }),
  "partition, left half": (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    return {
      sync: (fa) => pipe(fa, IO.partition(p)).left,
      async: (fa) => pipe(fa, AIO.partition(p)).left,
    };
  },
  "partition, right half": (tc, label) => {
    const p = drawPredicate(tc, `${label} p`);
    return {
      sync: (fa) => pipe(fa, IO.partition(p)).right,
      async: (fa) => pipe(fa, AIO.partition(p)).right,
    };
  },
  "partitionMapWithIndex, left half": (tc, label) => {
    const f = drawFunction(tc, `${label} f`);
    const q = drawPredicate(tc, `${label} q`);
    const g = (i: number, n: number) => (q(n + i) ? E.left(f(n)) : E.right(n));
    return {
      sync: (fa) => pipe(fa, IO.partitionMapWithIndex(g)).left,
      async: (fa) => pipe(fa, AIO.partitionMapWithIndex(g)).left,
    };
  },
  "the stream utilities": (tc, label) => {
    const n = tc.draw(gs.integers({ minValue: -1, maxValue: 6 }), `${label} n`);
    const utility = tc.draw(
      gs.sampledFrom(["takeLeft", "dropLeft", "takeLeftWhile"] as const),
      `${label} utility`,
    );
    switch (utility) {
      case "takeLeft":
        return { sync: I.takeLeft(n), async: AI.takeLeft(n) };
      case "dropLeft":
        return { sync: I.dropLeft(n), async: AI.dropLeft(n) };
      case "takeLeftWhile":
        return {
          sync: I.takeLeftWhile(O.isSome),
          async: AI.takeLeftWhile(O.isSome),
        };
    }
  },
};

describe("IterableOption agrees with AsyncIterableOption (MM-1194)", () => {
  test("every combinator alone gives the same elements, Nones included", () =>
    hegel.testAsync((tc) => agreeAlone(tc, drawOptions(tc), optionOperations)));

  test("a drawn chain of combinators gives the same elements, Nones included", () =>
    hegel.testAsync((tc) => agreeChain(tc, drawOptions(tc), optionOperations)));

  test("the folds take the values before the first None, as the async folds do", () =>
    hegel.testAsync(async (tc) => {
      const items = drawOptions(tc);
      const kind = tc.draw(gs.sampledFrom(syncKinds), "sync source");
      const f = drawFunction(tc);
      const end = items.findIndex(O.isNone);
      const before = items
        .slice(0, end === -1 ? items.length : end)
        .flatMap((x) => (O.isSome(x) ? [x.value] : []));
      const source = () => syncSourceOf(kind, items);

      expect(IO.toArray(source())).toStrictEqual(before);
      expect(
        pipe(
          source(),
          IO.foldMap(InOrder)((n: number) => [f(n)]),
        ),
      ).toStrictEqual(before.map(f));
      expect(
        pipe(
          source(),
          IO.reduceWithIndex([] as Array<number>, (i, b, n: number) => [
            ...b,
            i,
            n,
          ]),
        ),
      ).toStrictEqual(
        await withDeadline(
          pipe(
            AI.fromIterable(items),
            AIO.reduceWithIndexSeq([] as Array<number>, (i, b, n: number) => [
              ...b,
              i,
              n,
            ]),
          )(),
        ),
      );
      expect(
        pipe(
          source(),
          IO.foldMapWithIndex(InOrder)((i, n: number) => [f(n) + i]),
        ),
      ).toStrictEqual(
        await withDeadline(
          pipe(
            AI.fromIterable(items),
            AIO.foldMapWithIndexSeq(InOrder)((i, n: number) => [f(n) + i]),
          )(),
        ),
      );
    }));

  test("the folds read no further than the first None, and close the source", () => {
    hegel.test((tc) => {
      const items = drawOptions(tc);
      const state = { reads: 0, closed: false };
      const source: Iterable<Oi> = {
        *[Symbol.iterator]() {
          try {
            for (const item of items) {
              state.reads++;
              yield item;
            }
          } finally {
            state.closed = true;
          }
        },
      };
      const firstNone = items.findIndex(O.isNone);

      IO.toArray(source);

      expect(state.reads).toBe(firstNone === -1 ? items.length : firstNone + 1);
      expect(state.closed).toBe(true);
    });
  });

  test("tryCatch gives the elements before a throw as Somes, then one None", () => {
    hegel.test((tc) => {
      const xs = tc.draw(values, "xs");
      const throwsAt = tc.draw(
        gs.integers({ minValue: 0, maxValue: xs.length }),
        "throws after",
      );
      function* generate() {
        yield* xs.slice(0, throwsAt);
        throw new Error("boom");
      }

      expect(Array.from(IO.tryCatch(generate()))).toStrictEqual([
        ...xs.slice(0, throwsAt).map(O.some),
        O.none,
      ]);
    });
  });
});

describe("IterableOption laws (MM-1194)", () => {
  const list = <A>(fa: Iterable<A>) => Array.from(fa);

  test("Functor, Monad and Apply", () => {
    hegel.test((tc) => {
      const xs = drawOptions(tc);
      const a = tc.draw(gs.integers({ minValue: -5, maxValue: 5 }), "a");
      const f = drawFunction(tc, "f");
      const g = drawFunction(tc, "g");
      const h = drawInnerOption(tc, "h");
      const k = drawInnerOption(tc, "k");

      expect(
        list(
          pipe(
            xs,
            IO.map((n: number) => n),
          ),
        ),
      ).toStrictEqual(xs);
      expect(
        list(
          pipe(
            xs,
            IO.map((n: number) => g(f(n))),
          ),
        ),
      ).toStrictEqual(list(pipe(xs, IO.map(f), IO.map(g))));
      expect(list(pipe(IO.of(a), IO.flatMap(h)))).toStrictEqual(h(a));
      expect(list(pipe(xs, IO.flatMap(IO.of)))).toStrictEqual(xs);
      expect(list(pipe(xs, IO.flatMap(h), IO.flatMap(k)))).toStrictEqual(
        list(
          pipe(
            xs,
            IO.flatMap((n: number) => pipe(h(n), IO.flatMap(k))),
          ),
        ),
      );

      const fs = [O.some(f), O.some(g)];
      expect(list(pipe(fs, IO.ap(xs)))).toStrictEqual(
        list(
          pipe(
            fs,
            IO.flatMap((fn: (n: number) => number) => pipe(xs, IO.map(fn))),
          ),
        ),
      );
    });
  });

  test("Alt associativity and distributivity, with zero as the identity of alt", () => {
    hegel.test((tc) => {
      const xs = drawOptions(tc, "xs", factors);
      const ys = drawOptions(tc, "ys", factors);
      const zs = drawOptions(tc, "zs", factors);
      const f = drawFunction(tc, "f");

      expect(
        list(
          pipe(
            xs,
            IO.alt(() => ys),
            IO.alt(() => zs),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            xs,
            IO.alt(() =>
              pipe(
                ys,
                IO.alt(() => zs),
              ),
            ),
          ),
        ),
      );
      expect(
        list(
          pipe(
            xs,
            IO.alt(() => ys),
            IO.map(f),
          ),
        ),
      ).toStrictEqual(
        list(
          pipe(
            xs,
            IO.map(f),
            IO.alt(() => pipe(ys, IO.map(f))),
          ),
        ),
      );
      expect(
        list(
          pipe(
            IO.zero<number>(),
            IO.alt(() => xs),
          ),
        ),
      ).toStrictEqual(xs);
      expect(
        list(
          pipe(
            xs,
            IO.alt(() => IO.zero<number>()),
          ),
        ),
      ).toStrictEqual(xs);
    });
  });

  test("Filterable: partition equals the two filters, and compact undoes map(some)", () => {
    hegel.test((tc) => {
      const xs = drawOptions(tc);
      const p = drawPredicate(tc);
      const { left, right } = pipe(xs, IO.partition(p));

      expect(list(right)).toStrictEqual(list(pipe(xs, IO.filter(p))));
      expect(list(left)).toStrictEqual(
        list(
          pipe(
            xs,
            IO.filter((n: number) => !p(n)),
          ),
        ),
      );
      expect(list(IO.compact(pipe(xs, IO.map(O.some))))).toStrictEqual(xs);
      expect(list(pipe(xs, IO.filter(p)))).toStrictEqual(
        list(pipe(xs, IO.filterMap(O.fromPredicate(p)))),
      );
    });
  });
});
