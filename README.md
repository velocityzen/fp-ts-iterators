# AsyncIterable and Iterable with fp-ts

[![NPM Version](https://img.shields.io/npm/v/fp-ts-iterators.svg?style=flat-square)](https://www.npmjs.com/package/fp-ts-iterators)
[![NPM Downloads](https://img.shields.io/npm/dt/fp-ts-iterators.svg?style=flat-square)](https://www.npmjs.com/package/fp-ts-iterators)

## Installation

To install the stable version:

```
npm install fp-ts fp-ts-iterators
```

`fp-ts` is a peer dependency. Make sure to always have a single version of `fp-ts` installed in your project. Multiple versions are known to cause `tsc` to hang during compilation. You can check the versions currently installed using `npm ls fp-ts` (make sure there's a single version and all the others are marked as `deduped`).

Import the whole library, or one module at a time (ESM or CommonJS):

```ts
import { AsyncIterable as AI } from "fp-ts-iterators";
import * as AIE from "fp-ts-iterators/AsyncIterableEither";
```

# How the iterables behave

`AsyncIterable` values in this library are **pulled, not iterated**. Every
`[Symbol.asyncIterator]()` call on one of them yields one element, taken from a
cursor the iterable shares between calls. That is what lets the `*Par` and
`*Limited` folds, and `flatMap`, pull several elements at once:

```ts
import { pipe } from "fp-ts/function";
import { AsyncIterable as AI } from "fp-ts-iterators";

const pages = pipe(
  AI.fromIterable(urls),
  AI.flatMapTask((url) => () => fetch(url).then((res) => res.text())),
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

- **Parallel folds keep the source order only when asked.** By default
  `toArrayPar(n)` and the other `*Par` folds take values as their pulls
  finish, the cheapest way. With `toArrayPar(n, { keepOrder: true })` the
  result is the same as `toArraySeq()` for a source read directly or through
  one-to-one combinators such as `map` and `flatMapTask`, and the
  `AsyncIterableEither` and `AsyncIterableOption` versions stop at the first
  `Left` or `None` in that order. `foldMapPar(M, n, { keepOrder: true })`
  combines in that order too, so it matches `foldMapSeq` for any monoid.
  `flatMap` takes the same option, `flatMap(f, { keepOrder: true })`, to hand
  its values out in source order under parallel pulls. `filter` and
  `flatMapIterable` can hand out elements in a different order.
- **Errors** from a source reject the fold with "This should never have
  happened", the original error as its `cause`. Wrap a source that can fail
  with `AsyncIterableEither.tryCatch` or `AsyncIterableOption.tryCatch` to get
  them as values.

# Documentation

**Disclaimer**. Teaching functional programming is out of scope of this project, so the documentation assumes you already know what FP is.

- [API reference](https://velocityzen.github.io/fp-ts-iterators/), generated
  from the source with `npm run docs` by
  [fp-ts-docs](https://github.com/velocityzen/fp-ts-docs)
- [fp-ts docs](https://gcanti.github.io/fp-ts)
- [ecosystem](https://gcanti.github.io/fp-ts/ecosystem/)

# License

The MIT License (MIT)
