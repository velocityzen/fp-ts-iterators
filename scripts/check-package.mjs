// Loads every public entry point of the built package the way a consumer
// would: through the exports map, with Node's own ESM and CommonJS loaders.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const entries = [
  "fp-ts-iterators",
  "fp-ts-iterators/AsyncIterable",
  "fp-ts-iterators/AsyncIterableEither",
  "fp-ts-iterators/AsyncIterableOption",
  "fp-ts-iterators/AsyncIterableReduce",
  "fp-ts-iterators/Iterable",
  "fp-ts-iterators/IterableEither",
  "fp-ts-iterators/IterableOption",
  "fp-ts-iterators/build/cjs/AsyncIterable",
];

for (const entry of entries) {
  const esm = await import(entry);
  const cjs = require(entry);
  if (Object.keys(esm).length === 0 || Object.keys(cjs).length === 0) {
    throw new Error(`${entry} loaded with no exports`);
  }
}

// a pipeline through the ESM build, end to end
const { AsyncIterable: AI } = await import("fp-ts-iterators");
const values = await AI.toArrayPar(2)(
  AI.map((n) => n * 2)(AI.fromIterable([1, 2, 3])),
)();
if (JSON.stringify(values) !== "[2,4,6]") {
  throw new Error(`unexpected result ${JSON.stringify(values)}`);
}

// iterables cross between the builds: a CommonJS source in an ESM pipeline,
// and the other way round
{
  const cjs = require("fp-ts-iterators").AsyncIterable;
  for (const [from, into] of [
    [cjs, AI],
    [AI, cjs],
  ]) {
    const crossed = await into.toArraySeq()(
      into.map((n) => n + 1)(
        from.filter((n) => n > 1)(from.fromIterable([1, 2, 3])),
      ),
    )();
    if (JSON.stringify(crossed) !== "[3,4]") {
      throw new Error(
        `unexpected result across builds ${JSON.stringify(crossed)}`,
      );
    }
  }
}

// the root exports every module as a namespace, AsyncIterableReduce included
for (const root of [
  await import("fp-ts-iterators"),
  require("fp-ts-iterators"),
]) {
  if (
    typeof root.AsyncIterableReduce?.reduceUntilWithIndexLimited !== "function"
  ) {
    throw new Error("the root has no AsyncIterableReduce namespace");
  }
}

console.log(`loaded ${entries.length} entry points with import and require`);
