# fp-ts-iterators 1.0.0

Pipelines are now safe to pull in parallel, and about 4–5× faster. Folds,
`flatMap`, filters and partitions give the same values whether they are pulled
one at a time or many at once, keep the source order when you ask, and no
longer hang or run out of memory. This release also adds the synchronous
`IterableEither` and `IterableOption` modules and fills out the API to match
fp-ts.

**Upgrading from 0.6?** This release has breaking changes. The
[upgrade guide](https://github.com/velocityzen/fp-ts-iterators/blob/main/UPGRADING.md)
lists each one, how to spot affected code and what to write instead.

## ⚠️ Breaking Changes

- **Node.js 22 or later** is required, with fp-ts 2.16 or later. In Node,
  `import` now loads the ES module build.
- **`for await` needs `AsyncIterable.toAsyncGenerator`.** Library iterables
  hand out one element per `[Symbol.asyncIterator]()` call, which is what lets
  folds pull several at once, so a bare `for await` reads only the first.
- **Standard async iterables come in through
  `AsyncIterable.fromAsyncIterable`.** A Node stream, an async generator object
  or another library's iterable passed straight to a combinator loses elements,
  as it did in 0.6. The adapter reads it whole, and its result can be pulled in
  parallel.
- **`ap` applies the functions first**, as `Array.ap` does in fp-ts, and so do
  `apS`, `apFirst` and `apSecond`. The values are read to the end before the
  first result, so they have to be finite.
- **Parallel folds keep the source order only when asked.** Pass
  `{ keepOrder: true }` to `toArrayPar`, `toIterablePar`, `foldMapPar` or
  `flatMap`. By default, values come as their pulls finish, and under a
  parallel fold the inner iterables of `flatMap` interleave.
- **A `*Par` fold's limit must be a positive integer.** Anything else throws a
  `RangeError` when the fold is created. In 0.6, a limit of 0 or `NaN` hung and
  `Infinity` ran out of memory.
- **`AsyncIterableOption`'s `filter`, `filterMap` and `compact` drop values**
  instead of turning them into `None`, which stopped every fold after them.
- **`AsyncIterableEither`'s indexed filters count `Left`s too**, so
  `filterMapWithIndex` and three others pass different indices when the stream
  has `Left`s.
- **Two type signatures now match what the functions return:** the
  plain-predicate overload of `filterWithIndex` in `Iterable`, `AsyncIterable`
  and `AsyncIterableEither`, and `AsyncIterableEither.filterTaskEither`. Code
  that relied on the old types may not compile.
- **Removed:**
  - the `Generator` and `AsyncGenerator` modules. Each of their five helpers
    has a one-line replacement, listed in the upgrade guide;
  - `toArrayLimited` and `toIterableLimited`: use `toArrayPar` and
    `toIterablePar`, the same functions;
  - `getAsyncIteratorNextTask` and `reduceUntilWithIndexLimited` at the package
    root: use them from `AsyncIterableReduce`.

## ✨ New Features

- **`IterableEither` and `IterableOption`**: the synchronous
  `AsyncIterableEither` and `AsyncIterableOption`. They take an `IO` where the
  async modules take a `Task`, and their folds stop reading at the first `Left`
  or `None`.
- **Folds that stop at the answer**: `findFirst`, `findFirstMap`, `some` and
  `every`, with `Seq` and `Par` forms in `AsyncIterable`, and `head`.
- **Stream utilities** in `Iterable` and `AsyncIterable`, under
  `ReadonlyArray`'s names: `takeLeft`, `dropLeft`, `takeLeftWhile`,
  `dropLeftWhile`, `zip`, `zipWith`, `scanLeft`, `chunksOf`, `concat`,
  `append`, `prepend` and `replicate`.
- **`partition`, `partitionMap` and `separate`** in every module. The two
  halves share one read of the source, so even a single-use source can be
  split.
- **More folds**: `reduce` and `reduceWithIndex`, as `Seq` and `Par` folds, in
  every async module, and `foldMap` in `AsyncIterableEither` and
  `AsyncIterableOption`.
- **Error recovery**: `alt`, `orElse`, `orLeft` and `filterOrElse`, with their
  `W` forms, in `AsyncIterableEither`; `alt` and `guard` in
  `AsyncIterableOption`; `alt`, `zero` and `guard` in `Iterable` and
  `AsyncIterable`.
- **`keepOrder`**, an option on `flatMap` and on the parallel folds that
  collect or combine values (`toArrayPar`, `toIterablePar`, `reducePar`,
  `foldMapPar` and their indexed forms), for values in source order.
- **`AsyncIterable.fromAsyncIterable` and `AsyncIterable.toAsyncGenerator`**,
  to cross between library iterables and standard ones.
- **`uniqBy`** in `Iterable` and `AsyncIterable`: like `uniq`, but it compares
  keys the way a `Set` does, so it takes linear time where `uniq` takes
  quadratic.
- **A consistent API**: every module has the same indexed forms, along with
  new instances such as `Alt`, `Zero`, `Alternative`, `Compactable`,
  `Filterable` and `Foldable`, and helpers such as `flatMapIO`,
  `flatMapNullable`, `fromOption` and `fromEither`. The upgrade guide lists
  them all.
- **An entry point per module**, such as `fp-ts-iterators/AsyncIterable`, and
  a native ES module build next to the CommonJS one.

## 🔧 Improvements

- **Faster pipelines.** Over 100,000 elements, a `map` went from 555 to 121 ns
  per element (a native async generator takes 83), five `map`s from 1,170 to
  237, and `flatMap` from 1,067 to 265.
- **Large parallel limits are cheap.** A fold starts up to 256 pulls, then
  starts more only while the source keeps giving values, so `toArrayPar` over a
  short source returns in under a millisecond at any limit.
- **Runs in browsers and edge runtimes** without a Node polyfill: the library
  no longer imports `node:process`.
- **A new docs site** at https://velocityzen.github.io/fp-ts-iterators/, built
  with [fp-ts-docs](https://github.com/velocityzen/fp-ts-docs), with search,
  light and dark themes, linked type names and source links. Links to the old
  pages still work.

## 🐛 Fixes

- `flatMap` over an empty source never finished, and neither did anything
  built on it, such as `flatten`, `tap` and Do notation's `bind`. With several
  pulls in flight, `flatMap` could also leave one waiting forever.
- Folds over `fromAsyncGenerator` never finished.
- A parallel fold that stops early, such as `AsyncIterableEither`'s at a
  `Left`, hung on an endless source when the element that decides it waited on
  a timer or I/O, and timers elsewhere stopped firing.
- Filters ran out of memory on long runs of rejected elements: 2.3 GB for 2
  million in a row. They now stay at a few megabytes.
- `flatMapIterable` copied each inner iterable in full, so an endless one ran
  out of memory and a very large one overflowed the stack. It hung or lost the
  next value after an error, too.
- A fold created once and run twice returned the same array, so the first
  result changed under the caller.
- `Iterable` combinators kept their state between iterations, so a second
  `for...of` went on from where the first stopped. This also broke
  `Iterable.ap`.
- Sources built from values (`of`, `fromIterable`, `fromLazyArg`, `fromIO`,
  `fromTask` and `Do`) were used up by the first pipeline. Each pipeline now
  gets its own copy.
- `ap` rejected when there were no functions, and gave wrong values under
  parallel pulls.
- `unfoldTask` ran its step on the same seed under parallel pulls and gave
  duplicates.
- `*WithIndex` combinators passed the order values arrived in instead of their
  position under parallel pulls, so the indexed filters kept or dropped the
  wrong elements.
- `AsyncIterableEither.flatMapTaskOption` turned every `Left` into the
  `onNone` error.

**Full changelog:**
https://github.com/velocityzen/fp-ts-iterators/compare/0.6.5...1.0.0
