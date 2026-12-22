// Memory still in use while a pipeline runs, against the built package:
// `npm run bench:memory` builds it first. It looks for leaks, so it measures
// what the garbage collector can't free. `npm run bench` shows what each
// element allocates, freed or not.
//
// Each case streams COUNT elements into a sink that drops them. At evenly
// spaced elements the source pauses, collects garbage and reads the size of
// the heap, with the whole pipeline still alive. A pipeline that lets its
// elements go has the same heap at every stop, so it grows by about 0 bytes
// per element. Async cases run twice: with one pull at a time, and with
// PARALLEL pulls that finish out of order.
//
// The last groups are the control: operations that must keep what they read.
// If one of them shows no growth, the measurement is broken.
//
// It runs without V8's optimizing compilers. Code they compile holds on to
// values from earlier runs and lets them go at some later collection, and that
// drop can hide a leak. What a pipeline keeps doesn't depend on them.
//
// Exits with 1 if a case grows, a control doesn't, or a case doesn't read its
// source to the end.
//
// A function that only calls another one has no case of its own: `filter`
// is measured as `filterWithIndex`.
//
//   npm run bench:memory -- [--filter <regex>]
//
// --filter   only cases whose "group / name" matches, and the control
import { parseArgs } from "node:util";
import { getHeapStatistics } from "node:v8";
import * as E from "fp-ts/lib/Either.js";
import * as O from "fp-ts/lib/Option.js";
import * as T from "fp-ts/lib/Task.js";
import * as TE from "fp-ts/lib/TaskEither.js";
import * as TO from "fp-ts/lib/TaskOption.js";
import { flow, identity, pipe } from "fp-ts/lib/function.js";
import {
  AsyncIterable as AI,
  AsyncIterableEither as AIE,
  AsyncIterableOption as AIO,
  AsyncIterableReduce as AIR,
  Iterable as I,
  IterableEither as IE,
  IterableOption as IO,
} from "fp-ts-iterators";

const { values: args } = parseArgs({ options: { filter: { type: "string" } } });

const FLAGS = ["--expose-gc", "--no-opt", "--no-maglev"];
if (!FLAGS.every((flag) => process.execArgv.includes(flag))) {
  console.error(`Use \`npm run bench:memory\`, or node ${FLAGS.join(" ")}.`);
  process.exit(1);
}

const COUNT = 60_000;
const PARALLEL = 16;
// heap readings in one run
const STOPS = 6;
// A reference kept for every element is 8 bytes, a kept element over 100.
// Less than this is noise, such as code compiled during the run: up to 0.3.
const MAX_GROWTH = 4;

// ---------------------------------------------------------------------------
// elements

const element = (i) => ({ i, payload: [i, i, i, i] });
const even = (x) => x.i % 2 === 0;
// a new object for each element, so one that is kept shows
const box = (x) => ({ x });
const twice = (x) => [box(x), box(x)];
const either = (x) => (even(x) ? E.right(x) : E.left(x));
const option = (x) => (even(x) ? O.some(x) : O.none);
// what `either` and `option` let through, split in two
const halve = (_, x) => (x.i % 4 === 0 ? E.right(x) : E.left(x));
// a few keys, so what `uniq` has to remember stays small
const key = (x) => x.i % 100;
const sameKey = { equals: (x, y) => key(x) === key(y) };
const always = () => true;
const never = () => false;
const count = (total) => total + 1;
const latest = (_, x) => x;
const failOdd = (x) => {
  if (!even(x)) {
    throw box(x);
  }
  return x;
};
const keepOrder = { keepOrder: true };

// What a case reads: `n` elements, the heap read on the way.
function sources(n, reader, isParallel) {
  const make = (i) => (i < n ? O.some(element(i)) : O.none);

  const read = (i) => {
    reader.stop(i);
    return make(i);
  };

  // Parallel reads take a different number of steps each, so they finish out
  // of order.
  const readLater = (i) => async () => {
    await reader.pause(i);
    for (let steps = isParallel ? (i * 7) % 5 : 0; steps > 0; steps--) {
      await undefined;
    }
    return make(i);
  };

  return {
    read,
    readLater,
    source: () => AI.makeByTaskWithIndex(readLater),
    *iterable() {
      for (let x = read(0); O.isSome(x); x = read(x.value.i + 1)) {
        yield x.value;
      }
    },
    async *generator() {
      for (
        let x = await readLater(0)();
        O.isSome(x);
        x = await readLater(x.value.i + 1)()
      ) {
        yield x.value;
      }
    },
  };
}

// Reads both halves of a split at the same pace, so neither has to buffer.
const bothHalves = ({ left, right }) => AI.zip(right)(left);
const bothHalvesSync = ({ left, right }) => I.zip(right)(left);

// ---------------------------------------------------------------------------
// how a group runs its cases

// a case builds an async iterable from what it can read
const reading = (build) => (from, limit) =>
  AI.reducePar(0, count, limit)(build(from))();
// a case is a combinator, over elements mapped with `f`
const through =
  (f = identity) =>
  (combinator) =>
    reading(({ source }) => pipe(source(), AI.map(f), combinator));
// a case is a fold, given the limit
const folding = (fold) => (from, limit) => fold(limit)(from.source())();

const readingSync = (build) => async (from) => {
  for (const _ of build(from)) {
    // only read
  }
};
const throughSync =
  (f = identity) =>
  (combinator) =>
    readingSync(({ iterable }) => pipe(iterable(), I.map(f), combinator));
const foldingSync = (fold) => async (from) => fold(from.iterable());

// a case makes a function that runs a whole pipeline for each element
const repeating = (make) => async (from) => {
  const consumer = make();
  for await (const x of from.generator()) {
    await consumer(x);
  }
};

// ---------------------------------------------------------------------------
// cases

const ONE = [1];
const BOTH = [1, PARALLEL];

const groups = [
  {
    group: "AsyncIterable, sources",
    limits: BOTH,
    run: reading,
    cases: [
      ["AI.makeByWithIndex", ({ read }) => AI.makeByWithIndex(read)],
      ["AI.makeByTaskWithIndex", ({ source }) => source()],
      [
        "AI.unfold",
        ({ read }) => AI.unfold(0, (i) => O.map((x) => [x, i + 1])(read(i))),
      ],
      [
        "AI.unfoldTask",
        ({ readLater }) =>
          AI.unfoldTask(0, (i) => TO.map((x) => [x, i + 1])(readLater(i))),
      ],
      ["AI.fromIterable", ({ iterable }) => AI.fromIterable(iterable())],
      [
        "AI.fromAsyncIterable",
        ({ generator }) => AI.fromAsyncIterable(generator()),
      ],
      [
        "AI.fromAsyncGenerator",
        ({ generator }) => AI.fromAsyncGenerator(generator),
      ],
      [
        "AI.toAsyncGenerator, and back",
        ({ source }) => AI.fromAsyncIterable(AI.toAsyncGenerator(source())),
      ],
      [
        "hand-written, one element per iterator",
        ({ readLater }) => {
          let i = 0;
          return AI.map(box)({
            async *[Symbol.asyncIterator]() {
              const x = await readLater(i++)();
              if (O.isSome(x)) {
                yield x.value;
              }
            },
          });
        },
      ],
      [
        "AI.zipWith",
        ({ source }) => AI.zipWith(source(), (a, b) => [a, b])(source()),
      ],
      [
        "AI.alt, reading the second",
        ({ source }) => AI.alt(() => source())(AI.of(0)),
      ],
    ],
  },
  {
    group: "AsyncIterable",
    limits: BOTH,
    run: through(),
    cases: [
      ["AI.mapWithIndex", AI.mapWithIndex((_, x) => box(x))],
      ["AI.flatMap", AI.flatMap((x) => AI.fromIterable(twice(x)))],
      [
        "AI.flatMap, keepOrder",
        AI.flatMap((x) => AI.fromIterable(twice(x)), keepOrder),
      ],
      ["AI.flatMap, empty inner iterables", AI.flatMap(AI.zero)],
      [
        "AI.flatMap, half of them fail",
        flow(
          AI.flatMap((x) => AI.of(failOdd(x))),
          AIE.tryCatch(box),
        ),
      ],
      [
        "AI.flatMap, keepOrder, half of them fail",
        flow(
          AI.flatMap((x) => AI.of(failOdd(x)), keepOrder),
          AIE.tryCatch(box),
        ),
      ],
      ["AI.flatMapIterable", AI.flatMapIterable(twice)],
      [
        "AI.flatMapIterable, half of them fail",
        flow(
          AI.flatMapIterable((x) => [failOdd(x)]),
          AIE.tryCatch(box),
        ),
      ],
      [
        "AI.flatMapTaskWithIndex",
        AI.flatMapTaskWithIndex((_, x) => T.of(box(x))),
      ],
      [
        "AI.ap",
        flow(
          AI.map((x) => (k) => [x, k]),
          AI.ap(AI.fromIterable([1, 2])),
        ),
      ],
      ["AI.tap", AI.tap((x) => AI.of(box(x)))],
      ["AI.tapTask", AI.tapTask((x) => T.of(box(x)))],
      ["AI.alt, reading the first", AI.alt(() => AI.of(0))],
      ["AI.filterWithIndex", AI.filterWithIndex((_, x) => even(x))],
      ["AI.filterWithIndex, all rejected", AI.filterWithIndex(never)],
      [
        "AI.filterTaskWithIndex",
        AI.filterTaskWithIndex((_, x) => T.of(even(x))),
      ],
      ["AI.filterMapWithIndex", AI.filterMapWithIndex((_, x) => option(x))],
      [
        "AI.filterMapTaskWithIndex",
        AI.filterMapTaskWithIndex((_, x) => T.of(option(x))),
      ],
      [
        "AI.partitionMapWithIndex, both halves read",
        flow(
          AI.partitionMapWithIndex((_, x) => either(x)),
          bothHalves,
        ),
      ],
      [
        "AI.partitionWithIndex, both halves read",
        flow(
          AI.partitionWithIndex((_, x) => even(x)),
          bothHalves,
        ),
      ],
      ["AI.uniq, 100 distinct", AI.uniq(sameKey)],
      ["AI.uniqBy, 100 distinct", AI.uniqBy(key)],
      ["AI.transform", AI.transform(option, () => 0)],
      ["AI.transformTask", AI.transformTask(flow(option, T.of), () => T.of(0))],
      ["AI.takeLeft", AI.takeLeft(COUNT)],
      ["AI.dropLeft", AI.dropLeft(COUNT / 2)],
      ["AI.takeLeftWhile", AI.takeLeftWhile(always)],
      ["AI.dropLeftWhile, all dropped", AI.dropLeftWhile(always)],
      ["AI.dropLeftWhile, all kept", AI.dropLeftWhile(never)],
      ["AI.scanLeft", AI.scanLeft(0, (_, x) => box(x))],
      ["AI.chunksOf", AI.chunksOf(10)],
      [
        "AIE.tryCatch, half of the reads fail",
        flow(AI.map(failOdd), AIE.tryCatch(box)),
      ],
      [
        "AIO.tryCatch, half of the reads fail",
        flow(AI.map(failOdd), AIO.tryCatch),
      ],
    ],
  },
  {
    group: "AsyncIterableEither, half are Left",
    limits: BOTH,
    run: through(either),
    cases: [
      ["AIE.mapWithIndex", AIE.mapWithIndex((_, x) => box(x))],
      ["AIE.mapBoth", AIE.mapBoth(box, box)],
      ["AIE.matchE", AIE.matchE(flow(box, T.of), flow(box, T.of))],
      ["AIE.flatMap", AIE.flatMap((x) => AIE.fromIterable(twice(x)))],
      ["AIE.flatMapIterable", AIE.flatMapIterable(twice)],
      ["AIE.flatMapEither", AIE.flatMapEither(flow(box, E.left))],
      ["AIE.flatMapOption", AIE.flatMapOption(O.some, () => 0)],
      [
        "AIE.flatMapTaskWithIndex",
        AIE.flatMapTaskWithIndex((_, x) => T.of(box(x))),
      ],
      ["AIE.flatMapTaskEither", AIE.flatMapTaskEither(flow(box, TE.left))],
      ["AIE.flatMapTaskOption", AIE.flatMapTaskOption(TO.some, () => 0)],
      ["AIE.orElse", AIE.orElse((e) => AIE.fromIterable(twice(e)))],
      ["AIE.orLeft", AIE.orLeft(flow(box, T.of))],
      ["AIE.filterWithIndex", AIE.filterWithIndex(never)],
      [
        "AIE.filterTaskEitherWithIndex",
        AIE.filterTaskEitherWithIndex(() => TE.right(false)),
      ],
      ["AIE.filterMapWithIndex", AIE.filterMapWithIndex(() => O.none)],
      ["AIE.filterMapTaskWithIndex", AIE.filterMapTaskWithIndex(() => TO.none)],
      [
        "AIE.filterMapTaskEitherWithIndex",
        AIE.filterMapTaskEitherWithIndex(() => TE.right(O.none)),
      ],
      [
        "AIE.partitionMapWithIndex, both halves read",
        flow(AIE.partitionMapWithIndex(halve), bothHalves),
      ],
      ["AIE.tap", AIE.tap(flow(box, AIE.of))],
      ["AIE.tapEither", AIE.tapEither(flow(box, E.right))],
      ["AIE.tapTaskEither", AIE.tapTaskEither(flow(box, TE.right))],
      ["AIE.tapError", AIE.tapError(flow(box, AIE.of))],
      ["AIE.tapErrorTask", AIE.tapErrorTask(flow(box, T.of))],
      ["AIE.tapErrorTaskEither", AIE.tapErrorTaskEither(flow(box, TE.right))],
    ],
  },
  {
    group: "AsyncIterableOption, half are None",
    limits: BOTH,
    run: through(option),
    cases: [
      ["AIO.mapWithIndex", AIO.mapWithIndex((_, x) => box(x))],
      ["AIO.matchE", AIO.matchE(() => T.of(0), flow(box, T.of))],
      ["AIO.flatMap", AIO.flatMap((x) => AIO.fromIterable(twice(x)))],
      ["AIO.flatMapIterable", AIO.flatMapIterable(twice)],
      ["AIO.flatMapEither", AIO.flatMapEither(flow(box, E.right))],
      ["AIO.flatMapOption", AIO.flatMapOption(flow(box, O.some))],
      [
        "AIO.flatMapTaskWithIndex",
        AIO.flatMapTaskWithIndex((_, x) => T.of(box(x))),
      ],
      ["AIO.flatMapTaskEither", AIO.flatMapTaskEither(flow(box, TE.left))],
      ["AIO.flatMapTaskOption", AIO.flatMapTaskOption(flow(box, TO.some))],
      ["AIO.alt", AIO.alt(() => AIO.fromIterable([1, 2]))],
      ["AIO.filterWithIndex", AIO.filterWithIndex(never)],
      ["AIO.filterTaskWithIndex", AIO.filterTaskWithIndex(() => T.of(false))],
      ["AIO.filterMapWithIndex", AIO.filterMapWithIndex(() => O.none)],
      ["AIO.filterMapTaskWithIndex", AIO.filterMapTaskWithIndex(() => TO.none)],
      [
        "AIO.partitionMapWithIndex, both halves read",
        flow(AIO.partitionMapWithIndex(halve), bothHalves),
      ],
      ["AIO.tapTaskEither", AIO.tapTaskEither(flow(box, TE.right))],
      ["AIO.tapTaskOption", AIO.tapTaskOption(flow(box, TO.some))],
    ],
  },
  {
    // the other groups read their iterables with `AI.reducePar`
    group: "folds",
    limits: BOTH,
    run: folding,
    cases: [
      [
        "AI.reduceWithIndexPar, keepOrder",
        (limit) => AI.reduceWithIndexPar(0, latest, limit, keepOrder),
      ],
      [
        "AI.findFirstMapPar, none found",
        (limit) => AI.findFirstMapPar(() => O.none, limit),
      ],
      ["AI.somePar, none found", (limit) => AI.somePar(never, limit)],
      [
        "AIR.reduceUntilWithIndexLimited",
        (limit) => AIR.reduceUntilWithIndexLimited(limit, always, 0, latest),
      ],
      [
        "AIE.reduceWithIndexPar",
        (limit) =>
          flow(AI.map(E.right), AIE.reduceWithIndexPar(0, latest, limit)),
      ],
      [
        "AIE.reduceWithIndexPar, keepOrder",
        (limit) =>
          flow(
            AI.map(E.right),
            AIE.reduceWithIndexPar(0, latest, limit, keepOrder),
          ),
      ],
      [
        "AIO.reduceWithIndexPar",
        (limit) =>
          flow(AI.map(O.some), AIO.reduceWithIndexPar(0, latest, limit)),
      ],
      [
        "AIO.reduceWithIndexPar, keepOrder",
        (limit) =>
          flow(
            AI.map(O.some),
            AIO.reduceWithIndexPar(0, latest, limit, keepOrder),
          ),
      ],
    ],
  },
  {
    group: "Iterable, sources",
    limits: ONE,
    run: readingSync,
    cases: [
      ["I.makeByWithIndex", ({ read }) => I.makeByWithIndex(read)],
      [
        "I.unfold",
        ({ read }) => I.unfold(0, (i) => O.map((x) => [x, i + 1])(read(i))),
      ],
      [
        "I.zipWith",
        ({ iterable }) => I.zipWith(iterable(), (a, b) => [a, b])(iterable()),
      ],
      [
        "I.alt, reading the second",
        ({ iterable }) => I.alt(() => iterable())([0]),
      ],
    ],
  },
  {
    group: "Iterable",
    limits: ONE,
    run: throughSync(),
    cases: [
      ["I.mapWithIndex", I.mapWithIndex((_, x) => box(x))],
      ["I.flatMapWithIndex", I.flatMapWithIndex((_, x) => twice(x))],
      [
        "I.ap",
        flow(
          I.map((x) => (k) => [x, k]),
          I.ap([1, 2]),
        ),
      ],
      ["I.tap", I.tap(flow(box, I.of))],
      ["I.alt, reading the first", I.alt(() => [0])],
      ["I.filterWithIndex", I.filterWithIndex((_, x) => even(x))],
      ["I.filter, all rejected", I.filter(never)],
      ["I.filterMapWithIndex", I.filterMapWithIndex((_, x) => option(x))],
      ["I.rights", flow(I.map(either), I.rights)],
      ["I.lefts", flow(I.map(either), I.lefts)],
      [
        "I.partitionMapWithIndex, both halves read",
        flow(
          I.partitionMapWithIndex((_, x) => either(x)),
          bothHalvesSync,
        ),
      ],
      [
        "I.partitionWithIndex, both halves read",
        flow(
          I.partitionWithIndex((_, x) => even(x)),
          bothHalvesSync,
        ),
      ],
      ["I.uniq, 100 distinct", I.uniq(sameKey)],
      ["I.uniqBy, 100 distinct", I.uniqBy(key)],
      ["I.transform", I.transform(option, () => 0)],
      ["I.takeLeft", I.takeLeft(COUNT + 1)],
      ["I.dropLeft", I.dropLeft(COUNT / 2)],
      ["I.takeLeftWhile", I.takeLeftWhile(always)],
      ["I.dropLeftWhile", I.dropLeftWhile(always)],
      ["I.scanLeft", I.scanLeft(0, (_, x) => box(x))],
      ["I.chunksOf", I.chunksOf(10)],
      ["IE.tryCatch", IE.tryCatch(box)],
      ["IE.flatMapIterable", flow(I.map(either), IE.flatMapIterable(twice))],
      [
        "IE.partitionMapWithIndex, both halves read",
        flow(I.map(either), IE.partitionMapWithIndex(halve), bothHalvesSync),
      ],
      ["IO.flatMapIterable", flow(I.map(option), IO.flatMapIterable(twice))],
      [
        "IO.partitionMapWithIndex, both halves read",
        flow(I.map(option), IO.partitionMapWithIndex(halve), bothHalvesSync),
      ],
    ],
  },
  {
    group: "Iterable, folds",
    limits: ONE,
    run: foldingSync,
    cases: [
      ["I.reduceWithIndex", I.reduceWithIndex(0, latest)],
      ["I.findFirstMap, none found", I.findFirstMap(() => O.none)],
      ["I.some, none found", I.some(never)],
    ],
  },
  {
    // growth is per consumer here, each a whole pipeline over one source
    group: "many consumers of one source, each dropped",
    limits: ONE,
    run: repeating,
    cases: [
      [
        "read to the end",
        () => {
          const shared = AI.fromIterable([1, 2, 3]);
          return () => pipe(shared, AI.map(box), AI.toArraySeq())();
        },
      ],
      [
        "AI.head, on a source that can't restart",
        () => {
          const shared = AI.makeBy(() => O.some(1));
          return (x) => pipe(shared, AI.as(x), AI.head)();
        },
      ],
      [
        "AI.takeLeft, on an endless source",
        () => {
          const shared = AI.replicate(Infinity, 1);
          return (x) =>
            pipe(shared, AI.as(x), AI.takeLeft(3), AI.toArraySeq())();
        },
      ],
      [
        "AI.findFirstPar, on an endless source",
        () => {
          const shared = AI.replicate(Infinity, 1);
          return (x) =>
            pipe(shared, AI.as(x), AI.findFirstPar(always, PARALLEL))();
        },
      ],
      [
        "AI.fromAsyncGenerator, left open",
        () => {
          const shared = AI.fromAsyncGenerator(async function* () {
            for (;;) {
              yield 1;
            }
          });
          return (x) => pipe(shared, AI.as(x), AI.head)();
        },
      ],
      [
        "AI.toAsyncGenerator, for await with a break",
        () => {
          const shared = AI.replicate(Infinity, 1);
          return async (x) => {
            const values = pipe(shared, AI.as(x), AI.toAsyncGenerator);
            for await (const _ of values) {
              break;
            }
          };
        },
      ],
      [
        "AI.flatMap, stopped inside an inner iterable",
        () => {
          const shared = AI.replicate(Infinity, 1);
          return (x) =>
            pipe(
              shared,
              AI.flatMap(() => AI.replicate(Infinity, x)),
              AI.takeLeft(3),
              AI.toArrayPar(PARALLEL),
            )();
        },
      ],
      [
        "AI.partition, one half read once",
        () => {
          const shared = AI.fromIterable([1, 2, 3, 4]);
          return (x) =>
            pipe(
              shared,
              AI.map((k) => ({ k, x })),
              AI.partition(({ k }) => k > 2),
              ({ right }) => AI.head(right),
            )();
        },
      ],
      [
        "a read that never finishes",
        () => {
          const shared = AI.makeByTask(() => () => new Promise(() => {}));
          return (x) => {
            void pipe(
              shared,
              AI.as(x),
              AI.chunksOf(2),
              AI.toArrayPar(PARALLEL),
            )();
          };
        },
      ],
      [
        "a fold that rejects",
        () => {
          const shared = AI.fromIterable([1, 2, 3]);
          return (x) => {
            const fail = () => {
              throw x;
            };
            return pipe(shared, AI.map(fail), AI.toArrayPar(PARALLEL))().catch(
              () => {},
            );
          };
        },
      ],
      [
        "I.as, for of with a break",
        () => {
          const shared = I.replicate(Infinity, 1);
          return (x) => {
            for (const _ of I.as(x)(shared)) {
              break;
            }
          };
        },
      ],
    ],
  },
  {
    group: "control: these keep what they read",
    limits: ONE,
    run: folding,
    grows: true,
    cases: [
      ["AI.toArraySeq", () => AI.toArraySeq()],
      [
        "AI.uniqBy, all distinct",
        () =>
          flow(
            AI.uniqBy((x) => x.i),
            AI.reduceSeq(0, count),
          ),
      ],
      [
        "AI.partition, one half never read",
        () => (fa) => async () => {
          const { left, right } = AI.partition(even)(fa);
          await AI.reduceSeq(0, count)(left)();
          // used here, so it is alive while the other half is read
          return AI.head(right)();
        },
      ],
    ],
  },
  {
    group: "control: sync",
    limits: ONE,
    run: foldingSync,
    grows: true,
    cases: [
      [
        "I.uniqBy, all distinct",
        flow(
          I.uniqBy((x) => x.i),
          I.reduce(0, count),
        ),
      ],
    ],
  },
];

// ---------------------------------------------------------------------------
// harness

// Reads the heap at STOPS evenly spaced elements, the last of the n included.
function heapReader(n) {
  const stops = Array.from(
    { length: STOPS },
    (_, k) => Math.floor(((k + 1) * n) / STOPS) - 1,
  );
  const heap = [];
  let paused;

  function read() {
    globalThis.gc();
    heap.push(getHeapStatistics().used_heap_size);
  }

  return {
    // for a sync read
    stop(i) {
      if (i === stops[heap.length]) {
        read();
      }
    },
    // For an async read: every read waits while the event loop has a turn, so
    // the promises that can settle do, and only what stays is measured. Under
    // parallel pulls, chains of settled promises can pile up until then.
    async pause(i) {
      if (paused === undefined && i === stops[heap.length]) {
        paused = new Promise((resolve) => {
          setImmediate(() => {
            read();
            paused = undefined;
            resolve();
          });
        });
      }
      await paused;
    },
    // The median growth over every pair of stops, so one jump, such as a
    // function compiled between two of them, doesn't count as growth.
    growth() {
      if (heap.length < STOPS) {
        return undefined;
      }
      const slopes = [];
      for (let j = 1; j < STOPS; j++) {
        for (let i = 0; i < j; i++) {
          slopes.push((heap[j] - heap[i]) / (stops[j] - stops[i]));
        }
      }
      slopes.sort((a, b) => a - b);
      return slopes[Math.floor(slopes.length / 2)];
    },
  };
}

const noReader = { stop() {}, async pause() {} };

// The growth in bytes per element, or undefined if the source was not read to
// the end.
async function measure(run, limit) {
  const isParallel = limit > 1;
  // warm up, so most of the code is loaded before the first reading
  await run(sources(COUNT / 10, noReader, isParallel), limit);

  const reader = heapReader(COUNT);
  await run(sources(COUNT, reader, isParallel), limit);
  return reader.growth();
}

function problemOf(growth, grows) {
  if (growth === undefined) {
    return "SOURCE NOT READ TO THE END";
  }
  if (grows) {
    return growth > MAX_GROWTH ? undefined : "NO GROWTH, MEASUREMENT BROKEN";
  }
  return growth > MAX_GROWTH ? "GROWS" : undefined;
}

const filter = args.filter ? new RegExp(args.filter, "i") : undefined;
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
// no "-0.0"
const fixed = (n) => (Math.abs(n) < 0.05 ? 0 : n).toFixed(1);

const problems = [];
let measured = 0;

console.log(
  `heap growth in bytes per element, n = ${COUNT.toLocaleString("en")}, ` +
    `at most ${MAX_GROWTH} allowed`,
);

for (const { group, limits, run, grows = false, cases } of groups) {
  // the control always runs: it shows that the readings mean something
  const selected = cases.filter(
    ([name]) => grows || !filter || filter.test(`${group} / ${name}`),
  );
  if (selected.length === 0) {
    continue;
  }

  const columns = limits.map((limit) =>
    lpad(limit === 1 ? "1 pull" : `${limit} pulls`, 10),
  );
  console.log(
    limits === BOTH ? `\n${pad(group, 46)}${columns.join("")}` : `\n${group}`,
  );

  for (const [name, build] of selected) {
    const cells = [];
    const found = new Set();
    for (const limit of limits) {
      const growth = await measure(run(build), limit);
      const problem = problemOf(growth, grows);
      measured++;
      cells.push(lpad(growth === undefined ? "-" : fixed(growth), 10));
      if (problem !== undefined) {
        found.add(problem);
        problems.push(`${group} / ${name}, limit ${limit}: ${problem}`);
      }
    }
    const note = found.size > 0 ? `  <- ${[...found].join(", ")}` : "";
    console.log(`  ${pad(name, 44)}${cells.join("")}${note}`);
  }
}

if (problems.length > 0) {
  console.error(`\n${problems.length} of ${measured} runs failed:`);
  problems.forEach((problem) => {
    console.error(`  ${problem}`);
  });
  process.exitCode = 1;
} else {
  console.log(`\nall ${measured} runs passed`);
}
