import * as B from "fp-ts/boolean";
import * as E from "fp-ts/Either";
import { Eq, contramap } from "fp-ts/Eq";
import { identity, pipe } from "fp-ts/function";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import * as S from "fp-ts/string";
import { describe, expect, test } from "vitest";
import * as I from "../lib/Iterable";

describe("Iterable", () => {
  test("toArray", () => {
    const values = pipe(I.fromReadonlyArray([1, 2, 3]), I.toArray);
    expect(values).toStrictEqual([1, 2, 3]);
  });

  test("makeByWithIndex", () => {
    const makeBy5 = (i: number) => (i < 5 ? O.some(i) : O.none);
    const values = pipe(I.makeByWithIndex(makeBy5), I.toArray);
    expect(values).toStrictEqual([0, 1, 2, 3, 4]);
  });

  test("unfold", () => {
    const unfold = I.unfold(5, (n) => (n > 0 ? O.some([n, n - 1]) : O.none));
    const values = pipe(unfold, I.toArray);
    expect(values).toStrictEqual([5, 4, 3, 2, 1]);
  });

  test("fromIO", () => {
    const values = pipe(
      I.fromIO(() => "test"),
      I.toArray,
    );
    expect(values).toStrictEqual(["test"]);
  });

  test("of", () => {
    const values = pipe(I.of("test"), I.toArray);
    expect(values).toStrictEqual(["test"]);
  });

  test("mapWithIndex", () => {
    const values = pipe(
      I.fromReadonlyArray([0, 1, 2]),
      I.mapWithIndex((i, n) => i + n),
      I.toArray,
    );
    expect(values).toStrictEqual([0, 2, 4]);
  });

  test("map", () => {
    const values = pipe(
      I.fromReadonlyArray([0, 1, 2]),
      I.map((i) => i + 1),
      I.toArray,
    );
    expect(values).toStrictEqual([1, 2, 3]);
  });

  test("as", () => {
    const values = pipe(I.fromReadonlyArray([0, 1, 2]), I.as(1), I.toArray);
    expect(values).toStrictEqual([1, 1, 1]);
  });

  test("asUnit", () => {
    const values = pipe(I.fromReadonlyArray([0, 1, 2]), I.asUnit, I.toArray);
    expect(values).toStrictEqual([undefined, undefined, undefined]);
  });

  test("ap", () => {
    const values = pipe(
      I.fromReadonlyArray([(x: number) => x * 2, (x: number) => x * 3]),
      I.ap(I.fromReadonlyArray([1, 2, 3])),
      I.toArray,
    );
    expect(values).toStrictEqual([2, 4, 6, 3, 6, 9]);
  });

  test("apFirst", () => {
    const values = pipe(
      I.fromReadonlyArray([1, 2]),
      I.apFirst(I.fromReadonlyArray(["a", "b", "c"])),
      I.toArray,
    );
    expect(values).toStrictEqual([1, 1, 1, 2, 2, 2]);
  });

  test("apSecond", () => {
    const values = pipe(
      I.fromReadonlyArray([1, 2]),
      I.apSecond(I.fromReadonlyArray(["a", "b", "c"])),
      I.toArray,
    );
    expect(values).toStrictEqual(["a", "b", "c", "a", "b", "c"]);
  });

  test("flatMap", () => {
    const values = pipe(
      I.fromReadonlyArray([1, 2, 3]),
      I.flatMap((i) => I.fromReadonlyArray([i - 1, i + 1])),
      I.toArray,
    );
    expect(values).toStrictEqual([0, 2, 1, 3, 2, 4]);
  });

  test("flatten", () => {
    const values = pipe(
      I.fromReadonlyArray([
        I.fromReadonlyArray([1]),
        I.fromReadonlyArray([2, 3]),
        I.fromReadonlyArray([4]),
      ]),
      I.flatten,
      I.toArray,
    );
    expect(values).toStrictEqual([1, 2, 3, 4]);
  });

  test("filterWithIndex", () => {
    const f = (n: number) => n % 2 === 0;

    const values = pipe(
      I.fromReadonlyArray(["a", "b", "c"]),
      I.filterWithIndex(f),
      I.toArray,
    );
    expect(values).toStrictEqual(["a", "c"]);
  });

  test("filter", () => {
    const g = (n: number) => n % 2 === 1;
    const values = pipe(I.fromReadonlyArray([1, 2, 3]), I.filter(g), I.toArray);

    expect(values).toStrictEqual([1, 3]);
  });

  test("filter refinement all", () => {
    const values = pipe(
      I.fromReadonlyArray([O.some(3), O.some(2), O.some(1)]),
      I.filter(O.isSome),
      I.toArray,
    );

    expect(values).toStrictEqual([O.some(3), O.some(2), O.some(1)]);
  });

  test("filter refinement some", () => {
    const values = pipe(
      I.fromReadonlyArray([O.some(3), O.none, O.some(1)]),
      I.filter(O.isSome),
      I.toArray,
    );

    expect(values).toStrictEqual([O.some(3), O.some(1)]);
  });

  test("filterMapWithIndex", () => {
    const f = (i: number, n: number) =>
      (i + n) % 2 === 0 ? O.none : O.some(n);

    const values = pipe(
      I.fromReadonlyArray([1, 2, 4]),
      I.filterMapWithIndex(f),
      I.toArray,
    );
    expect(values).toStrictEqual([1, 2]);
  });

  test("filterMap", () => {
    const f = (n: number) => (n % 2 === 0 ? O.none : O.some(n));

    const values = pipe(
      I.fromReadonlyArray([1, 2, 3]),
      I.filterMap(f),
      I.toArray,
    );
    expect(values).toStrictEqual([1, 3]);
  });

  test("rights", () => {
    const values = pipe(
      I.fromReadonlyArray([E.right(1), E.left("foo"), E.right(2)]),
      I.rights,
      I.toArray,
    );
    expect(values).toStrictEqual([1, 2]);
  });

  test("lefts", () => {
    const values = pipe(
      I.fromReadonlyArray([E.right(1), E.left("foo"), E.right(2)]),
      I.lefts,
      I.toArray,
    );
    expect(values).toStrictEqual(["foo"]);
  });

  test("uniq", () => {
    interface A {
      readonly a: string;
      readonly b: number;
    }

    const eqA = pipe(
      N.Ord,
      contramap((f: A) => f.b),
    );
    const arrA: A = { a: "a", b: 1 };
    const arrB: A = { a: "b", b: 1 };
    const arrC: A = { a: "c", b: 2 };
    const arrD: A = { a: "d", b: 2 };
    const arrUniq: Array<A> = [arrA, arrC];

    function strictEqual<A>(eq: Eq<A>, input: Array<A>, output: Array<A>) {
      const values = pipe(I.fromReadonlyArray(input), I.uniq(eq), I.toArray);
      expect(values).toStrictEqual(output);
    }

    strictEqual(eqA, arrUniq, arrUniq);
    strictEqual(eqA, arrUniq, arrUniq);
    strictEqual(eqA, [arrA, arrB, arrC, arrD], [arrA, arrC]);
    strictEqual(eqA, [arrB, arrA, arrC, arrD], [arrB, arrC]);
    strictEqual(eqA, [arrA, arrA, arrC, arrD, arrA], [arrA, arrC]);
    strictEqual(eqA, [arrA, arrC], [arrA, arrC]);
    strictEqual(eqA, [arrC, arrA], [arrC, arrA]);
    strictEqual(B.Eq, [true, false, true, false], [true, false]);
    strictEqual(N.Eq, [], []);
    strictEqual(N.Eq, [-0, -0], [-0]);
    strictEqual(N.Eq, [0, -0], [0]);
    strictEqual(N.Eq, [1], [1]);
    strictEqual(N.Eq, [2, 1, 2], [2, 1]);
    strictEqual(N.Eq, [1, 2, 1], [1, 2]);
    strictEqual(N.Eq, [1, 2, 3, 4, 5], [1, 2, 3, 4, 5]);
    strictEqual(N.Eq, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5], [1, 2, 3, 4, 5]);
    strictEqual(N.Eq, [1, 2, 3, 4, 5, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5]);
    strictEqual(S.Eq, ["a", "b", "a"], ["a", "b"]);
    strictEqual(S.Eq, ["a", "b", "A"], ["a", "b", "A"]);
  });

  test("transform / as map no flush", () => {
    const values = pipe(
      I.fromReadonlyArray([1, 2, 3]),
      I.transform(O.some),
      I.toArray,
    );

    expect(values).toStrictEqual([1, 2, 3]);
  });

  test("transform / with flush", () => {
    let sum = 0;
    const transform = (n: number) => {
      sum += n;
      return O.none;
    };
    const flush = () => sum;

    const values = pipe(
      I.fromReadonlyArray([1, 2, 3]),
      I.transform(transform, flush),
      I.toArray,
    );

    expect(values).toStrictEqual([6]);
  });

  test("foldMap", () => {
    const values = pipe(
      I.fromReadonlyArray(["a", "b", "c"]),
      I.foldMap(S.Monoid)(identity),
    );

    expect(values).toStrictEqual("abc");
  });
});

describe("uniqBy (MM-1108)", () => {
  test("keeps the first element with each key", () => {
    const people = [
      { name: "a", team: 1 },
      { name: "b", team: 2 },
      { name: "c", team: 1 },
    ];

    expect(
      Array.from(
        pipe(
          people,
          I.uniqBy((p) => p.team),
        ),
      ).map((p) => p.name),
    ).toStrictEqual(["a", "b"]);
  });

  test("handles a long run of duplicates", () => {
    const xs = Array.from({ length: 100_000 }, () => 7);

    expect(
      Array.from(
        pipe(
          xs,
          I.uniqBy((x) => x),
        ),
      ),
    ).toStrictEqual([7]);
  });
});

describe("Iterable conversions and indexed sequencing", () => {
  test("fromOption gives the Some value, or nothing", () => {
    expect(pipe(O.some(1), I.fromOption, I.toArray)).toStrictEqual([1]);
    expect(pipe(O.none, I.fromOption, I.toArray)).toStrictEqual([]);
  });

  test("fromEither gives the Right value, or nothing", () => {
    expect(pipe(E.right(1), I.fromEither, I.toArray)).toStrictEqual([1]);
    expect(pipe(E.left("e"), I.fromEither, I.toArray)).toStrictEqual([]);
  });

  test("flatMapWithIndex passes the element's position", () => {
    const values = pipe(
      ["a", "b", "c"],
      I.flatMapWithIndex((i, s: string) => I.fromReadonlyArray([i, s])),
      I.toArray,
    );

    expect(values).toStrictEqual([0, "a", 1, "b", 2, "c"]);
  });

  test("flatMapWithIndex starts each iteration at index 0", () => {
    const pairs = pipe(
      ["a", "b"],
      I.flatMapWithIndex((i, s: string) => I.of(`${String(i)}${s}`)),
    );

    expect(I.toArray(pairs)).toStrictEqual(["0a", "1b"]);
    expect(I.toArray(pairs)).toStrictEqual(["0a", "1b"]);
  });
});

describe("Iterable Alt and Alternative", () => {
  test("alt yields fa, then that()", () => {
    expect(
      pipe(
        [1, 2],
        I.alt(() => [3]),
        I.toArray,
      ),
    ).toStrictEqual([1, 2, 3]);
  });

  test("alt calls that each time an iteration reaches the end of fa", () => {
    let calls = 0;
    const out = pipe(
      [1],
      I.alt(() => {
        calls++;
        return [2];
      }),
    );

    expect(calls).toBe(0);
    expect(I.toArray(out)).toStrictEqual([1, 2]);
    expect(I.toArray(out)).toStrictEqual([1, 2]);
    expect(calls).toBe(2);
  });

  test("altW widens the element type", () => {
    const out: Iterable<number | string> = pipe(
      [1],
      I.altW(() => ["a"]),
    );
    expect(I.toArray(out)).toStrictEqual([1, "a"]);
  });

  test("zero is empty, and guard keeps what passes", () => {
    expect(I.toArray(I.zero<number>())).toStrictEqual([]);
    expect(
      pipe(
        [1, 2, 3, 4],
        I.flatMap((n) =>
          pipe(
            I.guard(n % 2 === 0),
            I.map(() => n),
          ),
        ),
        I.toArray,
      ),
    ).toStrictEqual([2, 4]);
  });

  test("the instances use alt and zero", () => {
    expect(I.toArray(I.Alt.alt([1], () => [2]))).toStrictEqual([1, 2]);
    expect(I.toArray(I.Alternative.zero<number>())).toStrictEqual([]);
    expect(I.toArray(I.Zero.zero<number>())).toStrictEqual([]);
  });
});

describe("Iterable partition, separate and the folds from the right", () => {
  test("partition splits by the predicate: left fails, right passes", () => {
    const { left, right } = pipe(
      [1, 2, 3, 4, 5],
      I.partition((n) => n > 2),
    );
    expect(I.toArray(left)).toStrictEqual([1, 2]);
    expect(I.toArray(right)).toStrictEqual([3, 4, 5]);
  });

  test("partition with a refinement narrows the right half", () => {
    const isString = (x: string | number): x is string => typeof x === "string";
    const { left, right } = pipe([1, "a", 2, "b"], I.partition(isString));
    const strings: Iterable<string> = right;
    expect(I.toArray(left)).toStrictEqual([1, 2]);
    expect(I.toArray(strings)).toStrictEqual(["a", "b"]);
  });

  test("the index variants pass the element's position", () => {
    const halves = pipe(
      ["a", "b", "c", "d"],
      I.partitionWithIndex((i) => i % 2 === 0),
    );
    expect(I.toArray(halves.left)).toStrictEqual(["b", "d"]);
    expect(I.toArray(halves.right)).toStrictEqual(["a", "c"]);

    const mapped = pipe(
      ["a", "b", "c"],
      I.partitionMapWithIndex((i, s) =>
        i === 1 ? E.left(i) : E.right(s.toUpperCase()),
      ),
    );
    expect(I.toArray(mapped.left)).toStrictEqual([1]);
    expect(I.toArray(mapped.right)).toStrictEqual(["A", "C"]);
  });

  test("partitionMap and separate", () => {
    const { left, right } = pipe(
      [1, 2, 3],
      I.partitionMap((n) => (n % 2 === 0 ? E.right(`${n}`) : E.left(n))),
    );
    expect(I.toArray(left)).toStrictEqual([1, 3]);
    expect(I.toArray(right)).toStrictEqual(["2"]);

    const separated = I.separate([E.left("a"), E.right(1), E.left("b")]);
    expect(I.toArray(separated.left)).toStrictEqual(["a", "b"]);
    expect(I.toArray(separated.right)).toStrictEqual([1]);
  });

  test("both halves of a single-use generator get their elements", () => {
    let reads = 0;
    function* generate() {
      for (const n of [1, 2, 3, 4]) {
        reads++;
        yield n;
      }
    }

    const { left, right } = pipe(
      generate(),
      I.partition((n) => n > 2),
    );
    expect(I.toArray(right)).toStrictEqual([3, 4]);
    expect(I.toArray(left)).toStrictEqual([1, 2]);
    expect(reads).toBe(4);
  });

  test("reduceRight and reduceRightWithIndex fold from the last element", () => {
    expect(
      pipe(
        ["a", "b", "c"],
        I.reduceRight("", (s, acc) => acc + s),
      ),
    ).toBe("cba");
    expect(
      pipe(
        ["a", "b", "c"],
        I.reduceRightWithIndex("", (i, s, acc) => `${acc}${s}${i}`),
      ),
    ).toBe("c2b1a0");
  });

  test("the Compactable, Filterable and Foldable instances", () => {
    const separated = I.Compactable.separate([E.left(1), E.right("a")]);
    expect(I.toArray(separated.left)).toStrictEqual([1]);
    expect(I.toArray(I.Compactable.compact([O.some(1), O.none]))).toStrictEqual(
      [1],
    );
    expect(
      I.toArray(I.Filterable.filter([1, 2, 3], (n) => n > 1)),
    ).toStrictEqual([2, 3]);
    expect(
      I.toArray(
        I.FilterableWithIndex.partitionWithIndex([1, 2, 3], (i) => i > 0).right,
      ),
    ).toStrictEqual([2, 3]);
    expect(I.Foldable.reduceRight([1, 2, 3], "", (n, s) => `${s}${n}`)).toBe(
      "321",
    );
    expect(I.Foldable.foldMap(S.Monoid)([1, 2], String)).toBe("12");
    expect(
      I.FoldableWithIndex.reduceRightWithIndex(
        ["a", "b"],
        "",
        (i, a, s) => `${s}${a}${i}`,
      ),
    ).toBe("b1a0");
  });
});

describe("Iterable stream utilities", () => {
  test("takeLeft and dropLeft, with counts rounded toward zero", () => {
    expect(pipe([1, 2, 3], I.takeLeft(2), I.toArray)).toStrictEqual([1, 2]);
    expect(pipe([1, 2, 3], I.takeLeft(-1), I.toArray)).toStrictEqual([]);
    expect(pipe([1, 2, 3], I.takeLeft(2.9), I.toArray)).toStrictEqual([1, 2]);
    expect(pipe([1, 2, 3], I.dropLeft(2), I.toArray)).toStrictEqual([3]);
    expect(pipe([1, 2, 3], I.dropLeft(NaN), I.toArray)).toStrictEqual([
      1, 2, 3,
    ]);
  });

  test("takeLeft ends an endless iterable", () => {
    expect(
      pipe(I.replicate(Infinity, "a"), I.takeLeft(3), I.toArray),
    ).toStrictEqual(["a", "a", "a"]);
  });

  test("takeLeftWhile and dropLeftWhile", () => {
    expect(
      pipe(
        [1, 2, 5, 1],
        I.takeLeftWhile((n) => n < 3),
        I.toArray,
      ),
    ).toStrictEqual([1, 2]);
    expect(
      pipe(
        [1, 2, 5, 1],
        I.dropLeftWhile((n) => n < 3),
        I.toArray,
      ),
    ).toStrictEqual([5, 1]);
  });

  test("zip and zipWith stop at the shorter iterable", () => {
    expect(pipe([1, 2, 3], I.zip(["a", "b"]), I.toArray)).toStrictEqual([
      [1, "a"],
      [2, "b"],
    ]);
    expect(
      pipe(
        [1, 2],
        I.zipWith([10, 20, 30], (a, b: number) => a + b),
        I.toArray,
      ),
    ).toStrictEqual([11, 22]);
  });

  test("scanLeft gives the running results", () => {
    expect(
      pipe(
        [1, 2, 3],
        I.scanLeft(0, (b, a: number) => b + a),
        I.toArray,
      ),
    ).toStrictEqual([0, 1, 3, 6]);
  });

  test("chunksOf groups into arrays, the last one shorter", () => {
    expect(pipe([1, 2, 3, 4, 5], I.chunksOf(2), I.toArray)).toStrictEqual([
      [1, 2],
      [3, 4],
      [5],
    ]);
    expect(pipe([1, 2], I.chunksOf(0), I.toArray)).toStrictEqual([[1], [2]]);
  });

  test("concat, append and prepend", () => {
    expect(
      pipe([2], I.concat([3]), I.append(4), I.prepend(1), I.toArray),
    ).toStrictEqual([1, 2, 3, 4]);
    const widened: Iterable<number | string | boolean | null> = pipe(
      [1],
      I.concatW(["a"]),
      I.appendW(true as const),
      I.prependW(null),
    );
    expect(I.toArray(widened)).toStrictEqual([null, 1, "a", true]);
  });

  test("the folds stop at the answer", () => {
    expect(
      pipe(
        [1, 2, 3],
        I.findFirst((n) => n > 1),
      ),
    ).toStrictEqual(O.some(2));
    expect(
      pipe(
        [1, 2, 3],
        I.findFirstMap((n) => (n > 1 ? O.some(n * 10) : O.none)),
      ),
    ).toStrictEqual(O.some(20));
    expect(
      pipe(
        I.replicate(Infinity, 1),
        I.some((n) => n === 1),
      ),
    ).toBe(true);
    expect(
      pipe(
        I.replicate(Infinity, 1),
        I.every((n) => n === 2),
      ),
    ).toBe(false);
    expect(I.head(I.replicate(Infinity, "x"))).toStrictEqual(O.some("x"));
    expect(I.head([])).toStrictEqual(O.none);
  });

  test("every with a refinement narrows the iterable", () => {
    const xs: Iterable<string | number> = ["a", "b"];
    const isString = (x: string | number): x is string => typeof x === "string";
    if (I.every(isString)(xs)) {
      const strings: Iterable<string> = xs;
      expect(I.toArray(strings)).toStrictEqual(["a", "b"]);
    }
  });
});

describe("Iterable.flatMapIO", () => {
  test("runs the IO for each element", () => {
    let runs = 0;
    const out = pipe(
      [1, 2],
      I.flatMapIO((n) => () => {
        runs++;
        return n * 10;
      }),
      I.toArray,
    );

    expect(out).toStrictEqual([10, 20]);
    expect(runs).toBe(2);
  });
});
