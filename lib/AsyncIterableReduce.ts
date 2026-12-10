/**
 * Building blocks for async folds: a task that pulls one element at a time,
 * and a general reducer that pulls up to `limit` elements at once. Reach for
 * them when none of the folds in `AsyncIterable`, `AsyncIterableEither` or
 * `AsyncIterableOption` fits.
 *
 * @since 1.0.0
 */
import * as O from "fp-ts/lib/Option.js";
import * as T from "fp-ts/lib/Task.js";
import * as internal from "./internalReduce.js";

/**
 * A task that pulls the next element of `iterable` each time it runs: `Some`
 * with the value, or `None` once the source has ended. A value source, such as
 * `fromIterable`, is restarted when the task is made, so every task reads its
 * own copy. Runs may overlap: each takes one element.
 *
 * @category sequencing
 * @since 1.0.0
 */
export function getAsyncIteratorNextTask<A>(
  iterable: AsyncIterable<A>,
): T.Task<O.Option<A>> {
  return internal.getAsyncIteratorNextTask(iterable);
}

/**
 * Folds `iterable` into one value, pulling up to `limit` elements at a time.
 *
 * - limit: how many values pull in parallel. A positive integer; anything else
 *   (0, negative, fractional, NaN or Infinity) throws a RangeError. Up to 256
 *   pulls start at once; above that, each pull that brings a value starts up
 *   to two more, so the pulls in flight double each round until they reach
 *   the limit. A short source is never pulled more than about 256 plus twice
 *   its length times, whatever the limit. Above a limit of 1, once 16,384
 *   pulls have finished without the event loop getting a turn, no new pull
 *   starts until it has had one, so a pull waiting on a timer or I/O finishes
 *   even while the others answer at once.
 * - until: predicate if the function should keep pulling values from the iterator
 * - b: reducer accumulator initial value. Every run starts from this same value,
 *   so `f` must not mutate it.
 * - f: reducer function. Its index is the order the value's pull started in,
 *   which is the source position for a source read directly. With `limit > 1`
 *   values can arrive out of that order, and a pull that found the end can
 *   leave a gap in it.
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
