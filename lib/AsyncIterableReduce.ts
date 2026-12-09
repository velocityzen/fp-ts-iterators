/**
 * @since 1.0.0
 */
import * as O from "fp-ts/lib/Option";
import * as T from "fp-ts/lib/Task";
import * as internal from "./internalReduce";

/**
 * @category sequencing
 * @since 1.0.0
 */
export function getAsyncIteratorNextTask<A>(
  iterable: AsyncIterable<A>,
): T.Task<O.Option<A>> {
  return internal.getAsyncIteratorNextTask(iterable);
}

/**
 * generic async iterable reducer.
 *
 * - limit: how many values pull in parallel. A positive integer; anything else
 *   (0, negative, fractional, NaN or Infinity) throws a RangeError.
 * - until: predicate if the function should keep pulling values from the iterator
 * - b: reducer accumulator initial value. Every run starts from this same value,
 *   so `f` must not mutate it.
 * - f: reducer function.
 *
 * @category sequencing
 * @since 1.0.0
 */
export function reduceUntilWithIndexLimited<A, B>(
  limit: number,
  until: (a: A) => boolean,
  b: B,
  f: (i: number, b: B, a: A) => B,
): (iterable: AsyncIterable<A>) => T.Task<B> {
  return internal.reduceUntilWithIndexLimitedLazy(limit, until, () => b, f);
}
