// Throughput benchmarks against the built package: `npm run bench` builds it
// first. Each case pushes n elements through a pipeline. A group's first case
// is its baseline, the same work done with native async generators or
// promises, and the table shows each case's median time and allocation per
// element, and its time relative to that baseline.
//
//   npm run bench -- [--filter <regex>] [--quick] [--save <file>] [--compare <file>]
//
// --filter   only cases whose "group / name" matches
// --quick    fewer samples, for a fast look
// --save     write the results as JSON
// --compare  show each case's change against results saved earlier
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism, loadavg } from "node:os";
import { parseArgs } from "node:util";
import { getHeapStatistics } from "node:v8";
import * as E from "fp-ts/lib/Either.js";
import * as O from "fp-ts/lib/Option.js";
import * as T from "fp-ts/lib/Task.js";
import * as TE from "fp-ts/lib/TaskEither.js";
import { pipe } from "fp-ts/lib/function.js";
import {
  AsyncIterable as AI,
  AsyncIterableEither as AIE,
  AsyncIterableOption as AIO,
  AsyncIterableReduce as AIR,
  Iterable as I,
} from "fp-ts-iterators";

const { values: args } = parseArgs({
  options: {
    filter: { type: "string" },
    quick: { type: "boolean", default: false },
    save: { type: "string" },
    compare: { type: "string" },
  },
});

// ---------------------------------------------------------------------------
// native baselines

async function* nativeFrom(xs) {
  for (const x of xs) {
    yield x;
  }
}

async function nativeCollect(it) {
  const out = [];
  for await (const x of it) {
    out.push(x);
  }
  return out;
}

async function* nativeMap(it, f) {
  for await (const x of it) {
    yield f(x);
  }
}

async function* nativeFilter(it, p) {
  for await (const x of it) {
    if (p(x)) {
      yield x;
    }
  }
}

async function* nativeFlatMap(it, f) {
  for await (const x of it) {
    yield* f(x);
  }
}

async function* nativeMapAsync(it, f) {
  for await (const x of it) {
    yield await f(x);
  }
}

// a worker pool: `limit` loops share one cursor, results kept in order
async function nativePool(xs, limit, f) {
  const out = new Array(xs.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (cursor < xs.length) {
        const i = cursor++;
        out[i] = await f(xs[i]);
      }
    }),
  );
  return out;
}

function* nativeSyncMap(it, f) {
  for (const x of it) {
    yield f(x);
  }
}

function* nativeSyncFlatMap(it, f) {
  for (const x of it) {
    yield* f(x);
  }
}

function* nativeSyncFilter(it, p) {
  for (const x of it) {
    if (p(x)) {
      yield x;
    }
  }
}

// ---------------------------------------------------------------------------
// cases

const N = 100_000;
const xs = Array.from({ length: N }, (_, i) => i);
const outer = Array.from({ length: N / 10 }, (_, i) => i);
// sync pipelines are fast: time them over more elements
const SYNC_N = 1_000_000;
const syncXs = Array.from({ length: SYNC_N }, (_, i) => i);
const syncOuter = Array.from({ length: SYNC_N / 10 }, (_, i) => i);
const inner = (a) => Array.from({ length: 10 }, (_, j) => a * 10 + j);

const double = (n) => n * 2;
const even = (n) => n % 2 === 0;
const rare = (n) => n % 100 === 0;
const later = (x) => new Promise((resolve) => setTimeout(resolve, 1, x));

const groups = [
  {
    group: "source to array",
    n: N,
    cases: [
      ["native async generator", () => nativeCollect(nativeFrom(xs))],
      ["AI.toArraySeq", () => pipe(AI.fromIterable(xs), AI.toArraySeq())()],
      ["AI.toArrayPar(8)", () => pipe(AI.fromIterable(xs), AI.toArrayPar(8))()],
      [
        "AI.toArrayPar(64)",
        () => pipe(AI.fromIterable(xs), AI.toArrayPar(64))(),
      ],
      [
        "AI.toIterableSeq",
        () => pipe(AI.fromIterable(xs), AI.toIterableSeq())(),
      ],
      [
        "AIR.reduceUntilWithIndexLimited(1)",
        () =>
          pipe(
            AI.fromIterable(xs),
            AIR.reduceUntilWithIndexLimited(
              1,
              () => true,
              0,
              (_, b, a) => b + a,
            ),
          )(),
      ],
      [
        "AI.toAsyncGenerator, for await",
        () => nativeCollect(AI.toAsyncGenerator(AI.fromIterable(xs))),
      ],
      [
        "AI.fromAsyncIterable(native)",
        () => pipe(AI.fromAsyncIterable(nativeFrom(xs)), AI.toArraySeq())(),
      ],
    ],
  },
  {
    group: "map",
    n: N,
    cases: [
      [
        "native async generator",
        () => nativeCollect(nativeMap(nativeFrom(xs), double)),
      ],
      [
        "AI.map",
        () => pipe(AI.fromIterable(xs), AI.map(double), AI.toArraySeq())(),
      ],
      [
        "AI.map, toArrayPar(64)",
        () => pipe(AI.fromIterable(xs), AI.map(double), AI.toArrayPar(64))(),
      ],
      [
        "AI.mapWithIndex",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.mapWithIndex((i, n) => n + i),
            AI.toArraySeq(),
          )(),
      ],
      [
        "AIE.map",
        () => pipe(AIE.fromIterable(xs), AIE.map(double), AIE.toArraySeq())(),
      ],
      [
        "AIO.map",
        () => pipe(AIO.fromIterable(xs), AIO.map(double), AIO.toArraySeq())(),
      ],
    ],
  },
  {
    group: "five maps in a row",
    n: N,
    cases: [
      [
        "native async generator",
        () => {
          let it = nativeFrom(xs);
          for (let k = 0; k < 5; k++) {
            it = nativeMap(it, double);
          }
          return nativeCollect(it);
        },
      ],
      [
        "AI.map x5",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.map(double),
            AI.map(double),
            AI.map(double),
            AI.map(double),
            AI.map(double),
            AI.toArraySeq(),
          )(),
      ],
    ],
  },
  {
    group: "filter, half kept",
    n: N,
    cases: [
      [
        "native async generator",
        () => nativeCollect(nativeFilter(nativeFrom(xs), even)),
      ],
      [
        "AI.filter",
        () => pipe(AI.fromIterable(xs), AI.filter(even), AI.toArraySeq())(),
      ],
      [
        "AI.filterMap",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.filterMap((n) => (even(n) ? O.some(n) : O.none)),
            AI.toArraySeq(),
          )(),
      ],
      [
        "AI.filterTask",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.filterTask((n) => T.of(even(n))),
            AI.toArraySeq(),
          )(),
      ],
      [
        "AI.uniqBy",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.uniqBy((n) => n >> 1),
            AI.toArraySeq(),
          )(),
      ],
    ],
  },
  {
    group: "filter, 1 in 100 kept",
    n: N,
    cases: [
      [
        "native async generator",
        () => nativeCollect(nativeFilter(nativeFrom(xs), rare)),
      ],
      [
        "AI.filter",
        () => pipe(AI.fromIterable(xs), AI.filter(rare), AI.toArraySeq())(),
      ],
    ],
  },
  {
    group: "flatMap, 10 inner elements each",
    n: N,
    cases: [
      [
        "native async generator",
        () => nativeCollect(nativeFlatMap(nativeFrom(outer), (a) => inner(a))),
      ],
      [
        "AI.flatMap",
        () =>
          pipe(
            AI.fromIterable(outer),
            AI.flatMap((a) => AI.fromIterable(inner(a))),
            AI.toArraySeq(),
          )(),
      ],
      [
        "AI.flatMap, toArrayPar(8)",
        () =>
          pipe(
            AI.fromIterable(outer),
            AI.flatMap((a) => AI.fromIterable(inner(a))),
            AI.toArrayPar(8),
          )(),
      ],
      [
        "AI.flatMapIterable",
        () =>
          pipe(
            AI.fromIterable(outer),
            AI.flatMapIterable(inner),
            AI.toArraySeq(),
          )(),
      ],
    ],
  },
  {
    group: "resolved Task per element",
    n: N,
    cases: [
      [
        "native async generator",
        () =>
          nativeCollect(
            nativeMapAsync(nativeFrom(xs), (n) => Promise.resolve(n)),
          ),
      ],
      [
        "AI.flatMapTask",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.flatMapTask((n) => T.of(n)),
            AI.toArraySeq(),
          )(),
      ],
      [
        "AI.tapTask",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.tapTask((n) => T.of(n)),
            AI.toArraySeq(),
          )(),
      ],
      [
        "AIE.flatMapTaskEither",
        () =>
          pipe(
            AIE.fromIterable(xs),
            AIE.flatMapTaskEither((n) => TE.right(n)),
            AIE.toArraySeq(),
          )(),
      ],
      [
        "AIO.flatMapTaskOption",
        () =>
          pipe(
            AIO.fromIterable(xs),
            AIO.flatMapTask((n) => T.of(n)),
            AIO.toArraySeq(),
          )(),
      ],
    ],
  },
  {
    group: "parallel overhead, resolved Task per element",
    n: N,
    cases: [
      ["native pool(64)", () => nativePool(xs, 64, (n) => Promise.resolve(n))],
      [
        "AI.flatMapTask, toArrayPar(64)",
        () =>
          pipe(
            AI.fromIterable(xs),
            AI.flatMapTask((n) => T.of(n)),
            AI.toArrayPar(64),
          )(),
      ],
      [
        "AIE.flatMapTaskEither, toArrayPar(64)",
        () =>
          pipe(
            AIE.fromIterable(xs),
            AIE.flatMapTaskEither((n) => TE.right(n)),
            AIE.toArrayPar(64),
          )(),
      ],
    ],
  },
  {
    group: "1 ms Task per element, in parallel",
    n: 2_000,
    cases: [
      ["native pool(64)", () => nativePool(xs.slice(0, 2_000), 64, later)],
      [
        "AI.flatMapTask, toArrayPar(64)",
        () =>
          pipe(
            AI.fromIterable(xs.slice(0, 2_000)),
            AI.flatMapTask((n) => () => later(n)),
            AI.toArrayPar(64),
          )(),
      ],
      [
        "AI.flatMapTask, map, filter, toArrayPar(64)",
        () =>
          pipe(
            AI.fromIterable(xs.slice(0, 2_000)),
            AI.flatMapTask((n) => () => later(n)),
            AI.map(double),
            AI.filter(even),
            AI.toArrayPar(64),
          )(),
      ],
    ],
  },
  {
    group: "sync Iterable, map and filter",
    n: SYNC_N,
    cases: [
      [
        "native generators, map and filter",
        () => Array.from(nativeSyncFilter(nativeSyncMap(syncXs, double), rare)),
      ],
      [
        "I.map, I.filter",
        () => Array.from(pipe(syncXs, I.map(double), I.filter(rare))),
      ],
    ],
  },
  {
    group: "sync Iterable, flatMap with 10 inner elements each",
    n: SYNC_N,
    cases: [
      [
        "native generator",
        () => Array.from(nativeSyncFlatMap(syncOuter, inner)),
      ],
      ["I.flatMap", () => Array.from(pipe(syncOuter, I.flatMap(inner)))],
    ],
  },
];

// ---------------------------------------------------------------------------
// harness

const gc = globalThis.gc ?? (() => {});
const allocated = () => getHeapStatistics().total_allocated_bytes;
const minSamples = args.quick ? 3 : 7;
const maxSamples = args.quick ? 5 : 40;
const sampleBudgetMs = args.quick ? 300 : 1_500;

function median(sorted) {
  return sorted[Math.floor(sorted.length / 2)];
}

async function measure(run, n) {
  // warm up until the JIT settles a little
  const warmupEnd = performance.now() + (args.quick ? 100 : 400);
  do {
    await run();
  } while (performance.now() < warmupEnd);

  const times = [];
  const bytes = [];
  const budgetEnd = performance.now() + sampleBudgetMs;
  while (
    times.length < minSamples ||
    (times.length < maxSamples && performance.now() < budgetEnd)
  ) {
    gc();
    const before = allocated();
    const start = performance.now();
    await run();
    times.push(((performance.now() - start) * 1e6) / n);
    bytes.push((allocated() - before) / n);
  }

  times.sort((a, b) => a - b);
  bytes.sort((a, b) => a - b);
  const q1 = times[Math.floor(times.length / 4)];
  const q3 = times[Math.floor((times.length * 3) / 4)];
  return {
    nsPerElement: median(times),
    spread: (q3 - q1) / median(times),
    bytesPerElement: median(bytes),
    samples: times.length,
  };
}

const filter = args.filter ? new RegExp(args.filter, "i") : undefined;
const previous = args.compare
  ? JSON.parse(readFileSync(args.compare, "utf8"))
  : {};
const results = {};

const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);

const load = loadavg()[0];
const cores = availableParallelism();
if (load > cores / 2) {
  console.log(
    `(load average ${load.toFixed(0)} on ${cores} cores: expect noisy numbers)`,
  );
}
if (!globalThis.gc) {
  console.log("(run with --expose-gc for steadier numbers)");
}

for (const { group, n, cases } of groups) {
  const matches = (name) => !filter || filter.test(`${group} / ${name}`);
  if (!cases.some(([name]) => matches(name))) {
    continue;
  }
  // the baseline always runs, so the ratios have something to compare with
  const selected = cases.filter(([name], i) => i === 0 || matches(name));

  console.log(`\n${group} (n = ${n.toLocaleString("en")})`);
  let baseline;
  for (const [name, run] of selected) {
    const r = await measure(run, n);
    const key = `${group} / ${name}`;
    results[key] = r;
    baseline ??= r.nsPerElement;

    const before = previous[key];
    const change = before
      ? `  ${lpad(
          `${r.nsPerElement >= before.nsPerElement ? "+" : ""}${(
            ((r.nsPerElement - before.nsPerElement) / before.nsPerElement) *
            100
          ).toFixed(0)}%`,
          5,
        )} vs saved`
      : "";
    console.log(
      `  ${pad(name, 44)} ${lpad(r.nsPerElement.toFixed(1), 8)} ns/el ` +
        `${lpad(`±${(r.spread * 100).toFixed(0)}%`, 5)}  ` +
        `${lpad((r.nsPerElement / baseline).toFixed(2), 6)}x  ` +
        `${lpad(Math.round(r.bytesPerElement), 6)} B/el${change}`,
    );
  }
}

if (args.save) {
  writeFileSync(args.save, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\nsaved to ${args.save}`);
}
