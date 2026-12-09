// How flatMap and uniq scale with input size (MM-1108), against the built
// package: run `npm run build` first. Each size is 10 times the one before,
// so for a linear operation each row should take about 10 times as long.
import { pipe } from "fp-ts/lib/function.js";
import * as N from "fp-ts/lib/number.js";
import { AsyncIterable as AI, Iterable as I } from "fp-ts-iterators";

async function median(run, times = 5) {
  const ms = [];
  for (let i = 0; i < times; i++) {
    const start = performance.now();
    await run();
    ms.push(performance.now() - start);
  }
  ms.sort((a, b) => a - b);
  return ms[Math.floor(times / 2)];
}

async function table(title, sizes, run) {
  console.log(`\n${title}`);
  let previous;
  for (const n of sizes) {
    const ms = await median(() => run(n));
    const ratio =
      previous === undefined ? "" : `  x${(ms / previous).toFixed(1)}`;
    console.log(
      `  n = ${String(n).padStart(7)}  ${ms.toFixed(1).padStart(8)} ms${ratio}`,
    );
    previous = ms;
  }
}

const range = (n) => Array.from({ length: n }, (_, i) => i);

await table(
  "flatMap, one outer element with n inner ones, toArrayPar(8)",
  [1_000, 10_000, 100_000],
  (n) =>
    pipe(
      AI.fromIterable([0]),
      AI.flatMap(() => AI.fromIterable(range(n))),
      AI.toArrayPar(8),
    )(),
);

await table(
  "flatMap, n outer elements with 10 inner ones each, toArrayPar(8)",
  [1_000, 10_000, 100_000],
  (n) =>
    pipe(
      AI.fromIterable(range(n)),
      AI.flatMap((a) => AI.fromIterable(range(10).map((b) => a + b))),
      AI.toArrayPar(8),
    )(),
);

await table(
  "Iterable.uniq(Eq), n distinct numbers",
  [1_000, 10_000, 30_000],
  (n) => Array.from(I.uniq(N.Eq)(range(n))),
);

await table(
  "AsyncIterable.uniq(Eq), n distinct numbers",
  [1_000, 10_000, 30_000],
  (n) => pipe(AI.fromIterable(range(n)), AI.uniq(N.Eq), AI.toArraySeq())(),
);

await table(
  "Iterable.uniqBy(identity), n distinct numbers",
  [1_000, 10_000, 100_000],
  (n) => Array.from(I.uniqBy((x) => x)(range(n))),
);

await table(
  "AsyncIterable.uniqBy(identity), n distinct numbers",
  [1_000, 10_000, 100_000],
  (n) =>
    pipe(
      AI.fromIterable(range(n)),
      AI.uniqBy((x) => x),
      AI.toArraySeq(),
    )(),
);
