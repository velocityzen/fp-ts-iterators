---
title: AsyncIterableReduce.ts
nav_order: 5
parent: Modules
---

## AsyncIterableReduce overview

Added in v1.0.0

---

<h2 class="text-delta">Table of contents</h2>

- [sequencing](#sequencing)
  - [getAsyncIteratorNextTask](#getasynciteratornexttask)
  - [reduceUntilWithIndexLimited](#reduceuntilwithindexlimited)

---

# sequencing

## getAsyncIteratorNextTask

**Signature**

```ts
export declare function getAsyncIteratorNextTask<A>(iterable: AsyncIterable<A>): T.Task<O.Option<A>>
```

Added in v1.0.0

## reduceUntilWithIndexLimited

generic async iterable reducer.

- limit: how many values pull in parallel. A positive integer; anything else
  (0, negative, fractional, NaN or Infinity) throws a RangeError. Up to 256
  pulls start at once; above that, each pull that brings a value starts up
  to two more, so the pulls in flight double each round until they reach
  the limit. A short source is never pulled more than about 256 plus twice
  its length times, whatever the limit.
- until: predicate if the function should keep pulling values from the iterator
- b: reducer accumulator initial value. Every run starts from this same value,
  so `f` must not mutate it.
- f: reducer function. Its index is the order the value's pull started in,
  which is the source position for a source read directly. With `limit > 1`
  values can arrive out of that order, and a pull that found the end can
  leave a gap in it.

**Signature**

```ts
export declare function reduceUntilWithIndexLimited<A, B>(
  limit: number,
  until: (a: A) => boolean,
  b: B,
  f: (i: number, b: B, a: A) => B
): (iterable: AsyncIterable<A>) => T.Task<B>
```

Added in v1.0.0
