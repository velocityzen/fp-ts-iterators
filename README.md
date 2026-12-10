# AsyncIterable and Iterable with fp-ts

[![NPM Version](https://img.shields.io/npm/v/fp-ts-iterators.svg?style=flat-square)](https://www.npmjs.com/package/fp-ts-iterators)
[![NPM Downloads](https://img.shields.io/npm/dt/fp-ts-iterators.svg?style=flat-square)](https://www.npmjs.com/package/fp-ts-iterators)

[fp-ts](https://gcanti.github.io/fp-ts) instances and combinators for
`Iterable` and `AsyncIterable`, with `Either` and `Option` streams and folds
that pull several elements at once. Generators are iterables, so every
function takes them as they are.

**Upgrading from 0.6?** 1.0.0 changes how async iterables meet `for await`,
how parallel folds order their results and how indices are counted, and it
removes the `Generator` and `AsyncGenerator` modules and a few old names. The
[upgrade guide](https://github.com/velocityzen/fp-ts-iterators/blob/main/UPGRADING.md)
lists every change and what to do about it.

## Installation

```
npm install fp-ts fp-ts-iterators
```

It needs Node.js 22 or later. `fp-ts` 2.16 or later is a peer dependency. Make sure to always have a single version of `fp-ts` installed in your project. Multiple versions are known to cause `tsc` to hang during compilation. You can check the versions currently installed using `npm ls fp-ts` (make sure there's a single version and all the others are marked as `deduped`).

Import the whole library, or one module at a time (ESM or CommonJS):

```ts
import { AsyncIterable as AI } from "fp-ts-iterators";
import * as AIE from "fp-ts-iterators/AsyncIterableEither";
```

Module paths such as `fp-ts-iterators/AsyncIterableEither` need TypeScript's
`moduleResolution` set to `node16`, `nodenext` or `bundler`. With the older
`node` setting, import from the package root.

## Modules

| Module                                                                                                     |                                                                                                |
| ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`Iterable`](https://velocityzen.github.io/fp-ts-iterators/modules/Iterable.ts.html)                       | Lazy combinators over `Iterable`.                                                              |
| [`IterableEither`](https://velocityzen.github.io/fp-ts-iterators/modules/IterableEither.ts.html)           | Iterables of `Either<E, A>`: the sync `AsyncIterableEither`, with folds that stop at a `Left`. |
| [`IterableOption`](https://velocityzen.github.io/fp-ts-iterators/modules/IterableOption.ts.html)           | Iterables of `Option<A>`: the sync `AsyncIterableOption`, with folds that stop at a `None`.    |
| [`AsyncIterable`](https://velocityzen.github.io/fp-ts-iterators/modules/AsyncIterable.ts.html)             | Async streams that can be pulled in parallel, and the folds that run them.                     |
| [`AsyncIterableEither`](https://velocityzen.github.io/fp-ts-iterators/modules/AsyncIterableEither.ts.html) | Streams of `Either<E, A>`: elements that can fail, and folds that stop at a `Left`.            |
| [`AsyncIterableOption`](https://velocityzen.github.io/fp-ts-iterators/modules/AsyncIterableOption.ts.html) | Streams of `Option<A>`, and folds that stop at a `None`.                                       |
| [`AsyncIterableReduce`](https://velocityzen.github.io/fp-ts-iterators/modules/AsyncIterableReduce.ts.html) | The reducer the folds are built on, for folds the modules don't offer.                         |

# How the iterables behave

`AsyncIterable` values in this library are **pulled, not iterated**. Every
`[Symbol.asyncIterator]()` call on one of them yields one element, taken from a
cursor the iterable shares between calls. That is what lets the `*Par` folds
and `flatMap` pull several elements at once:

```ts
import { pipe } from "fp-ts/function";
import { AsyncIterable as AI } from "fp-ts-iterators";

const fetchText = (url: string) => () => fetch(url).then((res) => res.text());

const pages = pipe(
  AI.fromIterable(urls),
  AI.flatMapTask(fetchText),
  AI.toArrayPar(4), // up to 4 requests at a time
);

const bodies = await pages();
```

A few rules follow from that:

- **Sources built from values can be reused.** `of`, `fromIterable`,
  `fromLazyArg`, `fromIO`, `fromTask`, `fromAsyncGenerator` and `Do` give every
  pipeline built from them their own copy.
- **Other sources are single-use**, and so is a pipeline: once a fold has read
  it to the end, it is empty.
- **Convert at the edges.** A standard async iterable, such as an async
  generator, a Node stream or another library's iterable, has to come in
  through `AI.fromAsyncIterable` (or `AI.fromAsyncGenerator` for a generator
  function). Results go out to `for await` through `AI.toAsyncGenerator`. A
  `for await` straight over a library iterable reads only its first element.

```ts
const lines = pipe(
  AI.fromAsyncIterable(readline.createInterface({ input: stream })),
  AI.filter((line) => line.length > 0),
);

for await (const line of AI.toAsyncGenerator(lines)) {
  console.log(line);
}
```

- **`partition` splits one read in two.** Both halves of `partition`,
  `partitionMap` and `separate` pull from one shared read of the source, so a
  single-use source can be split. An element read for the other half waits in
  a buffer until that half takes it: read both halves, or the unread one's
  elements stay in memory.

- **Errors** from a source reject the fold with "This should never have
  happened", the original error as its `cause`. Wrap a source that can fail
  with `AsyncIterableEither.tryCatch` or `AsyncIterableOption.tryCatch` to get
  them as values.

- **The sync modules**, `Iterable`, `IterableEither` and `IterableOption`, are
  plain lazy iterables, read with `for...of` or their folds. A pipeline reads
  its source again each time it is iterated: an array gives the same elements
  every time, and a generator object only the first time. A throw from a
  source goes straight to the reader; wrap the source with
  `IterableEither.tryCatch` or `IterableOption.tryCatch` to get it as a last
  `Left` or `None`.

# Folds

A pipeline runs when a fold pulls it. Each fold comes in two versions:

- **`*Seq`** (`toArraySeq()`, `foldMapSeq(M)`, `reduceSeq(b, f)`) pulls one
  element at a time.
- **`*Par`** (`toArrayPar(limit)`, `foldMapPar(M, limit)`,
  `reducePar(b, f, limit)`) takes its `*Seq` twin's arguments, then `limit`,
  and keeps up to `limit` pulls in flight. `limit` is a positive integer;
  anything else throws a `RangeError` when the fold is made. Up to 256 pulls
  start at once, and above that each pull that brings a value starts up to two
  more, so a short source is pulled at most about 256 plus twice its length
  times, whatever the limit.

A `*Par` fold also leaves room for the rest of the program. Once 16,384 of its
pulls have finished without the event loop getting a turn, it starts no new
pull until the event loop has had one. A pull waiting on a timer or I/O then
finishes even while the others answer at once, and timers elsewhere still fire
during a long fold. `*Seq` folds need no such pause: while their one pull
waits, the event loop runs.

`findFirstSeq`, `findFirstMapSeq`, `someSeq` and `everySeq` stop at the
answer, and their `*Par` twins stop starting pulls once it is known.
`findFirstPar` waits for the pulls in flight before it answers, so it gives the
first match by source position, as `findFirstSeq` does.

The `AsyncIterableEither` folds stop at the first `Left` and return it in a
`TaskEither`. The `AsyncIterableOption` folds stop at the first `None` and
return the values before it.

The sync modules have one version of each fold, `toArray`, `reduce`,
`foldMap` and their indexed forms, which reads in order. The `IterableEither`
folds stop at the first `Left` and return an `Either`; the `IterableOption`
folds stop at the first `None` and return the values before it. Neither reads
the source past where it stops.

**Parallel folds keep the source order only when asked.** By default
`toArrayPar(n)` and the other `*Par` folds take values as their pulls finish,
the cheapest way, and the `AsyncIterableEither` and `AsyncIterableOption`
versions stop at the first `Left` or `None` to arrive. Pass
`{ keepOrder: true }` to get the order of `*Seq`:

```ts
const inOrder = pipe(
  AI.fromIterable(urls),
  AI.flatMapTask(fetchText),
  AI.toArrayPar(4, { keepOrder: true }), // in the order of toArraySeq()
);
```

- With `keepOrder`, `toArrayPar` gives the same result as `toArraySeq()` for a
  source read directly or through one-to-one combinators such as `map` and
  `flatMapTask`, and stops at the first `Left` or `None` in that order.
  `foldMapPar(M, n, { keepOrder: true })` and
  `reducePar(b, f, n, { keepOrder: true })` combine in that order too, so they
  match `foldMapSeq` and `reduceSeq` for any monoid or reducer.
- `flatMap` takes the same option, `flatMap(f, { keepOrder: true })`, to hand
  its values out in source order under parallel pulls. Without it, values from
  neighbouring inner iterables can interleave.
- `filter` and `flatMapIterable` can hand out elements in a different order
  either way.
- `takeLeft`, `zip`, `scanLeft` and `chunksOf` give pull `k` the `k`-th
  result, so `keepOrder` puts them in source order. `takeLeftWhile`,
  `dropLeftWhile` and `scanLeft` decide by source position, so under parallel
  pulls they keep the same elements as one pull at a time.
- `mapWithIndex` and the other `*WithIndex` combinators number elements in the
  order their pulls started: the source position for a source read directly or
  through one-to-one combinators, whatever order the values arrive in.

# Documentation

**Disclaimer**. Teaching functional programming is out of scope of this project, so the documentation assumes you already know what FP is.

- [API reference](https://velocityzen.github.io/fp-ts-iterators/), generated
  from the source with `npm run docs` by
  [fp-ts-docs](https://github.com/velocityzen/fp-ts-docs)
- [Upgrading from 0.6 to 1.0](https://github.com/velocityzen/fp-ts-iterators/blob/main/UPGRADING.md)
- [fp-ts docs](https://gcanti.github.io/fp-ts)
- [ecosystem](https://gcanti.github.io/fp-ts/ecosystem/)

# License

The MIT License (MIT)
