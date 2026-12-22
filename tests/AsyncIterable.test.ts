import * as A from "fp-ts/Array";
import * as B from "fp-ts/boolean";
import * as E from "fp-ts/Either";
import * as N from "fp-ts/number";
import * as O from "fp-ts/Option";
import * as S from "fp-ts/string";
import * as T from "fp-ts/Task";
import { Eq, contramap } from "fp-ts/Eq";
import { identity, pipe } from "fp-ts/function";
import { describe, expect, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as AIO from "../lib/AsyncIterableOption";
import { getAsyncIteratorNextTask } from "../lib/AsyncIterableReduce";
import {
  createTestAsyncIterable,
  createTestAsyncIterableWithError,
} from "./helpers";

describe("AsyncIterable", () => {
  test("Error!", async () => {
    const test = pipe(createTestAsyncIterableWithError(), AI.toArraySeq());

    await expect(test).rejects.toThrow(
      "This should never have happened. Use AsyncIterableEither or AsyncIterableOption tryCatch function to handle errors",
    );
  });

  test("toArraySeq", async () => {
    const test = pipe(createTestAsyncIterable(), AI.toArraySeq());

    const values = await test();
    expect(values).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("toArrayPar", async () => {
    const test = pipe(createTestAsyncIterable(), AI.toArrayPar(10));

    const values = await test();
    expect(values).toStrictEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("toIterablePar", async () => {
    const reverseDelay = (i: number) => 100 - i * 10;

    const test = pipe(
      createTestAsyncIterable(reverseDelay),
      AI.toIterablePar(10),
      T.map(Array.from),
    );

    const values = await test();
    expect(values).toStrictEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  test("toIterablePar with limit less than number of items", async () => {
    const reverseDelay = (i: number) => 100 - i * 10;

    const test = pipe(
      createTestAsyncIterable(reverseDelay),
      AI.toIterablePar(5),
      T.map(Array.from),
    );

    const values = await test();
    expect(values.slice(0, 5)).toStrictEqual([4, 3, 2, 1, 0]);
  });

  test("makeByWithIndex", async () => {
    const makeBy5 = (i: number) => (i < 5 ? O.some(i) : O.none);
    const values = await pipe(AI.makeByWithIndex(makeBy5), AI.toArraySeq())();
    expect(values).toStrictEqual([0, 1, 2, 3, 4]);
  });

  test("makeByTaskWithIndex", async () => {
    const makeBy5 = (i: number) => () =>
      Promise.resolve(i < 5 ? O.some(i) : O.none);
    const values = await pipe(
      AI.makeByTaskWithIndex(makeBy5),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([0, 1, 2, 3, 4]);
  });

  test("unfold", async () => {
    const unfold = AI.unfold(5, (n) => (n > 0 ? O.some([n, n - 1]) : O.none));
    const values = await pipe(unfold, AI.toArraySeq())();
    expect(values).toStrictEqual([5, 4, 3, 2, 1]);
  });

  test("unfoldTask", async () => {
    const unfoldTask = AI.unfoldTask(
      5,
      (n) => () => Promise.resolve(n > 0 ? O.some([n, n - 1]) : O.none),
    );
    const values = await pipe(unfoldTask, AI.toArraySeq())();
    expect(values).toStrictEqual([5, 4, 3, 2, 1]);
  });

  test("fromIterable", async () => {
    const fromIterable = AI.fromIterable([0, 1, 2, 3, 4]);
    const values = await pipe(fromIterable, AI.toArraySeq())();
    expect(values).toStrictEqual([0, 1, 2, 3, 4]);
  });

  test("fromIO", async () => {
    const values = await pipe(
      AI.fromIO(() => "test"),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual(["test"]);
  });

  test("fromTask", async () => {
    const values = await pipe(
      AI.fromTask(() => Promise.resolve("test")),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual(["test"]);
  });

  test("of", async () => {
    const values = await pipe(AI.of("test"), AI.toArraySeq())();
    expect(values).toStrictEqual(["test"]);
  });

  test("map", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.map((i) => i + 1),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2, 3]);
  });

  test("mapWithIndex", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.mapWithIndex((i, n) => i + n),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([0, 2, 4]);
  });

  test("as", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.as(1),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 1, 1]);
  });

  test("asUnit", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.asUnit,
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([undefined, undefined, undefined]);
  });

  test("ap", async () => {
    const values = await pipe(
      AI.fromIterable([(x: number) => x * 2, (x: number) => x * 3]),
      AI.ap(AI.fromIterable([1, 2, 3])),
      AI.toArraySeq(),
    )();
    // functions first, like Array.ap (MM-1102)
    expect(values).toStrictEqual([2, 4, 6, 3, 6, 9]);
    expect(values).toStrictEqual(
      pipe([(x: number) => x * 2, (x: number) => x * 3], A.ap([1, 2, 3])),
    );
  });

  test("apTask", async () => {
    const values = await pipe(
      AI.fromIterable([(x: number) => T.of(x * 2), (x: number) => T.of(x * 3)]),
      AI.apTask(AI.fromIterable([1, 2, 3])),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([2, 4, 6, 3, 6, 9]);
  });

  test("apFirst", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2]),
      AI.apFirst(AI.fromIterable(["a", "b", "c"])),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 1, 1, 2, 2, 2]);
    expect(values).toStrictEqual(pipe([1, 2], A.apFirst(["a", "b", "c"])));
  });

  test("apSecond", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2]),
      AI.apSecond(AI.fromIterable(["a", "b", "c"])),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual(["a", "b", "c", "a", "b", "c"]);
    expect(values).toStrictEqual(pipe([1, 2], A.apSecond(["a", "b", "c"])));
  });

  test("flatMap", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMap((i) => AI.fromIterable([i, i + 1, i + 2, i + 3])),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6]);
  });

  test("flatMap / par / more values than iterators", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMap((i) => AI.fromIterable([i, i + 1, i + 2, i + 3]), {
        keepOrder: true,
      }),
      AI.toArrayPar(2),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6]);
  });

  test("flatMap / par / more iterators than values", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMap((i) => AI.fromIterable([i, i + 1, i + 2, i + 3]), {
        keepOrder: true,
      }),
      AI.toArrayPar(10),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6]);
  });

  test("flatMap / empty item", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2, 3, 4]),
      AI.flatMap((i) =>
        i === 0 || i === 3
          ? AI.fromIterable([])
          : AI.fromIterable([i, i + 1, i + 2, i + 3]),
      ),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 2, 3, 4, 5, 4, 5, 6, 7]);
  });

  test("flatMap / par / empty item", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2, 3, 4]),
      AI.flatMap(
        (i) =>
          i === 0 || i === 3
            ? AI.fromIterable([])
            : AI.fromIterable([i, i + 1, i + 2, i + 3]),
        { keepOrder: true },
      ),
      AI.toArrayPar(10),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 2, 3, 4, 5, 4, 5, 6, 7]);
  });

  test("flatMap / empty last element", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.flatMap((i) =>
        i === 2
          ? AI.fromIterable([])
          : AI.fromIterable([i, i + 1, i + 2, i + 3]),
      ),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([0, 1, 2, 3, 1, 2, 3, 4]);
  });

  test("flatMap / par / empty last element", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.flatMap(
        (i) =>
          i === 2
            ? AI.fromIterable([])
            : AI.fromIterable([i, i + 1, i + 2, i + 3]),
        { keepOrder: true },
      ),
      AI.toArrayPar(10),
    )();

    expect(values).toStrictEqual([0, 1, 2, 3, 1, 2, 3, 4]);
  });

  test("flatMap / all empty elements", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.flatMap(() => AI.fromIterable([])),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([]);
  });

  test("flatMap / par / all empty elements", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2]),
      AI.flatMap(() => AI.fromIterable([])),
      AI.toArrayPar(10),
    )();

    expect(values).toStrictEqual([]);
  });

  // MM-1167: without keepOrder, parallel pulls take values as their reads
  // finish; with it, in source order, even when later inner iterables answer
  // first.
  describe("flatMap / par / order", () => {
    // inner iterable i answers after 3 - i hops, so later ones finish first
    const laterFirst = (i: number) =>
      AI.makeByTaskWithIndex((j) => async () => {
        for (let hop = 0; hop < 3 - i; hop++) {
          await new Promise((resolve) => setImmediate(resolve));
        }
        return j < 3 ? O.some(i * 10 + j) : O.none;
      });
    const inOrder = [0, 1, 2, 10, 11, 12, 20, 21, 22];

    test("without keepOrder, every value, as reads finish", async () => {
      const values = await pipe(
        AI.fromIterable([0, 1, 2]),
        AI.flatMap(laterFirst),
        AI.toArrayPar(10),
      )();

      expect([...values].sort((a, b) => a - b)).toStrictEqual(inOrder);
      // the later inner iterables did answer first
      expect(values).not.toStrictEqual(inOrder);
    });

    test("with keepOrder, in source order", async () => {
      const values = await pipe(
        AI.fromIterable([0, 1, 2]),
        AI.flatMap(laterFirst, { keepOrder: true }),
        AI.toArrayPar(10),
      )();

      expect(values).toStrictEqual(inOrder);
    });
  });

  test("flatMapIterable", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2, 3, 4]),
      AI.flatMapIterable((i) => (i === 2 ? [i] : [i, i + 1, i + 2, i + 3])),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([
      0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 6, 4, 5, 6, 7,
    ]);
  });

  test("flatMapIterable / empty item", async () => {
    const values = await pipe(
      AI.fromIterable([0, 1, 2, 3, 4]),
      AI.flatMapIterable((i) =>
        i === 0 || i === 3 ? [] : [i, i + 1, i + 2, i + 3],
      ),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 2, 3, 4, 5, 4, 5, 6, 7]);
  });

  test("flatMapIterable / par / empty item", async () => {
    const start = [0, 1, 2, 3, 4];
    const more = (i: number) =>
      i === 0 || i === 3 ? [] : [i, i + 1, i + 2, i + 3];

    const values = await pipe(
      AI.fromIterable(start),
      AI.flatMapIterable(more),
      AI.toArrayPar(10),
    )();

    const expected = start.flatMap(more);
    expect(values.length).toBe(expected.length);

    const m = A.getDifferenceMagma(N.Eq);
    const d = m.concat(start, expected);

    expect(d).toStrictEqual([0]); // zero because we skip it in more fn
  });

  test("flatMapTaskWithIndex", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMapTaskWithIndex((i, a) => T.of(i + a)),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 3, 5]);
  });

  test("flatMapTaskWithIndex / par", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMapTaskWithIndex((i, a) => T.of(i + a)),
      AI.toArrayPar(10),
    )();
    expect(values).toStrictEqual([1, 3, 5]);
  });

  test("flatten", async () => {
    const values = await pipe(
      AI.fromIterable([
        AI.fromIterable([1]),
        AI.fromIterable([2, 3]),
        AI.fromIterable([4]),
      ]),
      AI.flatten,
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4]);
  });

  test("flattenIterable", async () => {
    const values = await pipe(
      AI.fromIterable([
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ]),
      AI.flattenIterable,
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("filterWithIndex", async () => {
    const f = (n: number) => n % 2 === 0;

    const values = await pipe(
      AI.fromIterable(["a", "b", "c"]),
      AI.filterWithIndex(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual(["a", "c"]);
  });

  test("filterWithIndex / par", async () => {
    const f = (n: number) => n % 2 === 0;

    const values = await pipe(
      AI.fromIterable(["a", "b", "c"]),
      AI.filterWithIndex(f),
      AI.toArrayPar(10),
    )();
    expect(values).toStrictEqual(["a", "c"]);
  });

  test("flatMap + filter", async () => {
    const g = (n: number) => n % 2 === 1;
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.filter(g),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([1, 3]);
  });

  test("filter refinement all", async () => {
    const values = await pipe(
      AI.fromIterable([O.some(3), O.some(2), O.some(1)]),
      AI.filter(O.isSome),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some(3), O.some(2), O.some(1)]);
  });

  test("filter refinement some", async () => {
    const values = await pipe(
      AI.fromIterable([O.some(3), O.none, O.some(1)]),
      AI.filter(O.isSome),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([O.some(3), O.some(1)]);
  });

  test("filter refinement some / par", async () => {
    const values = await pipe(
      AI.fromIterable([O.some(3), O.none, O.some(1)]),
      AI.filter(O.isSome),
      AI.toArrayPar(2),
    )();

    expect(values).toStrictEqual([O.some(3), O.some(1)]);
  });

  test("filterTaskWithIndex", async () => {
    const f = (n: number) => () => Promise.resolve(n % 2 === 0);

    const values = await pipe(
      AI.fromIterable(["a", "b", "c"]),
      AI.filterTaskWithIndex(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual(["a", "c"]);
  });

  test("filterTask", async () => {
    const f = (n: number) => () => Promise.resolve(n % 2 === 1);
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.filterTask(f),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([1, 3]);
  });

  test("filterMapWithIndex", async () => {
    const f = (i: number, n: number) =>
      (i + n) % 2 === 0 ? O.none : O.some(n);

    const values = await pipe(
      AI.fromIterable([1, 2, 4]),
      AI.filterMapWithIndex(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2]);
  });

  test("filterMap", async () => {
    const f = (n: number) => (n % 2 === 0 ? O.none : O.some(n));

    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.filterMap(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 3]);
  });

  test("filterMapTaskWithIndex", async () => {
    const f = (i: number, n: number) => () =>
      Promise.resolve((i + n) % 2 === 0 ? O.none : O.some(n));

    const values = await pipe(
      AI.fromIterable([1, 2, 4]),
      AI.filterMapTaskWithIndex(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2]);
  });

  test("filterMapTask", async () => {
    const f = (n: number) => () =>
      Promise.resolve(n % 2 === 0 ? O.none : O.some(n));

    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.filterMapTask(f),
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 3]);
  });

  test("rights", async () => {
    const values = await pipe(
      AI.fromIterable([E.right(1), E.left("foo"), E.right(2)]),
      AI.rights,
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual([1, 2]);
  });

  test("lefts", async () => {
    const values = await pipe(
      AI.fromIterable([E.right(1), E.left("foo"), E.right(2)]),
      AI.lefts,
      AI.toArraySeq(),
    )();
    expect(values).toStrictEqual(["foo"]);
  });

  test("uniq", async () => {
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

    async function strictEqual<A>(
      eq: Eq<A>,
      input: Array<A>,
      output: Array<A>,
    ) {
      const values = await pipe(
        AI.fromIterable(input),
        AI.uniq(eq),
        AI.toArraySeq(),
      )();
      expect(values).toStrictEqual(output);
    }

    await strictEqual(eqA, arrUniq, arrUniq);
    await strictEqual(eqA, arrUniq, arrUniq);
    await strictEqual(eqA, [arrA, arrB, arrC, arrD], [arrA, arrC]);
    await strictEqual(eqA, [arrB, arrA, arrC, arrD], [arrB, arrC]);
    await strictEqual(eqA, [arrA, arrA, arrC, arrD, arrA], [arrA, arrC]);
    await strictEqual(eqA, [arrA, arrC], [arrA, arrC]);
    await strictEqual(eqA, [arrC, arrA], [arrC, arrA]);
    await strictEqual(B.Eq, [true, false, true, false], [true, false]);
    await strictEqual(N.Eq, [], []);
    await strictEqual(N.Eq, [-0, -0], [-0]);
    await strictEqual(N.Eq, [0, -0], [0]);
    await strictEqual(N.Eq, [1], [1]);
    await strictEqual(N.Eq, [2, 1, 2], [2, 1]);
    await strictEqual(N.Eq, [1, 2, 1], [1, 2]);
    await strictEqual(N.Eq, [1, 2, 3, 4, 5], [1, 2, 3, 4, 5]);
    await strictEqual(N.Eq, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5], [1, 2, 3, 4, 5]);
    await strictEqual(N.Eq, [1, 2, 3, 4, 5, 1, 2, 3, 4, 5], [1, 2, 3, 4, 5]);
    await strictEqual(S.Eq, ["a", "b", "a"], ["a", "b"]);
    await strictEqual(S.Eq, ["a", "b", "A"], ["a", "b", "A"]);
  });

  test("transform / as map no flush", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.transform(O.some),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([1, 2, 3]);
  });

  test("transform / with flush", async () => {
    let sum = 0;
    const transform = (n: number) => {
      sum += n;
      return O.none;
    };
    const flush = () => sum;

    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.transform(transform, flush),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([6]);
  });

  test("transformTask", async () => {
    let sum = 0;
    const transform = (n: number) => {
      sum += n;
      return T.of(O.none);
    };
    const flush = () => T.of(sum);

    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.transformTask(transform, flush),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([6]);
  });

  test("foldMapSeq", async () => {
    const values = await pipe(
      AI.fromIterable(["a", "b", "c"]),
      AI.foldMapSeq(S.Monoid)(identity),
    )();

    expect(values).toStrictEqual("abc");
  });

  test("tap", async () => {
    const test = pipe(
      AI.fromIterable([1, 2, 3]),
      AI.tap((a) => AI.of(a * 2)),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([1, 2, 3]);
      }),
    );

    return test;
  });

  test("tapIO", async () => {
    const ref: Array<number> = [];
    const add = (value: number) => () => ref.push(value);

    await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.tapIO(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([1, 2, 3]);
      }),
    )();

    expect(ref).toStrictEqual([1, 2, 3]);
  });

  test("tapTask", async () => {
    const ref: Array<number> = [];
    const add = (value: number) =>
      pipe(
        T.fromIO(() => ref.push(value)),
        T.flatMap(() => T.of("great")),
      );

    await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.tapTask(add),
      AI.toArraySeq(),
      T.map((value) => {
        expect(value).toStrictEqual([1, 2, 3]);
      }),
    )();

    expect(ref).toStrictEqual([1, 2, 3]);
  });

  test("tapTask / par", async () => {
    const ref: Array<number> = [];
    const add = (value: number) =>
      pipe(
        T.fromIO(() => ref.push(value)),
        T.flatMap(() => T.of("great")),
      );

    await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.tapTask(add),
      AI.toArrayPar(10),
      T.map((value) => {
        expect(value).toStrictEqual([1, 2, 3]);
      }),
    )();

    expect(ref).toStrictEqual([1, 2, 3]);
  });
});

describe("flatMap over an empty source (MM-1111)", () => {
  test.each([
    ["flatMap", AI.flatMap((a: number) => AI.of(a))],
    ["flatMapIterable", AI.flatMapIterable((a: number) => [a])],
    ["tap", AI.tap((a: number) => AI.of(a))],
  ] as const)("%s settles with nothing", async (_, f) => {
    const values = await pipe(
      AI.fromIterable<number>([]),
      f,
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([]);
  });

  test("flatten settles with nothing", async () => {
    const values = await pipe(
      AI.fromIterable<AsyncIterable<number>>([]),
      AI.flatten,
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([]);
  });

  test("bind settles with nothing", async () => {
    const values = await pipe(
      AI.fromIterable<number>([]),
      AI.bindTo("a"),
      AI.bind("b", ({ a }) => AI.of(a)),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([]);
  });

  test("a pull after the end settles", async () => {
    const output = pipe(
      AI.fromIterable([1]),
      AI.flatMap((a: number) => AI.of(a * 10)),
    );

    expect(await AI.toArraySeq<number>()(output)()).toStrictEqual([10]);
    expect(await AI.toArraySeq<number>()(output)()).toStrictEqual([]);
  });
});

describe("flatMap under concurrent pulls (MM-1113)", () => {
  test("pulls started together all settle at the end of the output", async () => {
    const next = pipe(
      AI.fromIterable([1, 2]),
      AI.flatMap((a: number) => AI.fromIterable([a * 10])),
      getAsyncIteratorNextTask,
    );

    const pulls = await Promise.all([next(), next(), next(), next()]);

    expect(
      pulls
        .filter(O.isSome)
        .map((o) => o.value)
        .sort(),
    ).toStrictEqual([10, 20]);
    expect(pulls.filter(O.isNone)).toHaveLength(2);
  });

  test("an error in an inner iterable rejects a pull", async () => {
    const test = pipe(
      AI.fromIterable([1]),
      AI.flatMap(() => createTestAsyncIterableWithError()),
      AI.toArraySeq(),
    );

    await expect(test).rejects.toThrow(
      "This should never have happened. Use AsyncIterableEither or AsyncIterableOption tryCatch function to handle errors",
    );
  });
});

describe("ap without shared state (MM-1102, MM-1112)", () => {
  test("no functions gives nothing, without reading the values", async () => {
    let reads = 0;
    const values = pipe(
      AI.fromIterable([1, 2]),
      AI.tap(() => {
        reads++;
        return AI.of(undefined);
      }),
    );

    const out = await pipe(
      AI.fromIterable<(n: number) => number>([]),
      AI.ap(values),
      AI.toArraySeq(),
    )();

    expect(out).toStrictEqual([]);
    expect(reads).toBe(0);
  });

  test("concurrent pulls apply every function to every value", async () => {
    const out = await pipe(
      AI.fromIterable([(x: number) => x * 2, (x: number) => x * 3]),
      AI.ap(AI.fromIterable([1, 2, 3])),
      AI.toArrayPar(4),
    )();

    expect(out.sort((a, b) => a - b)).toStrictEqual([2, 3, 4, 6, 6, 9]);
  });

  test("concurrent pulls with no values give nothing", async () => {
    const out = await pipe(
      AI.fromIterable([(x: number) => x * 10]),
      AI.ap(AI.fromIterable<number>([])),
      AI.toArrayPar(2),
    )();

    expect(out).toStrictEqual([]);
  });
});

describe("toArrayPar keeps source order when asked (MM-1098, MM-1177)", () => {
  test("by default, values come as their pulls finish", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMapTask((a) => T.delay(60 - a * 20)(T.of(a))),
      AI.toArrayPar(3),
    )();

    expect(values).toStrictEqual([3, 2, 1]);
  });

  test("when later tasks finish first", async () => {
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMapTask((a) => T.delay(60 - a * 20)(T.of(a))),
      AI.toArrayPar(3, { keepOrder: true }),
    )();

    expect(values).toStrictEqual([1, 2, 3]);
  });
});

describe("uniqBy (MM-1108)", () => {
  test("handles a long run of duplicates", async () => {
    const xs = Array.from({ length: 100_000 }, (_, i) => (i === 0 ? 1 : 7));

    const values = await pipe(
      AI.fromIterable(xs),
      AI.uniqBy((x) => x),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([1, 7]);
  });
});

describe("flatMapIterable (MM-1122)", () => {
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const outcome = (o: Promise<O.Option<number>>) =>
    o.then(
      (b) => (O.isSome(b) ? b.value : "none"),
      (error: unknown) => (error as Error).message,
    );
  const boomOnOne = (n: number) => {
    if (n === 1) {
      throw new Error("boom");
    }
    return [n];
  };

  test("handles an inner iterable too large to spread", async () => {
    const values = await pipe(
      AI.fromIterable([0]),
      AI.flatMapIterable(() => range(500_000)),
      AI.toArraySeq(),
    )();

    expect(values).toHaveLength(500_000);
  });

  test("reads inner iterables lazily", async () => {
    function* naturals() {
      for (let i = 0; ; i++) {
        yield i;
      }
    }
    const next = getAsyncIteratorNextTask(
      pipe(
        AI.fromIterable([0]),
        AI.flatMapIterable(() => naturals()),
      ),
    );

    expect([await next(), await next(), await next()]).toStrictEqual([
      O.some(0),
      O.some(1),
      O.some(2),
    ]);
  });

  test("goes on after an error, pull by pull", async () => {
    const next = getAsyncIteratorNextTask(
      pipe(AI.fromIterable([1, 2, 3]), AI.flatMapIterable(boomOnOne)),
    );
    const out = [];
    for (let i = 0; i < 4; i++) {
      out.push(await outcome(next()));
    }

    expect(out).toStrictEqual(["boom", 2, 3, "none"]);
  });

  test("goes on after an error under concurrent pulls", async () => {
    const next = getAsyncIteratorNextTask(
      pipe(AI.fromIterable([1, 2, 3]), AI.flatMapIterable(boomOnOne)),
    );

    const out = await Promise.all(range(4).map(() => outcome(next())));

    expect(out).toStrictEqual(["boom", 2, 3, "none"]);
  });

  test("rejects one pull when an inner iterable throws", async () => {
    function* twoThenThrow() {
      yield 1;
      yield 2;
      throw new Error("inner");
    }
    const next = getAsyncIteratorNextTask(
      pipe(
        AI.fromIterable([0, 1]),
        AI.flatMapIterable((n) => (n === 0 ? twoThenThrow() : [10])),
      ),
    );
    const out = [];
    for (let i = 0; i < 5; i++) {
      out.push(await outcome(next()));
    }

    expect(out).toStrictEqual([1, 2, "inner", 10, "none"]);
  });
});

describe("unfoldTask (MM-1125)", () => {
  const countTo = (n: number) =>
    AI.unfoldTask(0, (i: number) =>
      T.of(i < n ? O.some([i, i + 1] as const) : O.none),
    );

  test("gives each element once under parallel pulls", async () => {
    expect(await pipe(countTo(5), AI.toArrayPar(3))()).toStrictEqual([
      0, 1, 2, 3, 4,
    ]);
  });

  test("runs each step once, in order", async () => {
    const seeds: Array<number> = [];
    const next = getAsyncIteratorNextTask(
      AI.unfoldTask(0, (i: number) => {
        seeds.push(i);
        return T.of(i < 2 ? O.some([i, i + 1] as const) : O.none);
      }),
    );

    const out = await Promise.all([next(), next(), next(), next()]);

    expect(out).toStrictEqual([O.some(0), O.some(1), O.none, O.none]);
    expect(seeds).toStrictEqual([0, 1, 2]);
  });

  test("ends after a step rejects", async () => {
    const next = getAsyncIteratorNextTask(
      AI.unfoldTask(0, (i: number) =>
        i === 1
          ? () => Promise.reject(new Error("step 1"))
          : T.of(O.some([i, i + 1] as const)),
      ),
    );

    expect(await next()).toStrictEqual(O.some(0));
    await expect(next()).rejects.toThrow("step 1");
    expect(await next()).toStrictEqual(O.none);
  });
});

describe("*WithIndex under parallel pulls (MM-1124)", () => {
  // a pull-protocol source whose elements take different times to arrive
  const delayed = (items: Array<number>, delays: Array<number>) => {
    let cursor = 0;
    return {
      async *[Symbol.asyncIterator]() {
        const i = cursor++;
        if (i < items.length) {
          await new Promise((resolve) => setTimeout(resolve, delays[i]));
          yield items[i];
        }
      },
    };
  };

  test("mapWithIndex passes the position in the source", async () => {
    const values = await pipe(
      delayed([10, 20, 30], [20, 0, 5]),
      AI.mapWithIndex((i, a: number) => [i, a]),
      AI.toArrayPar(3, { keepOrder: true }),
    )();

    expect(values).toStrictEqual([
      [0, 10],
      [1, 20],
      [2, 30],
    ]);
  });

  test("filterWithIndex keeps the elements at the right positions", async () => {
    const values = await pipe(
      delayed([10, 20, 30, 40], [20, 0, 5, 0]),
      AI.filterWithIndex((i) => i % 2 === 0),
      AI.toArrayPar(4),
    )();

    expect([...values].sort()).toStrictEqual([10, 30]);
  });
});

describe("tap variants keep the source order (MM-1126)", () => {
  const delayed = (items: Array<number>, delays: Array<number>) => {
    let cursor = 0;
    return {
      async *[Symbol.asyncIterator]() {
        const i = cursor++;
        if (i < items.length) {
          await new Promise((resolve) => setTimeout(resolve, delays[i]));
          yield items[i];
        }
      },
    };
  };

  test("tapTask under toArrayPar", async () => {
    const seen: Array<number> = [];
    const values = await pipe(
      delayed([1, 2, 3], [20, 0, 5]),
      AI.tapTask((n: number) => T.fromIO(() => seen.push(n))),
      AI.toArrayPar(3, { keepOrder: true }),
    )();

    expect(values).toStrictEqual([1, 2, 3]);
    expect([...seen].sort()).toStrictEqual([1, 2, 3]);
  });

  test("tapIO under toArrayPar", async () => {
    const seen: Array<number> = [];
    const values = await pipe(
      delayed([1, 2, 3], [20, 0, 5]),
      AI.tapIO((n: number) => () => seen.push(n)),
      AI.toArrayPar(3, { keepOrder: true }),
    )();

    expect(values).toStrictEqual([1, 2, 3]);
    expect([...seen].sort()).toStrictEqual([1, 2, 3]);
  });
});

describe("AsyncIterable consistency additions", () => {
  test("fromOption gives the Some value, or nothing", async () => {
    expect(
      await pipe(O.some(1), AI.fromOption, AI.toArraySeq())(),
    ).toStrictEqual([1]);
    expect(await pipe(O.none, AI.fromOption, AI.toArraySeq())()).toStrictEqual(
      [],
    );
  });

  test("fromEither gives the Right value, or nothing", async () => {
    expect(
      await pipe(E.right(1), AI.fromEither, AI.toArraySeq())(),
    ).toStrictEqual([1]);
    expect(
      await pipe(E.left("e"), AI.fromEither, AI.toArraySeq())(),
    ).toStrictEqual([]);
  });

  test("flatMapWithIndex passes the element's position", async () => {
    const values = await pipe(
      AI.fromIterable(["a", "b", "c"]),
      AI.flatMapWithIndex((i, s: string) => AI.fromIterable([i, s])),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([0, "a", 1, "b", 2, "c"]);
  });

  test("flatMapWithIndex takes keepOrder", async () => {
    const values = await pipe(
      AI.fromIterable(["a", "b", "c"]),
      AI.flatMapWithIndex(
        (i, s: string) =>
          pipe(
            AI.fromIterable([s, s.toUpperCase()]),
            AI.flatMapTask((x) =>
              T.delay((3 - i) * 5)(T.of(`${String(i)}${x}`)),
            ),
          ),
        { keepOrder: true },
      ),
      AI.toArrayPar(6, { keepOrder: true }),
    )();

    expect(values).toStrictEqual(["0a", "0A", "1b", "1B", "2c", "2C"]);
  });

  test("flatMapIO runs the IO for each element", async () => {
    const seen: Array<number> = [];
    const values = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.flatMapIO((n: number) => () => {
        seen.push(n);
        return n * 10;
      }),
      AI.toArraySeq(),
    )();

    expect(values).toStrictEqual([10, 20, 30]);
    expect(seen).toStrictEqual([1, 2, 3]);
  });

  test("MonadTask lifts a Task", async () => {
    expect(
      await pipe(AI.MonadTask.fromTask(T.of(1)), AI.toArraySeq())(),
    ).toStrictEqual([1]);
  });

  test("reduceSeq and reduceWithIndexSeq reduce in source order", async () => {
    const source = AI.fromIterable(["a", "b", "c"]);

    expect(
      await pipe(
        source,
        AI.reduceSeq("", (b, s: string) => b + s),
      )(),
    ).toBe("abc");
    expect(
      await pipe(
        source,
        AI.reduceWithIndexSeq("", (i, b, s: string) => `${b}${String(i)}${s}`),
      )(),
    ).toBe("0a1b2c");
  });

  test("reducePar reduces as pulls finish, or in order when asked", async () => {
    const source = () =>
      pipe(
        AI.fromIterable(["a", "b", "c"]),
        AI.mapWithIndex((i, s: string) => [i, s] as const),
        AI.flatMapTask(([i, s]) => T.delay((3 - i) * 10)(T.of(s))),
      );

    expect(
      await pipe(
        source(),
        AI.reducePar("", (b, s: string) => b + s, 3),
      )(),
    ).toBe("cba");
    expect(
      await pipe(
        source(),
        AI.reducePar("", (b, s: string) => b + s, 3, { keepOrder: true }),
      )(),
    ).toBe("abc");
    expect(
      await pipe(
        source(),
        AI.reduceWithIndexPar(
          "",
          (i, b, s: string) => `${b}${String(i)}${s}`,
          3,
          { keepOrder: true },
        ),
      )(),
    ).toBe("0a1b2c");
  });

  test("reducePar runs again from the start", async () => {
    const fold = pipe(
      AI.fromIterable([1, 2, 3]),
      AI.reducePar(0, (b, n: number) => b + n, 2),
    );

    expect(await fold()).toBe(6);
    expect(await fold()).toBe(6);
  });

  test("foldMapWithIndexSeq combines in source order", async () => {
    expect(
      await pipe(
        AI.fromIterable(["a", "b"]),
        AI.foldMapWithIndexSeq(S.Monoid)((i, s: string) => `${String(i)}${s}`),
      )(),
    ).toBe("0a1b");
  });
});

describe("AsyncIterable Alt and Alternative", () => {
  test("alt hands out fa, then that()", async () => {
    expect(
      await pipe(
        AI.fromIterable([1, 2]),
        AI.alt(() => AI.fromIterable([3, 4])),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([1, 2, 3, 4]);
  });

  test("alt calls that once, when a pull first finds the end of fa", async () => {
    let calls = 0;
    const out = pipe(
      AI.fromIterable([1, 2]),
      AI.alt(() => {
        calls++;
        return AI.fromIterable([3]);
      }),
    );

    expect(calls).toBe(0);
    expect(await AI.toArrayPar(10)(out)()).toHaveLength(3);
    expect(calls).toBe(1);
  });

  test("alt under parallel pulls reads that() in the order the pulls started", async () => {
    // the pulls past the end of fa find it in reverse order
    let cursor = 0;
    const first: AsyncIterable<number> = {
      async *[Symbol.asyncIterator]() {
        const i = cursor++;
        await new Promise((resolve) => setTimeout(resolve, (10 - i) * 3));
        if (i < 2) {
          yield i;
        }
      },
    };

    expect(
      await pipe(
        first,
        // slow enough that no new pull starts before the ends all arrive
        AI.alt(() =>
          pipe(
            AI.fromIterable([10, 11, 12]),
            AI.flatMapTask((n) => T.delay(30)(T.of(n))),
          ),
        ),
        AI.toArrayPar(6, { keepOrder: true }),
      )(),
    ).toStrictEqual([0, 1, 10, 11, 12]);
  });

  test.each([
    ["the oldest first", [1, 2, 3, 4, 5, 6]],
    ["the oldest last", [6, 5, 4, 3, 2, 1]],
    ["in no order", [4, 1, 6, 2, 5, 3]],
  ])(
    "alt gives each pull its own element of that(), when the pulls find the end of fa %s",
    async (_, delays) => {
      // every pull finishes on its own turn of the event loop
      let cursor = 0;
      const first = AI.makeByTask<number>(() => {
        const i = cursor++;
        return T.delay(delays[i] * 5)(T.of(i === 1 ? O.some(-1) : O.none));
      });
      const out = pipe(
        first,
        AI.alt(() => AI.makeByWithIndex((i) => O.some(i))),
      );

      const pulls = await Promise.all(
        delays.map(() => out[Symbol.asyncIterator]().next()),
      );

      // the second pull has the only element of fa
      expect(pulls.map(({ value }) => value as number)).toStrictEqual([
        0, -1, 1, 2, 3, 4,
      ]);
    },
  );

  test("alt keeps the order when a pull starts while an earlier one finds the end of fa", async () => {
    const orders: Array<Array<number>> = [];

    // the late pull starts at every step around the end of the slow one
    for (let steps = 0; steps < 20; steps++) {
      let endSlow!: () => void;
      const slow = new Promise<void>((resolve) => {
        endSlow = resolve;
      });
      let cursor = 0;
      const out = pipe(
        AI.makeByTask<number>(() => {
          const isSlow = cursor++ === 1;
          return async () => {
            if (isSlow) {
              await slow;
            }
            return O.none;
          };
        }),
        AI.alt(() => AI.makeByWithIndex((i) => O.some(i))),
      );
      const pull = () => out[Symbol.asyncIterator]().next();

      const early = [pull(), pull()];
      await early[0];
      endSlow();
      for (let step = 0; step < steps; step++) {
        await Promise.resolve();
      }
      const results = await Promise.all([...early, pull()]);
      orders.push(results.map(({ value }) => value as number));
    }

    expect(orders).toStrictEqual(orders.map(() => [0, 1, 2]));
  });

  test.each([
    ["brings the last value", () => Promise.resolve(O.some(-1)), E.right(-1)],
    ["fails", () => Promise.reject(new Error("slow")), E.left("Error: slow")],
  ])(
    "alt starts the reads of that() that wait for a slow pull, when it %s",
    async (_, finish: () => Promise<O.Option<number>>, slowest) => {
      let cursor = 0;
      const out = pipe(
        AI.makeByTask<number>(() => {
          const isSlow = cursor++ === 0;
          return isSlow
            ? () => T.delay(10)(T.of(undefined))().then(finish)
            : T.of(O.none);
        }),
        AI.alt(() => AI.makeByWithIndex((i) => O.some(i))),
        AIE.tryCatch(String),
      );

      const pulls = await Promise.all(
        [1, 2, 3].map(() => out[Symbol.asyncIterator]().next()),
      );

      expect(pulls.map(({ value }) => value as unknown)).toStrictEqual([
        slowest,
        E.right(0),
        E.right(1),
      ]);
    },
  );

  test("altW widens the element type", async () => {
    const out: AsyncIterable<number | string> = pipe(
      AI.fromIterable([1]),
      AI.altW(() => AI.fromIterable(["a"])),
    );
    expect(await AI.toArraySeq()(out)()).toStrictEqual([1, "a"]);
  });

  test("an error from fa rejects one pull, and the stream goes on", async () => {
    const out = await pipe(
      AI.fromIterable([1, 2, 3]),
      AI.map((n) => {
        if (n === 2) {
          throw new Error("two");
        }
        return n;
      }),
      AI.alt(() => AI.fromIterable([4])),
      AIE.tryCatch(String),
      AI.toArraySeq(),
    )();

    expect(out).toStrictEqual([
      E.right(1),
      E.left("Error: two"),
      E.right(3),
      E.right(4),
    ]);
  });

  test("zero is empty, and guard keeps what passes", async () => {
    expect(await AI.toArraySeq()(AI.zero<number>())()).toStrictEqual([]);
    expect(
      await pipe(
        AI.fromIterable([1, 2, 3, 4]),
        AI.flatMap((n: number) =>
          pipe(
            AI.guard(n % 2 === 0),
            AI.map(() => n),
          ),
        ),
        AI.toArraySeq(),
      )(),
    ).toStrictEqual([2, 4]);
  });

  test("the instances use alt and zero", async () => {
    expect(
      await AI.toArraySeq()(
        AI.Alt.alt(AI.fromIterable([1]), () => AI.fromIterable([2])),
      )(),
    ).toStrictEqual([1, 2]);
    expect(
      await AI.toArraySeq()(AI.Alternative.zero<number>())(),
    ).toStrictEqual([]);
  });
});

describe("AsyncIterable partition", () => {
  // a source that counts its reads, and can be read only once
  function counted(items: ReadonlyArray<number>) {
    const counter = { reads: 0 };
    async function* generate() {
      for (const n of items) {
        counter.reads++;
        await Promise.resolve();
        yield n;
      }
    }
    return { source: AI.fromAsyncIterable(generate()), counter };
  }

  test("both halves of a single-use source get their elements, from one read", async () => {
    const { source, counter } = counted([1, 2, 3, 4, 5]);
    const { left, right } = pipe(
      source,
      AI.partition((n) => n > 2),
    );

    expect(await AI.toArraySeq()(right)()).toStrictEqual([3, 4, 5]);
    expect(await AI.toArraySeq()(left)()).toStrictEqual([1, 2]);
    expect(counter.reads).toBe(5);
  });

  test("the halves can be read at once, in parallel", async () => {
    const upTo99 = Array.from({ length: 100 }, (_, i) => i);
    const { source, counter } = counted(upTo99);
    const { left, right } = pipe(
      source,
      AI.partition((n) => n % 3 === 0),
    );

    const [lefts, rights] = await Promise.all([
      AI.toArrayPar<number>(4)(left)(),
      AI.toArrayPar<number>(7)(right)(),
    ]);
    expect([...lefts].sort((a, b) => a - b)).toStrictEqual(
      upTo99.filter((n) => n % 3 !== 0),
    );
    expect([...rights].sort((a, b) => a - b)).toStrictEqual(
      upTo99.filter((n) => n % 3 === 0),
    );
    expect(counter.reads).toBe(100);
  });

  test("a half can be read while the other never is", async () => {
    const { right } = pipe(
      AI.fromIterable([1, 2, 3]),
      AI.partition((n) => n === 3),
    );
    expect(await AI.toArraySeq()(right)()).toStrictEqual([3]);
  });

  test("an error from f rejects one pull, and the halves go on", async () => {
    const { left, right } = pipe(
      AI.fromIterable([1, 2, 3, 4]),
      AI.partitionMap((n) => {
        if (n === 2) {
          throw new Error("two");
        }
        return n % 2 === 0 ? E.right(n) : E.left(n);
      }),
    );

    expect(
      await pipe(left, AIE.tryCatch(String), AI.toArraySeq())(),
    ).toStrictEqual([E.right(1), E.left("Error: two"), E.right(3)]);
    expect(await AI.toArraySeq()(right)()).toStrictEqual([4]);
  });

  test("the index variants pass the element's position", async () => {
    const halves = pipe(
      AI.fromIterable(["a", "b", "c", "d"]),
      AI.partitionWithIndex((i) => i % 2 === 0),
    );
    expect(await AI.toArraySeq()(halves.left)()).toStrictEqual(["b", "d"]);
    expect(await AI.toArraySeq()(halves.right)()).toStrictEqual(["a", "c"]);

    const mapped = pipe(
      AI.fromIterable(["a", "b"]),
      AI.partitionMapWithIndex((i, s) => (i === 0 ? E.left(i) : E.right(s))),
    );
    expect(await AI.toArraySeq()(mapped.left)()).toStrictEqual([0]);
    expect(await AI.toArraySeq()(mapped.right)()).toStrictEqual(["b"]);
  });

  test("separate and the Compactable, Filterable and FilterableWithIndex instances", async () => {
    const separated = AI.separate(
      AI.fromIterable([E.left("a"), E.right(1), E.left("b")]),
    );
    expect(await AI.toArraySeq()(separated.left)()).toStrictEqual(["a", "b"]);
    expect(await AI.toArraySeq()(separated.right)()).toStrictEqual([1]);

    expect(
      await AI.toArraySeq()(
        AI.Compactable.compact(AI.fromIterable([O.some(1), O.none])),
      )(),
    ).toStrictEqual([1]);
    expect(
      await AI.toArraySeq()(
        AI.Filterable.partitionMap(AI.fromIterable([1, 2]), (n) =>
          n > 1 ? E.right(n) : E.left(n),
        ).left,
      )(),
    ).toStrictEqual([1]);
    expect(
      await AI.toArraySeq()(
        AI.FilterableWithIndex.filterWithIndex(
          AI.fromIterable([5, 6, 7]),
          (i) => i !== 1,
        ),
      )(),
    ).toStrictEqual([5, 7]);
  });
});

describe("AsyncIterable stream utilities", () => {
  const run = <A>(fa: AsyncIterable<A>) => AI.toArraySeq<A>()(fa)();

  test("takeLeft ends an endless iterable, and reads only what it keeps", async () => {
    let pulls = 0;
    const endless = AI.makeByTaskWithIndex((i) => () => {
      pulls++;
      return Promise.resolve(O.some(i));
    });

    expect(
      await pipe(endless, AI.takeLeft(3), AI.toArrayPar(10))(),
    ).toHaveLength(3);
    expect(pulls).toBe(3);
    expect(
      await run(pipe(AI.replicate(Infinity, "a"), AI.takeLeft(2))),
    ).toStrictEqual(["a", "a"]);
  });

  test("dropLeft, takeLeftWhile and dropLeftWhile", async () => {
    const source = () => AI.fromIterable([1, 2, 5, 1]);

    expect(await run(pipe(source(), AI.dropLeft(2)))).toStrictEqual([5, 1]);
    expect(
      await run(
        pipe(
          source(),
          AI.takeLeftWhile((n) => n < 3),
        ),
      ),
    ).toStrictEqual([1, 2]);
    expect(
      await run(
        pipe(
          source(),
          AI.dropLeftWhile((n) => n < 3),
        ),
      ),
    ).toStrictEqual([5, 1]);
  });

  test("takeLeftWhile decides by position under parallel pulls", async () => {
    // the elements after the first failure finish first
    const slowFirst = AI.makeByTaskWithIndex((i) =>
      i < 4 ? T.delay((4 - i) * 5)(T.of(O.some(i))) : T.of(O.none),
    );

    expect(
      await pipe(
        slowFirst,
        AI.takeLeftWhile((n) => n !== 1),
        AI.toArrayPar(4),
      )(),
    ).toStrictEqual([0]);
  });

  test("zip pairs by position, and scanLeft runs in order", async () => {
    expect(
      await run(
        pipe(AI.fromIterable([1, 2, 3]), AI.zip(AI.fromIterable(["a", "b"]))),
      ),
    ).toStrictEqual([
      [1, "a"],
      [2, "b"],
    ]);
    expect(
      await pipe(
        AI.fromIterable([1, 2, 3]),
        AI.scanLeft("", (b, a: number) => `${b}${a}`),
        AI.toArrayPar(4, { keepOrder: true }),
      )(),
    ).toStrictEqual(["", "1", "12", "123"]);
  });

  test("chunksOf holds positions in order, whatever order parallel pulls finish in", async () => {
    const reversed = AI.makeByTaskWithIndex((i) =>
      i < 5 ? T.delay((5 - i) * 3)(T.of(O.some(i))) : T.of(O.none),
    );

    expect(
      await pipe(
        reversed,
        AI.chunksOf(2),
        AI.toArrayPar(3, { keepOrder: true }),
      )(),
    ).toStrictEqual([[0, 1], [2, 3], [4]]);
  });

  test("a failed read rejects its chunk", async () => {
    const out = await pipe(
      AI.fromIterable([1, 2, 3, 4]),
      AI.map((n) => {
        if (n === 3) {
          throw new Error("three");
        }
        return n;
      }),
      AI.chunksOf(2),
      AIE.tryCatch(String),
      AI.toArraySeq(),
    )();

    expect(out).toStrictEqual([E.right([1, 2]), E.left("Error: three")]);
  });

  test("concat, append and prepend", async () => {
    expect(
      await run(
        pipe(
          AI.fromIterable([2]),
          AI.concat(AI.fromIterable([3])),
          AI.append(4),
          AI.prepend(1),
        ),
      ),
    ).toStrictEqual([1, 2, 3, 4]);
  });

  test("the folds", async () => {
    const source = () => AI.fromIterable([1, 2, 3, 4]);

    expect(
      await AI.findFirstSeq((n: number) => n > 1)(source())(),
    ).toStrictEqual(O.some(2));
    expect(
      await AI.findFirstPar((n: number) => n > 1, 3)(source())(),
    ).toStrictEqual(O.some(2));
    expect(
      await AI.findFirstMapSeq((n: number) =>
        n > 2 ? O.some(`${n}`) : O.none,
      )(source())(),
    ).toStrictEqual(O.some("3"));
    expect(await AI.someSeq((n: number) => n > 3)(source())()).toBe(true);
    expect(await AI.somePar((n: number) => n > 4, 2)(source())()).toBe(false);
    expect(await AI.everySeq((n: number) => n > 0)(source())()).toBe(true);
    expect(await AI.everyPar((n: number) => n > 1, 2)(source())()).toBe(false);
    expect(await AI.head(source())()).toStrictEqual(O.some(1));
    expect(await AI.head(AI.fromIterable([]))()).toStrictEqual(O.none);
  });

  test("findFirstPar gives the first by position, even when a later match finishes first", async () => {
    const slowFirst = AI.makeByTaskWithIndex((i) =>
      i < 4 ? T.delay((4 - i) * 5)(T.of(O.some(i))) : T.of(O.none),
    );

    expect(
      await AI.findFirstPar((n: number) => n >= 1, 4)(slowFirst)(),
    ).toStrictEqual(O.some(1));
  });

  test("head rejects as the other folds do", async () => {
    const failing = AI.makeByTask(
      () => () => Promise.reject(new Error("boom")),
    );

    await expect(AI.head(failing)()).rejects.toThrow(
      "This should never have happened",
    );
  });
});

// MM-1285: a parallel fold that stops early must not starve its own slow
// pull. While one pull waited on macrotasks, the others answering in
// microtasks kept starting new pulls, so the slow one never finished and an
// endless source never stopped.
describe("Par folds / a slow pull among fast ones", () => {
  // the source ends here, so a fold that starves the slow pull still
  // finishes, but only after reading every element
  const cap = 2_000_000;

  // element `at` takes 10 macrotask hops; the others answer in microtasks
  function slowAt<A>(at: number, value: (i: number) => A) {
    const read = { count: 0 };
    const source = AI.makeByTaskWithIndex((i) => async () => {
      read.count++;
      if (i === at) {
        for (let hop = 0; hop < 10; hop++) {
          await new Promise((resolve) => setImmediate(resolve));
        }
      }
      return i < cap ? O.some(value(i)) : O.none;
    });
    return { source, read };
  }

  test("somePar answers from the slow element", async () => {
    const { source, read } = slowAt(0, identity);

    expect(await AI.somePar((n: number) => n === 0, 4)(source)()).toBe(true);
    expect(read.count).toBeLessThan(cap / 4);
  });

  test("everyPar answers from the slow element", async () => {
    const { source, read } = slowAt(3, identity);

    expect(await AI.everyPar((n: number) => n !== 3, 300)(source)()).toBe(
      false,
    );
    expect(read.count).toBeLessThan(cap / 4);
  });

  test("findFirstPar answers from the slow element", async () => {
    const { source, read } = slowAt(0, identity);

    expect(
      await AI.findFirstPar((n: number) => n === 0, 2)(source)(),
    ).toStrictEqual(O.some(0));
    expect(read.count).toBeLessThan(cap / 4);
  });

  test("somePar answers from an element waiting on timers", async () => {
    const read = { count: 0 };
    const source = AI.makeByTaskWithIndex((i) => async () => {
      read.count++;
      if (i === 0) {
        for (let hop = 0; hop < 3; hop++) {
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      }
      return i < cap ? O.some(i) : O.none;
    });

    expect(await AI.somePar((n: number) => n === 0, 8)(source)()).toBe(true);
    expect(read.count).toBeLessThan(cap / 4);
  });

  test("AsyncIterableEither.toArrayPar stops at a slow Left", async () => {
    const { source, read } = slowAt(0, (i) =>
      i === 0 ? E.left("slow") : E.right(i),
    );

    expect(await AIE.toArrayPar(8)(source)()).toStrictEqual(E.left("slow"));
    expect(read.count).toBeLessThan(cap / 4);
  });

  test("AsyncIterableOption.toArrayPar stops at a slow None", async () => {
    const { source, read } = slowAt(0, (i) => (i === 0 ? O.none : O.some(i)));

    expect(
      await AIO.toArrayPar(8, { keepOrder: true })(source)(),
    ).toStrictEqual([]);
    expect(read.count).toBeLessThan(cap / 4);
  });
});
