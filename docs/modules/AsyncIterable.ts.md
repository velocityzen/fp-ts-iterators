---
title: AsyncIterable.ts
nav_order: 2
parent: Modules
---

## AsyncIterable overview

The AsyncIterable module provides tools for working with AsyncIterable<T> type in a functional way.

In functional jargon, this module provides a monadic interface over AsyncIterable<T>.

Added in v1.0.0

---

<h2 class="text-delta">Table of contents</h2>

- [apply](#apply)
  - [ap](#ap)
  - [apFirst](#apfirst)
  - [apSecond](#apsecond)
  - [apTask](#aptask)
- [combinators](#combinators)
  - [tap](#tap)
  - [tapIO](#tapio)
  - [tapTask](#taptask)
- [constructors](#constructors)
  - [makeBy](#makeby)
  - [makeByTask](#makebytask)
  - [makeByTaskWithIndex](#makebytaskwithindex)
  - [makeByWithIndex](#makebywithindex)
  - [of](#of)
  - [unfold](#unfold)
  - [unfoldTask](#unfoldtask)
- [conversions](#conversions)
  - [fromAsyncGenerator](#fromasyncgenerator)
  - [fromAsyncIterable](#fromasynciterable)
  - [fromIO](#fromio)
  - [fromIterable](#fromiterable)
  - [fromLazyArg](#fromlazyarg)
  - [fromTask](#fromtask)
  - [toAsyncGenerator](#toasyncgenerator)
- [do notation](#do-notation)
  - [Do](#do)
  - [apS](#aps)
  - [bind](#bind)
  - [bindTo](#bindto)
  - [let](#let)
- [filtering](#filtering)
  - [PredicateTask (interface)](#predicatetask-interface)
  - [PredicateTaskWithIndex (interface)](#predicatetaskwithindex-interface)
  - [compact](#compact)
  - [filter](#filter)
  - [filterMap](#filtermap)
  - [filterMapTask](#filtermaptask)
  - [filterMapTaskWithIndex](#filtermaptaskwithindex)
  - [filterMapWithIndex](#filtermapwithindex)
  - [filterTask](#filtertask)
  - [filterTaskWithIndex](#filtertaskwithindex)
  - [filterWithIndex](#filterwithindex)
  - [lefts](#lefts)
  - [rights](#rights)
  - [uniq](#uniq)
  - [uniqBy](#uniqby)
- [folding](#folding)
  - [foldMapPar](#foldmappar)
  - [foldMapSeq](#foldmapseq)
  - [foldMapWithIndexPar](#foldmapwithindexpar)
  - [toArrayPar](#toarraypar)
  - [toArraySeq](#toarrayseq)
  - [toIterablePar](#toiterablepar)
  - [toIterableSeq](#toiterableseq)
  - [~~toArrayLimited~~](#toarraylimited)
  - [~~toIterableLimited~~](#toiterablelimited)
- [instances](#instances)
  - [Applicative](#applicative)
  - [Apply](#apply)
  - [Chain](#chain)
  - [FromIO](#fromio)
  - [FromTask](#fromtask)
  - [Functor](#functor)
  - [FunctorWithIndex](#functorwithindex)
  - [Monad](#monad)
  - [MonadIO](#monadio)
  - [Pointed](#pointed)
  - [Unfoldable](#unfoldable)
- [mapping](#mapping)
  - [as](#as)
  - [asUnit](#asunit)
  - [flap](#flap)
  - [map](#map)
  - [mapWithIndex](#mapwithindex)
  - [transform](#transform)
  - [transformTask](#transformtask)
- [model](#model)
  - [OrderOptions (interface)](#orderoptions-interface)
- [sequencing](#sequencing)
  - [flatMap](#flatmap)
  - [flatMapIterable](#flatmapiterable)
  - [flatMapTask](#flatmaptask)
  - [flatMapTaskWithIndex](#flatmaptaskwithindex)
  - [flatten](#flatten)
  - [flattenIterable](#flatteniterable)
- [type lambdas](#type-lambdas)
  - [URI](#uri)
  - [URI (type alias)](#uri-type-alias)

---

# apply

## ap

Applies every function to every value, functions first, like `Array.ap`:
the same as `flatMap((f) => map(f)(fa))`. `fa` is read to the end once,
when the first function arrives, because every function needs all of its
values. Nothing is read from `fa` when there are no functions.

**Signature**

```ts
export declare const ap: <A>(fa: AsyncIterable<A>) => <B>(fab: AsyncIterable<(a: A) => B>) => AsyncIterable<B>
```

Added in v1.0.0

## apFirst

**Signature**

```ts
export declare const apFirst: <B>(second: AsyncIterable<B>) => <A>(first: AsyncIterable<A>) => AsyncIterable<A>
```

Added in v1.0.0

## apSecond

**Signature**

```ts
export declare const apSecond: <B>(second: AsyncIterable<B>) => <A>(first: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## apTask

Like `ap`, for functions that return a `Task`.

**Signature**

```ts
export declare const apTask: <A>(
  fa: AsyncIterable<A>
) => <B>(fab: AsyncIterable<(a: A) => T.Task<B>>) => AsyncIterable<B>
```

Added in v1.0.0

# combinators

## tap

Composes computations in sequence, using the return value of one computation to determine the next computation and
keeping only the result of the first.

**Signature**

```ts
export declare const tap: {
  <A, _>(self: AsyncIterable<A>, f: (a: A) => AsyncIterable<_>): AsyncIterable<A>
  <A, _>(f: (a: A) => AsyncIterable<_>): (self: AsyncIterable<A>) => AsyncIterable<A>
}
```

Added in v1.0.0

## tapIO

**Signature**

```ts
export declare const tapIO: {
  <A, _>(f: (a: A) => IO<_>): (self: AsyncIterable<A>) => AsyncIterable<A>
  <A, _>(self: AsyncIterable<A>, f: (a: A) => IO<_>): AsyncIterable<A>
}
```

Added in v1.0.0

## tapTask

**Signature**

```ts
export declare const tapTask: {
  <A, _>(f: (a: A) => T.Task<_>): (self: AsyncIterable<A>) => AsyncIterable<A>
  <A, _>(self: AsyncIterable<A>, f: (a: A) => T.Task<_>): AsyncIterable<A>
}
```

Added in v1.0.0

# constructors

## makeBy

**Signature**

```ts
export declare const makeBy: <A>(f: () => O.Option<A>) => AsyncIterable<A>
```

Added in v1.0.0

## makeByTask

**Signature**

```ts
export declare const makeByTask: <A>(f: () => T.Task<O.Option<A>>) => AsyncIterable<A>
```

Added in v1.0.0

## makeByTaskWithIndex

Return a `AsyncIterable` with elements initialized with `f(i)`.

Iterable stops when f return O.none

**Signature**

```ts
export declare const makeByTaskWithIndex: <A>(f: (i: number) => T.Task<O.Option<A>>) => AsyncIterable<A>
```

Added in v1.0.0

## makeByWithIndex

Return a `AsyncIterable` with elements initialized with `f(i)`.

Iterable stops when f return O.none

**Signature**

```ts
export declare const makeByWithIndex: <A>(f: (i: number) => O.Option<A>) => AsyncIterable<A>
```

Added in v1.0.0

## of

Every consumer built from it (a combinator or a fold) gets its own copy,
so one such source can start any number of pipelines.

**Signature**

```ts
export declare const of: <A>(a: A) => AsyncIterable<A>
```

Added in v1.0.0

## unfold

**Signature**

```ts
export declare const unfold: <A, B>(b: B, f: (b: B) => O.Option<readonly [A, B]>) => AsyncIterable<A>
```

Added in v1.0.0

## unfoldTask

Builds an `AsyncIterable` by running `f` on a seed until it returns `None`.
Steps run one at a time, in pull order, even when pulls start in parallel,
and the unfold ends after a step rejects.

**Signature**

```ts
export declare const unfoldTask: <A, B>(b: B, f: (b: B) => T.Task<O.Option<readonly [A, B]>>) => AsyncIterable<A>
```

Added in v1.0.0

# conversions

## fromAsyncGenerator

Converts an async generator function into an iterable this library can
pull. Every consumer built from it (a combinator or a fold) calls `fa` once
and reads that generator to the end, as `fromAsyncIterable` does.

**Signature**

```ts
export declare function fromAsyncGenerator<A>(fa: LazyArg<AsyncGenerator<A>>): AsyncIterable<A>
```

Added in v1.0.0

## fromAsyncIterable

Converts a standard async iterable, such as an async generator, a Node
stream or another library's iterable, into one this library can pull.

The library's own iterables yield one element per `[Symbol.asyncIterator]()`
call, so they can be pulled in parallel. A standard one is read through a
single iterator instead: its `next()` calls are queued, and it is never
closed with `return()`, so stopping early leaves it open. The result can be
pulled in parallel and is single-use, like the source.

Use it for every async iterable that comes from outside the library.

**Signature**

```ts
export declare function fromAsyncIterable<A>(fa: AsyncIterable<A>): AsyncIterable<A>
```

Added in v0.7.0

## fromIO

**Signature**

```ts
export declare const fromIO: <A>(fa: IO<A>) => AsyncIterable<A>
```

Added in v1.0.0

## fromIterable

Every consumer built from it (a combinator or a fold) gets its own copy,
so one such source can start any number of pipelines.

**Signature**

```ts
export declare const fromIterable: <A>(fa: Iterable<A>) => AsyncIterable<A>
```

Added in v1.0.0

## fromLazyArg

Every consumer built from it (a combinator or a fold) gets its own copy,
so one such source can start any number of pipelines.

**Signature**

```ts
export declare const fromLazyArg: <A>(fa: LazyArg<A>) => AsyncIterable<A>
```

Added in v1.0.0

## fromTask

Every consumer built from it (a combinator or a fold) gets its own copy,
so one such source can start any number of pipelines.

**Signature**

```ts
export declare const fromTask: <A>(fa: T.Task<A>) => AsyncIterable<A>
```

Added in v1.0.0

## toAsyncGenerator

Converts an iterable of this library into a standard async generator, for
`for await` and other code outside the library. It pulls one element at a
time, in order, and finishes when the source ends.

**Signature**

```ts
export async function* toAsyncGenerator<A>(fa: AsyncIterable<A>): AsyncGenerator<A>
```

Added in v0.7.0

# do notation

## Do

Every consumer built from it (a combinator or a fold) gets its own copy,
so one such source can start any number of pipelines.

**Signature**

```ts
export declare const Do: AsyncIterable<object>
```

Added in v1.0.0

## apS

**Signature**

```ts
export declare const apS: <N, A, B>(
  name: Exclude<N, keyof A>,
  fb: AsyncIterable<B>
) => (fa: AsyncIterable<A>) => AsyncIterable<{ readonly [K in N | keyof A]: K extends keyof A ? A[K] : B }>
```

Added in v1.0.0

## bind

**Signature**

```ts
export declare const bind: <N, A, B>(
  name: Exclude<N, keyof A>,
  f: (a: A) => AsyncIterable<B>
) => (ma: AsyncIterable<A>) => AsyncIterable<{ readonly [K in N | keyof A]: K extends keyof A ? A[K] : B }>
```

Added in v1.0.0

## bindTo

**Signature**

```ts
export declare const bindTo: <N>(name: N) => <A>(fa: AsyncIterable<A>) => AsyncIterable<{ readonly [K in N]: A }>
```

Added in v1.0.0

## let

**Signature**

```ts
export declare const let: <N, A, B>(
  name: Exclude<N, keyof A>,
  f: (a: A) => B
) => (fa: AsyncIterable<A>) => AsyncIterable<{ readonly [K in N | keyof A]: K extends keyof A ? A[K] : B }>
```

Added in v1.0.0

# filtering

## PredicateTask (interface)

**Signature**

```ts
export interface PredicateTask<A> {
  (a: A): T.Task<boolean>
}
```

Added in v1.0.0

## PredicateTaskWithIndex (interface)

**Signature**

```ts
export interface PredicateTaskWithIndex<I, A> {
  (i: I, a: A): T.Task<boolean>
}
```

Added in v1.0.0

## compact

Compacts an AsyncIterable of `Option`s discarding the `None` values and
keeping the `Some` values. It returns a new array containing the values of
the `Some` options.

**Signature**

```ts
export declare const compact: <A>(fa: AsyncIterable<O.Option<A>>) => AsyncIterable<A>
```

Added in v1.0.0

## filter

**Signature**

```ts
export declare const filter: {
  <A, B extends A>(refinement: Refinement<A, B>): (fa: AsyncIterable<A>) => AsyncIterable<B>
  <A>(predicate: Predicate<A>): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>
  <A>(predicate: Predicate<A>): (fa: AsyncIterable<A>) => AsyncIterable<A>
}
```

Added in v1.0.0

## filterMap

**Signature**

```ts
export declare const filterMap: <A, B>(f: (a: A) => O.Option<B>) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## filterMapTask

**Signature**

```ts
export declare const filterMapTask: <A, B>(
  f: (a: A) => T.Task<O.Option<B>>
) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## filterMapTaskWithIndex

**Signature**

```ts
export declare const filterMapTaskWithIndex: <A, B>(
  f: (i: number, a: A) => T.Task<O.Option<B>>
) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## filterMapWithIndex

**Signature**

```ts
export declare const filterMapWithIndex: <A, B>(
  f: (i: number, a: A) => O.Option<B>
) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## filterTask

**Signature**

```ts
export declare const filterTask: {
  <A>(predicate: PredicateTask<A>): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>
  <A>(predicate: PredicateTask<A>): (fa: AsyncIterable<A>) => AsyncIterable<A>
}
```

Added in v1.0.0

## filterTaskWithIndex

**Signature**

```ts
export declare const filterTaskWithIndex: {
  <A>(predicateWithIndex: PredicateTaskWithIndex<number, A>): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>
  <A>(predicateWithIndex: PredicateTaskWithIndex<number, A>): (fa: AsyncIterable<A>) => AsyncIterable<A>
}
```

Added in v1.0.0

## filterWithIndex

Same as [`filter`](#filter), but passing also the index to the iterating function.

**Signature**

```ts
export declare const filterWithIndex: {
  <A, B extends A>(refinementWithIndex: RefinementWithIndex<number, A, B>): (fa: AsyncIterable<A>) => AsyncIterable<B>
  <A>(predicateWithIndex: PredicateWithIndex<number, A>): <B extends A>(fb: AsyncIterable<B>) => AsyncIterable<B>
  <A>(predicateWithIndex: PredicateWithIndex<number, A>): (fa: AsyncIterable<A>) => AsyncIterable<A>
}
```

Added in v1.0.0

## lefts

**Signature**

```ts
export declare const lefts: <E, A>(fa: AsyncIterable<Either<E, A>>) => AsyncIterable<E>
```

Added in v1.0.0

## rights

**Signature**

```ts
export declare const rights: <E, A>(fa: AsyncIterable<Either<E, A>>) => AsyncIterable<A>
```

Added in v1.0.0

## uniq

Creates a new `AsyncIterable` removing duplicate elements, keeping the first occurrence of an element, based on a `Eq<A>`.

Each element is compared with every unique one kept so far, so this is
quadratic. When the elements have a key a `Set` can compare, `uniqBy` is
linear.

**Signature**

```ts
export declare const uniq: <A>(E: Eq<A>) => (fa: AsyncIterable<A>) => AsyncIterable<A>
```

Added in v1.0.0

## uniqBy

Creates a new `AsyncIterable` removing duplicate elements, keeping the first
occurrence, where two elements are duplicates when `key` gives them the
same key. Keys are compared as a `Set` compares them (SameValueZero: by
value for primitives, by reference for objects), so this is linear.

Under parallel pulls, "first" is the first to arrive.

**Signature**

```ts
export declare const uniqBy: <A>(key: (a: A) => unknown) => (fa: AsyncIterable<A>) => AsyncIterable<A>
```

Added in v0.7.0

# folding

## foldMapPar

Pulls up to `limit` elements at a time and combines them.

By default they combine as their pulls finish, which with a limit above 1
need not be source order, so the result is [`foldMapSeq`](#foldmapseq)'s
only when `M.concat` is commutative. Number addition is not quite: past
`Number.MAX_SAFE_INTEGER` it rounds, and the order can show in the sum.

With `{ keepOrder: true }` they combine in the order their pulls started,
which is the source order for a source read directly or through one-to-one
combinators, so the result is `foldMapSeq`'s for any monoid. A value that
finishes ahead of an earlier one waits for it.

**Signature**

```ts
export declare const foldMapPar: <M>(
  M: Monoid<M>,
  limit: number,
  options?: OrderOptions | undefined
) => <A>(f: (a: A) => M) => (fa: AsyncIterable<A>) => T.Task<M>
```

Added in v1.0.0

## foldMapSeq

**Signature**

```ts
export declare const foldMapSeq: <M>(M: Monoid<M>) => <A>(f: (a: A) => M) => (fa: AsyncIterable<A>) => T.Task<M>
```

Added in v1.0.0

## foldMapWithIndexPar

Pulls up to `limit` elements at a time and combines them, as
[`foldMapPar`](#foldmappar) does, in the order their pulls finish unless
`{ keepOrder: true }` is given. The index is the order the element's pull
started in, its position in the source for a source read directly.

**Signature**

```ts
export declare const foldMapWithIndexPar: <M>(
  M: Monoid<M>,
  limit: number,
  options?: OrderOptions | undefined
) => <A>(f: (i: number, a: A) => M) => (fa: AsyncIterable<A>) => T.Task<M>
```

Added in v1.0.0

## toArrayPar

Collects the values into an Array, pulling up to `limit` at a time.

By default the values come as their pulls finish. With
`{ keepOrder: true }` they come in the order their pulls started, whatever
order the pulls finish in, which costs a little. For a source read
directly, through one-to-one combinators such as `map` and `flatMapTask`,
or through `flatMap` with `keepOrder`, that is the source order, the same
as `toArraySeq`. Combinators that skip or expand elements as their reads
finish (`filter`, `flatMapIterable`, `flatMap` without `keepOrder`) can
hand out elements in a different order under parallel pulls.

**Signature**

```ts
export declare function toArrayPar<A>(limit: number, options?: OrderOptions)
```

Added in v1.0.0

## toArraySeq

**Signature**

```ts
export declare function toArraySeq<A>()
```

Added in v1.0.0

## toIterablePar

Collects the values into an Iterable, pulling up to `limit` at a time. See
[`toArrayPar`](#toarraypar) for the order, and `keepOrder`.

**Signature**

```ts
export declare function toIterablePar<A>(limit: number, options?: OrderOptions)
```

Added in v1.0.0

## toIterableSeq

**Signature**

```ts
export declare function toIterableSeq<A>()
```

Added in v1.0.0

## ~~toArrayLimited~~

Same as [`toArrayPar`](#toarraypar).

**Signature**

```ts
export declare function toArrayLimited<A>(limit: number, options?: OrderOptions)
```

Added in v1.0.0

## ~~toIterableLimited~~

Same as [`toIterablePar`](#toiterablepar).

**Signature**

```ts
export declare function toIterableLimited<A>(limit: number, options?: OrderOptions)
```

Added in v1.0.0

# instances

## Applicative

**Signature**

```ts
export declare const Applicative: Applicative1<'AsyncIterable'>
```

Added in v1.0.0

## Apply

**Signature**

```ts
export declare const Apply: Apply1<'AsyncIterable'>
```

Added in v1.0.0

## Chain

**Signature**

```ts
export declare const Chain: chainable.Chain1<'AsyncIterable'>
```

Added in v1.0.0

## FromIO

**Signature**

```ts
export declare const FromIO: FromIO1<'AsyncIterable'>
```

Added in v1.0.0

## FromTask

**Signature**

```ts
export declare const FromTask: FromTask1<'AsyncIterable'>
```

Added in v1.0.0

## Functor

**Signature**

```ts
export declare const Functor: Functor1<'AsyncIterable'>
```

Added in v1.0.0

## FunctorWithIndex

**Signature**

```ts
export declare const FunctorWithIndex: FunctorWithIndex1<'AsyncIterable', number>
```

Added in v1.0.0

## Monad

**Signature**

```ts
export declare const Monad: Monad1<'AsyncIterable'>
```

Added in v1.0.0

## MonadIO

**Signature**

```ts
export declare const MonadIO: MonadIO1<'AsyncIterable'>
```

Added in v1.0.0

## Pointed

**Signature**

```ts
export declare const Pointed: Pointed1<'AsyncIterable'>
```

Added in v1.0.0

## Unfoldable

**Signature**

```ts
export declare const Unfoldable: Unfoldable1<'AsyncIterable'>
```

Added in v1.0.0

# mapping

## as

Maps every value to the specified constant value.

**Signature**

```ts
export declare const as: {
  <A>(a: A): <_>(self: AsyncIterable<_>) => AsyncIterable<A>
  <_, A>(self: AsyncIterable<_>, a: A): AsyncIterable<A>
}
```

Added in v1.0.0

## asUnit

Maps every value to the void constant value.

**Signature**

```ts
export declare const asUnit: <_>(self: AsyncIterable<_>) => AsyncIterable<void>
```

Added in v1.0.0

## flap

**Signature**

```ts
export declare const flap: <A>(a: A) => <B>(fab: AsyncIterable<(a: A) => B>) => AsyncIterable<B>
```

Added in v1.0.0

## map

**Signature**

```ts
export declare const map: <A, B>(f: (a: A) => B) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## mapWithIndex

**Signature**

```ts
export declare const mapWithIndex: <A, B>(f: (index: number, a: A) => B) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## transform

**Signature**

```ts
export declare function transform<A, B>(transform: (a: A) => O.Option<B>, flush?: () => B)
```

Added in v1.0.0

## transformTask

**Signature**

```ts
export declare function transformTask<A, B>(transform: (a: A) => T.Task<O.Option<B>>, flush?: () => T.Task<B>)
```

Added in v1.0.0

# model

## OrderOptions (interface)

Options for combinators and folds that can keep source order under
parallel pulls, at some cost.

- keepOrder: hand out values in source order. Off by default: values come
  as their reads finish.

**Signature**

```ts
export interface OrderOptions {
  readonly keepOrder?: boolean
}
```

Added in v0.7.0

# sequencing

## flatMap

Reads the inner iterable `f` returns for each element.

With one pull at a time the values come in source order: each inner
iterable's values in order, then the next one's. Under parallel pulls they
come as their reads finish, so values from neighbouring inner iterables can
come interleaved. With `{ keepOrder: true }` they come in source order
whatever the parallel limit: later inner iterables are read ahead and their
values held until they are due, at most one for every waiting pull. That
costs little with a few parallel pulls and up to about half again with
dozens.

An inner iterable gets one read at a time at first and one more for every
value it brings, so whatever the limit it is read at most about twice its
length times. An error from the source, from `f` or from an inner iterable
rejects one pull, and the stream goes on.

**Signature**

```ts
export declare const flatMap: <A, B>(
  f: (a: A) => AsyncIterable<B>,
  options?: OrderOptions | undefined
) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## flatMapIterable

Like `flatMap` for a function that returns a sync `Iterable`, without
turning each one into an `AsyncIterable`. Inner iterables are read lazily,
one element per pull, so they can be large or infinite. An error from the
source, from `f` or from an inner iterable rejects one pull, and the
stream goes on with the next element.

**Signature**

```ts
export declare const flatMapIterable: <A, B>(f: (a: A) => Iterable<B>) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## flatMapTask

**Signature**

```ts
export declare const flatMapTask: <A, B>(f: (a: A) => T.Task<B>) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## flatMapTaskWithIndex

**Signature**

```ts
export declare const flatMapTaskWithIndex: <A, B>(
  f: (index: number, a: A) => T.Task<B>
) => (fa: AsyncIterable<A>) => AsyncIterable<B>
```

Added in v1.0.0

## flatten

**Signature**

```ts
export declare const flatten: <A>(mma: AsyncIterable<AsyncIterable<A>>) => AsyncIterable<A>
```

Added in v1.0.0

## flattenIterable

**Signature**

```ts
export declare const flattenIterable: <A>(mma: AsyncIterable<Iterable<A>>) => AsyncIterable<A>
```

Added in v1.0.0

# type lambdas

## URI

**Signature**

```ts
export declare const URI: 'AsyncIterable'
```

Added in v1.0.0

## URI (type alias)

**Signature**

```ts
export type URI = typeof URI
```

Added in v1.0.0
