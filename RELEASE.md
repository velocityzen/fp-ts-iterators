fp-ts-iterators 1.0.0 makes pipelines safe to pull in parallel: folds,
`flatMap`, filters and partitions give the same values one pull at a time or
many, keep the source order when asked, and no longer hang or run out of
memory. It adds the synchronous `IterableEither` and `IterableOption`, fills
out the API to match fp-ts in every module, and drops the `Generator` and
`AsyncGenerator` modules.

**Upgrading from 0.6?** The
[upgrade guide](https://github.com/velocityzen/fp-ts-iterators/blob/main/UPGRADING.md)
lists every change, how to spot affected code and what to write instead.

## Changed

- **`for await` needs `AsyncIterable.toAsyncGenerator`.** Library iterables
  give one element per `[Symbol.asyncIterator]()` call, so that folds can pull
  several at once, and a bare `for await` reads only the first. In 0.6, a
  pipeline built on `fromAsyncGenerator` read to the end; now every library
  iterable behaves the same.
- **Standard async iterables come in through
  `AsyncIterable.fromAsyncIterable`.** A Node stream, an async generator object
  or another library's iterable passed straight to a combinator loses
  elements, as it did in 0.6. The adapter reads it whole, and its result can be
  pulled in parallel.
- **`ap` applies the functions first**, as `Array.ap` does in fp-ts. `apS`,
  `apFirst` and `apSecond` change with it.
- **Source order under parallel folds is opt-in.** `flatMap` and the `*Par`
  folds take `{ keepOrder: true }`; by default values come as their pulls
  finish. Under a `*Par` fold, `flatMap` reads ahead into the next inner
  iterables, so their values interleave.
- **Indices count pulls as they start.** `*WithIndex` combinators number
  elements in the order their pulls started, which is the source position for
  a source read directly. `AsyncIterableEither`'s indexed filters count `Left`s
  too.
- **Value sources start over for every pipeline:** `of`, `fromIterable`,
  `fromLazyArg`, `fromIO`, `fromTask`, `fromAsyncGenerator` and `Do`. In 0.6
  the first pipeline used them up.
- **A `*Par` fold's limit must be a positive integer.** Anything else throws a
  `RangeError` when the fold is made. Large limits are cheap.
- **`AsyncIterableOption`'s `filter`, `filterMap` and `compact` drop values**
  instead of turning them into `None`, which stopped every fold after them.
- **Node.js 22 or later** is required, with fp-ts 2.16 or later. An `exports`
  map loads the ES module build for `import`, and every module has its own
  entry point, such as `fp-ts-iterators/AsyncIterable`.

## Removed

- The `Generator` and `AsyncGenerator` modules. Each of their five conversion
  helpers has a one-line replacement in `Iterable` or `AsyncIterable`, listed
  in the upgrade guide.

## Added

- **`IterableEither` and `IterableOption`**, the synchronous
  `AsyncIterableEither` and `AsyncIterableOption`, with an `IO` where the async
  modules take a `Task`. Their folds stop at the first `Left` or `None` and
  read no further.
- **Stream utilities** under `ReadonlyArray`'s names: `takeLeft`, `dropLeft`,
  `takeLeftWhile`, `dropLeftWhile`, `zip`, `zipWith`, `scanLeft`, `chunksOf`,
  `concat`, `append`, `prepend` and `replicate`.
- **Folds that stop at the answer:** `findFirst`, `findFirstMap`, `some`,
  `every` and `head`, with `Seq` and `Par` forms in `AsyncIterable`.
- **More folds:** `reduce` and its indexed form in every async module, as
  `Seq` and `Par` folds, and `foldMap` in `AsyncIterableEither` and
  `AsyncIterableOption`.
- **`partition`, `partitionMap` and `separate`** in every module. The two
  halves share one read of the source, so a single-use source can be split.
- **Error recovery:** `alt`, `orElse`, `orLeft` and `filterOrElse`, with their
  `W` forms, in `AsyncIterableEither`; `alt` and `guard` in
  `AsyncIterableOption`; `alt`, `zero` and `guard` in `Iterable` and
  `AsyncIterable`.
- **Instances:** `Alt`, `Zero`, `Alternative`, `Compactable`, `Filterable`,
  `FilterableWithIndex`, `Foldable`, `FoldableWithIndex`, `Bifunctor` and
  `MonadTask` where their laws hold.
- **The same indexed forms in every module**, and `uniqBy`, `flatMapIO`,
  `flatMapNullable` and the other functions listed in the upgrade guide.

## Deprecated

- `toArrayLimited` and `toIterableLimited`, now `toArrayPar` and
  `toIterablePar`.
- `getAsyncIteratorNextTask` and `reduceUntilWithIndexLimited` at the package
  root, now in `AsyncIterableReduce`.

The old names will be removed in 2.0.0.

## Fixed

- **Hangs:** `flatMap` on an empty source and under parallel pulls, Do
  notation with `bind`, folds over `fromAsyncGenerator`, and parallel folds
  that stop early when the element that decides them waits on a timer or I/O.
- **Out of memory:** filters over long runs of rejected elements, and very
  large parallel limits.
- **Wrong or lost values:** `unfoldTask` under parallel pulls,
  `AsyncIterableEither.flatMapTaskOption` and `flatMapIterable` after an
  error. A fold made once and run twice no longer returns the same array, and
  `Iterable` combinators no longer keep their state between iterations.
- **Speed:** pipelines are about 4–5× faster. Over 100,000 elements, a `map`
  went from 555 to 121 ns per element.

## Docs and tests

- The [API reference](https://velocityzen.github.io/fp-ts-iterators/) is
  generated by [fp-ts-docs](https://github.com/velocityzen/fp-ts-docs), as a
  searchable site with light and dark themes.
- Property tests built with Hegel compare pipelines with an array model, one
  pull at a time and in parallel, and check reuse, failures, partitions, the
  synchronous modules against the async ones, and the Functor, Apply and Monad
  laws.

**Full changelog:**
https://github.com/velocityzen/fp-ts-iterators/compare/0.6.5...1.0.0
