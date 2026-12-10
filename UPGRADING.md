# Upgrading from 0.6 to 1.0

1.0.0 removes the `Generator` and `AsyncGenerator` modules and a few old
names, each with a one-line replacement, and keeps every other export of
0.6.5. The compiler flags every removed name, and most code compiles and runs
as it is. What changed is behaviour:

- how library iterables meet `for await` and standard async iterables;
- the order of `ap` and of `flatMap` under parallel folds;
- how indices are counted;
- what happens when a source feeds more than one pipeline;
- what the `AsyncIterableOption` filters do with the values they drop.

Each section below says what changed, how to spot affected code and what to
write instead. The 0.6.5 and 1.0.0 results quoted were produced by running
both versions.

The examples use these imports:

```ts
import { pipe } from "fp-ts/function";
import * as O from "fp-ts/Option";
import {
  AsyncIterable as AI,
  AsyncIterableOption as AIO,
} from "fp-ts-iterators";

const delay = (ms: number) => () =>
  new Promise<number>((resolve) => setTimeout(() => resolve(ms), ms));
```

## Checklist

1. Run on Node.js 22 or later.
2. Replace the `Generator` and `AsyncGenerator` functions (see below).
3. `for await` over a library iterable: wrap it in `AI.toAsyncGenerator`.
4. Node streams, async generator objects and other libraries' async iterables:
   bring them in with `AI.fromAsyncIterable`.
5. `ap`, `apS`, `apFirst` and `apSecond` now apply the functions first.
6. `flatMap` under a `*Par` fold: add `{ keepOrder: true }` if you need source
   order.
7. `*WithIndex` combinators under parallel pulls, and the indexed filters of
   `AsyncIterableEither`, count differently.
8. A `*Par` fold's `limit` must be a positive integer.
9. `AsyncIterableOption.filter`, `filterMap` and `compact` drop values instead
   of turning them into `None`.
10. Replace `toArrayLimited`, `toIterableLimited` and the reducer functions
    at the package root (see [Removed names](#removed-names)).

## Requirements

- **Node.js 22 or later.** 0.6 declared no `engines`.
- **fp-ts 2.16 or later**, as before.
- **TypeScript:** the new subpath imports (`fp-ts-iterators/AsyncIterable`)
  need `moduleResolution` set to `node16`, `nodenext` or `bundler`. With the
  older `node` (`node10`) setting, import from the package root:
  `import { AsyncIterable as AI } from "fp-ts-iterators"`.

## `Generator` and `AsyncGenerator` are gone

The two modules held five conversion helpers. Generators are iterables, so
every `Iterable` function takes one as it is, and `AsyncIterable` covers the
rest:

| 0.6                                    | 1.0                                               |
| -------------------------------------- | ------------------------------------------------- |
| `Generator.fromIterable(xs)`           | `xs[Symbol.iterator]()`, or pass `xs` itself      |
| `AsyncGenerator.fromIterable(xs)`      | `AI.fromIterable(xs)`                             |
| `AsyncGenerator.fromLazyArg(f)`        | `AI.fromLazyArg(f)`                               |
| `AsyncGenerator.fromTask(t)`           | `AI.fromTask(t)`                                  |
| `AsyncGenerator.fromAsyncIterable(fa)` | `AI.toAsyncGenerator(fa)`, for a library iterable |

The `AI` functions give an iterable a pipeline can pull. Where code needs a
standard `AsyncGenerator`, wrap the result in `AI.toAsyncGenerator`.

## `for await` needs `toAsyncGenerator`

Library iterables are pulled one element per `[Symbol.asyncIterator]()` call,
so that a fold can pull several elements at once. `for await` makes that call
once, so it reads one element. In 0.6.5 most pipelines already behaved this
way. A pipeline built on `fromAsyncGenerator` was the exception: it read to
the end. In 1.0.0 every library iterable behaves the same, and
`AI.toAsyncGenerator` turns one into a standard async generator:

```ts
const doubled = pipe(
  AI.fromAsyncGenerator(async function* () {
    yield 1;
    yield 2;
    yield 3;
  }),
  AI.map((n) => n * 10),
);

for await (const n of doubled) {
  // 0.6.5: 10, 20, 30. 1.0.0: 10 only.
}

for await (const n of AI.toAsyncGenerator(doubled)) {
  // 1.0.0: 10, 20, 30
}
```

Do the same wherever a library iterable leaves for code that iterates it
the standard way: `Array.fromAsync`, `Readable.from`, `stream.pipeline` or
another library.

## Standard async iterables come in through `fromAsyncIterable`

Passing a Node stream, an async generator object or another library's
iterable straight into a combinator loses elements: a fold reads only some of
them, and `toArraySeq` only the first. That was true in 0.6.5 too. 1.0.0 adds
the adapter that fixes it:

```ts
const numbers = async function* () {
  yield 1;
  yield 2;
  yield 3;
};

// both versions: [10]
pipe(
  numbers(),
  AI.map((n) => n * 10),
  AI.toArraySeq(),
);

// 1.0.0: [10, 20, 30]
pipe(
  AI.fromAsyncIterable(numbers()),
  AI.map((n) => n * 10),
  AI.toArraySeq(),
);
```

`fromAsyncIterable` reads the source through one iterator and queues the
pulls, so the result can be pulled in parallel. It is single-use, like the
source. It never calls `return()`, so a fold that stops early, for example at
a `Left`, leaves the source open: close it yourself if it holds a resource.

For a generator function, `AI.fromAsyncGenerator(f)` is still the shortest
way in, and it now works with every fold:

- In 0.6.5 it started the generator again on every pull, so a fold over it
  never finished. `toArraySeq` threw `RangeError: Invalid array length`.
- In 1.0.0 every pipeline built from it calls `f` once and reads that
  generator to the end.

## `ap` applies the functions first

`ap` now matches `Array.ap` in fp-ts: the first function goes to every value,
then the next function. `fa` is read to the end once, when the first function
arrives, so it must be finite. `apS` (in Do notation), `apFirst` and
`apSecond` are built on `ap` and change with it:

| Expression                                                                                    | 0.6.5                    | 1.0.0                    |
| --------------------------------------------------------------------------------------------- | ------------------------ | ------------------------ |
| `pipe(AI.fromIterable([f, g]), AI.ap(AI.fromIterable([1, 2])))`                               | `f(1), g(1), f(2), g(2)` | `f(1), f(2), g(1), g(2)` |
| `pipe(AI.Do, AI.apS("a", AI.fromIterable([1, 2])), AI.apS("b", AI.fromIterable(["x", "y"])))` | `1x, 2x, 1y, 2y`         | `1x, 1y, 2x, 2y`         |
| `pipe(AI.fromIterable([1, 2]), AI.apFirst(AI.fromIterable(["x", "y"])))`                      | `1, 2, 1, 2`             | `1, 1, 2, 2`             |

`apS` now gives the same order as `bind`. In 0.6.5, Do notation with `bind`
hung.

## Parallel folds keep the source order only when asked

`toArrayPar` and `toIterablePar` (in `AsyncIterable`, `AsyncIterableEither`
and `AsyncIterableOption`), `foldMapPar` and `foldMapWithIndexPar` take a new
`{ keepOrder?: boolean }` option. By default they take values as their pulls
finish, which is what 0.6.5 did, so nothing changes unless you want the source
order:

```ts
const timed = pipe(AI.fromIterable([30, 10, 20]), AI.flatMapTask(delay));

pipe(timed, AI.toArrayPar(3)); // [10, 20, 30], as in 0.6.5
pipe(timed, AI.toArrayPar(3, { keepOrder: true })); // [30, 10, 20]
```

With `keepOrder`, the result is the same as `toArraySeq()` for a source read
directly or through one-to-one combinators such as `map` and `flatMapTask`.
`foldMapPar(M, n, { keepOrder: true })` then matches `foldMapSeq` for any
monoid. The `AsyncIterableEither` and `AsyncIterableOption` folds stop at the
first `Left` or `None` to arrive, or, with `keepOrder`, at the first in source
order.

## `flatMap` under a parallel fold interleaves inner iterables

In 0.6.5 `flatMap` read its inner iterables mostly one after another, even
under a `*Par` fold, where it could also hang. In 1.0.0 pulls that are waiting
read ahead into the next inner iterables, so their values interleave. With
`{ keepOrder: true }` they come in source order:

```ts
const pair = (n: number) =>
  pipe(AI.fromIterable([n, n + 1]), AI.flatMapTask(delay));
const source = AI.fromIterable([10, 20, 30]);

pipe(source, AI.flatMap(pair), AI.toArrayPar(4));
// 0.6.5: [10, 11, 20, 21, 30, 31]
// 1.0.0: [10, 20, 11, 30, 21, 31]

pipe(source, AI.flatMap(pair, { keepOrder: true }), AI.toArrayPar(4));
// 1.0.0: [10, 11, 20, 21, 30, 31]
```

With one pull at a time (the `*Seq` folds) the order is the same as before.
`keepOrder` costs about 5% with one pull at a time and 30–40% at a limit of 64.
Even with it, `flatMap` is about 4× faster than in 0.6.5.

## Indices

- **`*WithIndex` combinators number elements in the order their pulls
  started.** This affects `mapWithIndex`, `filterWithIndex`,
  `filterMapWithIndex` and the rest. Under a `*Par` fold, for a source read
  directly or through one-to-one combinators, that order is the source
  position. 0.6.5 passed the order the values arrived in. With one pull at a
  time nothing changes:

  ```ts
  pipe(
    AI.fromIterable([30, 10, 20]),
    AI.flatMapTask(delay),
    AI.mapWithIndex((i, ms) => `${i}:${ms}`),
    AI.toArrayPar(3),
  );
  // 0.6.5: ["0:10", "1:20", "2:30"]
  // 1.0.0: ["1:10", "2:20", "0:30"]
  ```

- **`AsyncIterableEither`'s indexed filters count every element, `Left`s
  included,** as its `filterWithIndex` always did. This affects
  `filterMapWithIndex`, `filterMapTaskWithIndex`,
  `filterMapTaskEitherWithIndex` and `filterTaskEitherWithIndex`. 0.6.5
  counted `Right`s only, a number that can't be known when a parallel pull
  starts. Over `[left("x"), right("a"), right("b")]`, 0.6.5 passed `0` and
  `1`; 1.0.0 passes `1` and `2`.

- **Fold indices can have gaps.** `foldMapWithIndexPar` and
  `AsyncIterableReduce.reduceUntilWithIndexLimited` number values in the order
  their pulls started too. A pull that found the end leaves its number unused.

## Value sources feed every pipeline built from them

`of`, `fromIterable`, `fromLazyArg`, `fromIO`, `fromTask`, `fromAsyncGenerator`
and `Do` start over for every pipeline built from them. In 0.6.5 the first
pipeline used them up:

```ts
const ids = AI.fromIterable([1, 2, 3]);

pipe(
  ids,
  AI.map((n) => n * 10),
  AI.toArraySeq(),
); // [10, 20, 30]
pipe(
  ids,
  AI.map((n) => -n),
  AI.toArraySeq(),
);
// 0.6.5: []
// 1.0.0: [-1, -2, -3]
```

A pipeline is still single-use: once a fold has read `pipe(ids, AI.map(f))` to
the end, it is empty. Sources that are not built from values, such as
`fromAsyncIterable`, are single-use too.

## A parallel limit must be a positive integer

`toArrayPar(0)`, or a negative, fractional, `NaN` or `Infinity` limit, throws
a `RangeError` when the fold is made. In 0.6.5 a limit of `0` hung. If you
compute the limit, clamp it:

```ts
AI.toArrayPar(Math.max(1, Math.floor(n)));
```

Large limits are cheap now. Up to 256 pulls start at once, and above that each
pull that brings a value starts up to two more. In 0.6.5,
`toArrayPar(1_000_000_000)` over three elements ran out of memory.

## `AsyncIterableOption` filters drop values

`filter`, `filterMap` and `compact` in `AsyncIterableOption` used to turn a
value they rejected into `None`. Every `AsyncIterableOption` fold stops at the
first `None`, so a fold after a filter stopped at the first rejected value.
They now drop the value, as the filters of `AsyncIterable` and
`AsyncIterableEither` do. A `None` already in the stream stays, and the folds
still stop at it.

| Expression                                                                               | 0.6.5 | 1.0.0    |
| ---------------------------------------------------------------------------------------- | ----- | -------- |
| `pipe(AIO.fromIterable([1, 2, 3, 4]), AIO.filter((n) => n % 2 === 0), AIO.toArraySeq())` | `[]`  | `[2, 4]` |
| `pipe(AIO.fromIterable([O.some(1), O.none, O.some(3)]), AIO.compact, AIO.toArraySeq())`  | `[1]` | `[1, 3]` |

To end the stream at the first rejected value, as before, map it to `None`:
`AIO.flatMapOption((a) => (predicate(a) ? O.some(a) : O.none))`.

## Imports

`package.json` now has an `exports` map. These paths resolve:

- `fp-ts-iterators`;
- `fp-ts-iterators/<Module>`, for `AsyncIterable`, `AsyncIterableEither`,
  `AsyncIterableOption`, `AsyncIterableReduce`, `Iterable`, and the new
  `IterableEither` and `IterableOption`;
- `fp-ts-iterators/build/...`, the deep paths 0.6 had, with or without `.js`.

In Node, `import` now loads the ES module build. 0.6.5 had no `exports`, so it
loaded the CommonJS build. `require` still loads CommonJS. Iterables from one
build work with combinators from the other.

## Types

A few signatures now match what the functions return, so code that relied on
the old types can show new compile errors:

- **`filterWithIndex`** in `Iterable`, `AsyncIterable` and
  `AsyncIterableEither`, plain-predicate overload: it now returns the type it
  is given, as in fp-ts. Before, it claimed to narrow to any subtype.
- **`AsyncIterableEither.filterTaskEither`**, second overload: it returns
  `AsyncIterableEither<E, A>`. Before, it claimed `AsyncIterable<A>`.

## Removed names

These 0.6 names are gone. Each has a replacement that does the same thing:

| 0.6                                                                                  | 1.0                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------- |
| `toArrayLimited` in `AsyncIterable`, `AsyncIterableEither`, `AsyncIterableOption`    | `toArrayPar`, the same function                   |
| `toIterableLimited` in `AsyncIterable`, `AsyncIterableEither`, `AsyncIterableOption` | `toIterablePar`, the same function                |
| `getAsyncIteratorNextTask` at the package root                                       | `AsyncIterableReduce.getAsyncIteratorNextTask`    |
| `reduceUntilWithIndexLimited` at the package root                                    | `AsyncIterableReduce.reduceUntilWithIndexLimited` |

## New in 1.0.0

- `AsyncIterable.fromAsyncIterable` and `AsyncIterable.toAsyncGenerator`, to
  cross between library iterables and standard ones.
- `AsyncIterable.OrderOptions`, `{ keepOrder?: boolean }`, taken by `flatMap`
  and the parallel folds.
- The `AsyncIterableReduce` namespace at the package root.
- `Iterable.uniqBy` and `AsyncIterable.uniqBy`: like `uniq`, but they compare
  by a key in a `Set`, so they take linear time where `uniq` takes quadratic.
- Every module now has the same indexed forms: `mapWithIndex`,
  `flatMapWithIndex` and `flatMapTaskWithIndex` in `AsyncIterableEither` and
  `AsyncIterableOption`, with their `FunctorWithIndex` instances;
  `flatMapWithIndex` in `Iterable` and `AsyncIterable`, where it takes
  `keepOrder` like `flatMap`. In the `Either` and `Option` streams the index
  counts `Left`s and `None`s, as the indexed filters do.
- The `AsyncIterableOption` filters `AsyncIterableEither` already had:
  `filterWithIndex`, `filterTask`, `filterTaskWithIndex`, `filterMapWithIndex`,
  `filterMapTask` and `filterMapTaskWithIndex`.
- Reduce folds next to `foldMap`: `reduceSeq`, `reducePar`,
  `reduceWithIndexSeq` and `reduceWithIndexPar` in `AsyncIterable`,
  `AsyncIterableEither` and `AsyncIterableOption`, and `foldMapWithIndexSeq`.
  The `AsyncIterableEither` and `AsyncIterableOption` modules also get
  `foldMapSeq`, `foldMapPar` and `foldMapWithIndexPar`. Like `toArray*`, they
  stop at the first `Left` (which becomes the result) or `None`. The parallel
  ones take `keepOrder`. A `*Par` fold takes the arguments of its `*Seq`
  twin, then `limit` and the options.
- `AsyncIterable`: the `MonadTask` instance; `flatMapIO`, `fromOption` and
  `fromEither`, which `Iterable` gets too.
- `AsyncIterableEither`: the `Bifunctor` instance; `apFirstW`, `apSecondW`,
  `apSW` and `bindW`; `fromIOEitherK`, `fromTaskOptionK`, `liftNullable` and
  `liftOption`.
- `AsyncIterableOption`: `fromNullableK` and `flattenIterable`.
- `alt`, `altW`, `zero` and `guard`, with the `Alt`, `Zero` and `Alternative`
  instances, in `Iterable` and `AsyncIterable`. `alt` concatenates, as
  `ReadonlyArray.alt` does. Under parallel pulls `AsyncIterable.alt` reads its
  second iterable in the order the pulls started, so a `*Par` fold with
  `keepOrder` gives the first iterable's elements, then the second's.
- Error recovery in `AsyncIterableEither`, element by element, as `flatMap`
  handles values: `orElse` and `orElseW` replace each `Left e` with the
  elements of `onLeft(e)`, and `alt` and `altW` with those of `that()`.
  `orLeft` maps each error through a `Task`. `filterOrElse` and
  `filterOrElseW` turn each failing `Right` into a `Left`. Also
  `flatMapNullable`, `flatMapIO`, `flatMapIOEither` and the `Alt` instance.
- `AsyncIterableOption`: `alt` and `altW` replace each `None` with the
  elements of `second()`; the `Alt` and `Zero` instances, `guard`,
  `flatMapNullable` and `flatMapIO`. There is no `Alternative` instance: `ap`
  does not distribute over an `alt` that replaces each `None`.
- `partition`, `partitionMap`, their indexed forms and `separate`, in every
  module. The two halves share one read of the source, so a single-use source
  such as a generator can be split; elements read for one half wait in a
  buffer until it takes them. In `AsyncIterableEither` and
  `AsyncIterableOption` each `Left` or `None` goes to both halves, as the
  filters keep them. `AsyncIterableEither` also gets `compact`.
- The `Compactable`, `Filterable` and `FilterableWithIndex` instances in every
  module, and in `Iterable` the `Foldable` and `FoldableWithIndex` instances,
  with `reduceRight` and `reduceRightWithIndex`.
- Stream utilities in `Iterable` and `AsyncIterable`, under `ReadonlyArray`'s
  names: `takeLeft`, `dropLeft`, `takeLeftWhile`, `dropLeftWhile`, `zip`,
  `zipWith`, `scanLeft`, `chunksOf`, `concat`, `append` and `prepend` (with
  `concatW`, `appendW` and `prependW`), and the constructor `replicate`.
  Counts are rounded toward zero, and below 1 take or drop nothing, as
  `ReadonlyArray` documents. Under parallel pulls `takeLeft(n)` reads the
  source `n` times at most, `zip` pairs the k-th pulls, `chunksOf` chunks hold
  consecutive positions, and `takeLeftWhile`, `dropLeftWhile` and `scanLeft`
  decide in source order.
- Folds that stop at the answer: `findFirst`, `findFirstMap`, `some`, `every`
  and `head` in `Iterable`; `findFirstSeq`, `findFirstPar`,
  `findFirstMapSeq`, `findFirstMapPar`, `someSeq`, `somePar`, `everySeq`,
  `everyPar` and `head` in `AsyncIterable`. `findFirstPar` gives the first
  match by position, as `findFirstSeq` does.
- `IterableEither`, the synchronous `AsyncIterableEither`, with the same
  constructors, combinators, error recovery, filters, partitions and
  instances, and an `IO` where the async module takes a `Task` (`matchE`,
  `orLeft`). Its folds, `toArray`, `reduce`, `reduceWithIndex`, `foldMap` and
  `foldMapWithIndex`, return an `Either` and stop at the first `Left`,
  reading no further. `tryCatch` turns a throw from the source into a last
  `Left`, and `AsyncIterableEither.fromIterableEither` reads one as an async
  stream. The `Iterable` stream utilities work on it as they are.
- `IterableOption`, the synchronous `AsyncIterableOption`, with the same
  constructors, combinators, filters, partitions and instances (`Alt` and
  `Zero`, and no `Alternative`, for the same reason), and an `IO` where the
  async module takes a `Task`. Its folds, `toArray`, `reduce`,
  `reduceWithIndex`, `foldMap` and `foldMapWithIndex`, take the values before
  the first `None` and read no further. `tryCatch` turns a throw from the
  source into a last `None`. `IterableOption.fromIterableEither`,
  `IterableEither.fromIterableOption` and
  `AsyncIterableOption.fromIterableOption` convert between them.
- The [API reference](https://velocityzen.github.io/fp-ts-iterators/) is now a
  searchable site with light and dark themes.

## Fixed

If your 0.6.5 code works around one of these, the workaround can go:

- **Hangs:**
  - `flatMap` hung on an empty source, and could hang under parallel pulls.
    Do notation with `bind` hung.
  - Folds over `fromAsyncGenerator` never finished.
  - A parallel fold that stops early, such as `AsyncIterableEither`'s at a
    `Left`, hung on an endless source when the element that decides it waited
    on a timer or I/O while the others answered at once; on a finite source it
    read everything first. Timers elsewhere did not fire in the meantime.
- **Out of memory:**
  - Filters ran out of memory on long runs of rejected elements: 2.3 GB for 2
    million in a row.
  - Very large parallel limits ran out of memory, even over a short source.
- **Accumulators and state:**
  - A fold made once and run over two sources returned the same array both
    times, so the first result changed under the caller.
  - `Iterable` combinators kept their state between iterations, so a second
    `for...of` went on from where the first stopped.
- **Wrong or lost values:**
  - `unfoldTask` under parallel pulls ran its step on the same seed and
    emitted duplicates.
  - `AsyncIterableEither.flatMapTaskOption` turned every `Left` into the
    `onNone` error.
  - `flatMapIterable` hung after an error, lost the next value, and copied each
    inner iterable in full.
- **Speed:** pipelines are about 4–5× faster. Over 100,000 elements, a `map`
  went from 555 to 121 ns per element (a native async generator takes 83), five
  `map`s from 1,170 to 237, and `flatMap` from 1,067 to 265.
