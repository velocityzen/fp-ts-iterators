import { LazyArg } from "fp-ts/lib/function.js";
import * as O from "fp-ts/lib/Option.js";
import * as T from "fp-ts/lib/Task.js";
import { consume } from "./internalProtocol.js";

export function getAsyncIteratorNextTask<A>(
  iterable: AsyncIterable<A>,
): T.Task<O.Option<A>> {
  // a new consumer: restart the source once, then share it between pulls
  return consume(iterable);
}

/**
 * Up to this many pulls start at once. Above it, every pull that brings a
 * value starts up to two more, so the pulls in flight double each round until
 * they reach the limit, and a short source is not pulled `limit` times before
 * its end shows (MM-1170).
 */
export const RAMP_START = 256;

/**
 * Throws a `RangeError` unless `limit` is a positive integer.
 * `Infinity` is rejected too: the end of a pulled source is only known
 * once a pull returns, so an unbounded limit would keep starting pulls.
 */
export function assertLimit(limit: number): void {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError(
      `limit must be a positive integer, got ${String(limit)}`,
    );
  }
}

/**
 * The error a fold rejects with when a read fails, the failure as its cause.
 *
 * @internal
 */
export function foldError(cause: unknown): Error {
  return Error(
    "This should never have happened. Use AsyncIterableEither or AsyncIterableOption tryCatch function to handle errors",
    { cause },
  );
}

/**
 * Same as `reduceUntilWithIndexLimited`, but `b` is called once per run,
 * so a reducer that mutates its accumulator never sees a previous run's result.
 */
export function reduceUntilWithIndexLimitedLazy<A, B>(
  limit: number,
  until: (a: A) => boolean,
  b: LazyArg<B>,
  f: (i: number, b: B, a: A) => B,
): (iterable: AsyncIterable<A>) => T.Task<B> {
  assertLimit(limit);

  return (iterable) => () =>
    new Promise((resolve, reject) => {
      let running = 0;
      let out = b();
      let index = 0;
      let isDone = false;

      const next = getAsyncIteratorNextTask(iterable);

      function run() {
        if (
          isDone || // we done
          running >= limit // the tasks queue is saturated
        ) {
          return;
        }

        running++;
        // numbered when the pull starts, so `f` sees the order pulls began in
        const i = index++;
        next()
          .then((value) => {
            didRun(i, value);
          })
          .catch((cause: unknown) => {
            isDone = true;

            reject(foldError(cause));
          });
      }

      function didRun(i: number, value: O.Option<A>) {
        if (O.isNone(value)) {
          isDone = true;
        } else {
          out = f(i, out, value.value);

          if (!until(value.value)) {
            isDone = true;
          }
        }

        running--;

        // Start the next pulls in a later job, not inside this pull's
        // settlement, so an iterator that answers immediately can't make the
        // pulls recurse. A promise job works in every runtime; this used to be
        // Node's process.nextTick (MM-1104).
        void Promise.resolve().then(() => {
          // one to replace this pull, and one more while below the limit
          run();
          run();
          if (running === 0) {
            resolve(out);
          }
        });
      }

      const start = Math.min(limit, RAMP_START);
      while (running < start) {
        run();
      }
    });
}

/** @internal */
export interface Collected<A> {
  /** the values before `stop`, in the order their pulls started */
  values: Array<A>;
  /** the first value, in that order, that failed `until` */
  stop: O.Option<A>;
}

/**
 * Collects values in the order their pulls started, which is the source
 * order for a source read directly or through one-to-one combinators, and
 * stops at the first value in that order that fails `until`.
 *
 * Pulls start in index order, so by the time every pull has settled, every
 * value before the stopping one has arrived: with any `limit` the result is
 * the same as with `limit = 1`.
 *
 * @internal
 */
export function collectLimited<A>(
  limit: number,
  until: (a: A) => boolean,
): (iterable: AsyncIterable<A>) => T.Task<Collected<A>> {
  interface Slots {
    values: Array<A>;
    stopAt: number;
    stop: O.Option<A>;
  }

  const reduce = reduceUntilWithIndexLimitedLazy<A, Slots>(
    limit,
    until,
    () => ({ values: [], stopAt: Infinity, stop: O.none }),
    (i, slots, a) => {
      if (!until(a)) {
        if (i < slots.stopAt) {
          slots.stopAt = i;
          slots.stop = O.some(a);
        }
      } else {
        slots.values[i] = a;
      }
      return slots;
    },
  );

  return (iterable) => {
    const run = reduce(iterable);

    return async () => {
      const { values, stopAt, stop } = await run();
      return {
        // a pull that found the end can leave a gap before a later value;
        // filter skips gaps and keeps every value, `undefined` included
        values: values.filter((_, i) => i < stopAt),
        stop,
      };
    };
  };
}

/**
 * Collects values as their pulls finish, and stops at the first value to
 * arrive that fails `until`; values from pulls still in flight then are
 * dropped. The cheap counterpart of `collectLimited`.
 *
 * @internal
 */
export function collectAsRead<A>(
  limit: number,
  until: (a: A) => boolean,
): (iterable: AsyncIterable<A>) => T.Task<Collected<A>> {
  return reduceUntilWithIndexLimitedLazy<A, Collected<A>>(
    limit,
    until,
    () => ({ values: [], stop: O.none }),
    (_, collected, a) => {
      if (O.isNone(collected.stop)) {
        if (until(a)) {
          collected.values.push(a);
        } else {
          collected.stop = O.some(a);
        }
      }
      return collected;
    },
  );
}

/**
 * `collectLimited` when `keepOrder`, otherwise `collectAsRead`. At a limit of
 * 1 both give the same result, so callers pass `keepOrder` only for parallel
 * folds.
 *
 * @internal
 */
export function collect<A>(
  limit: number,
  until: (a: A) => boolean,
  keepOrder = false,
): (iterable: AsyncIterable<A>) => T.Task<Collected<A>> {
  return keepOrder ? collectLimited(limit, until) : collectAsRead(limit, until);
}

/** @internal */
export interface Reduced<A, B> {
  /** the values before `stop`, reduced */
  b: B;
  /** the first value, in the order they were reduced, that failed `until` */
  stop: O.Option<A>;
}

/**
 * Reduces values as their pulls finish, and stops at the first value to
 * arrive that fails `until`; values from pulls still in flight then are
 * dropped. The index `f` gets is the order the value's pull started in.
 *
 * @internal
 */
export function reduceUntilAsRead<A, B>(
  limit: number,
  until: (a: A) => boolean,
  b: LazyArg<B>,
  f: (i: number, b: B, a: A) => B,
): (iterable: AsyncIterable<A>) => T.Task<Reduced<A, B>> {
  return reduceUntilWithIndexLimitedLazy<A, Reduced<A, B>>(
    limit,
    until,
    () => ({ b: b(), stop: O.none }),
    (i, reduced, a) => {
      if (O.isNone(reduced.stop)) {
        if (until(a)) {
          reduced.b = f(i, reduced.b, a);
        } else {
          reduced.stop = O.some(a);
        }
      }
      return reduced;
    },
  );
}

/**
 * Reduces values, pulling up to `limit` at a time, with `f` seeing them in
 * the order their pulls started: a value that finishes ahead of an earlier
 * one waits for it. Stops at the first value in that order that fails
 * `until`.
 *
 * Pulls start in index order, so by the time every pull has settled, every
 * value before the stopping one has arrived: with any `limit` the result is
 * the same as with `limit = 1`.
 *
 * @internal
 */
export function reduceUntilInOrder<A, B>(
  limit: number,
  until: (a: A) => boolean,
  b: LazyArg<B>,
  f: (i: number, b: B, a: A) => B,
): (iterable: AsyncIterable<A>) => T.Task<Reduced<A, B>> {
  interface InOrder {
    reduced: Reduced<A, B>;
    // the next pull's index to reduce, and values that finished ahead of it
    next: number;
    ahead: Map<number, A>;
  }

  function due(state: InOrder, i: number, a: A) {
    if (O.isSome(state.reduced.stop)) {
      return;
    }
    if (until(a)) {
      state.reduced.b = f(i, state.reduced.b, a);
    } else {
      state.reduced.stop = O.some(a);
    }
  }

  const reduce = reduceUntilWithIndexLimitedLazy<A, InOrder>(
    limit,
    until,
    () => ({ reduced: { b: b(), stop: O.none }, next: 0, ahead: new Map() }),
    (i, state, a) => {
      if (O.isSome(state.reduced.stop)) {
        return state;
      }
      state.ahead.set(i, a);
      while (state.ahead.has(state.next)) {
        const value = state.ahead.get(state.next) as A;
        state.ahead.delete(state.next);
        due(state, state.next, value);
        state.next++;
      }
      return state;
    },
  );

  return (iterable) => {
    const run = reduce(iterable);

    return async () => {
      const state = await run();
      // a pull that found the end can leave a gap; what came after it is due
      [...state.ahead.entries()]
        .sort(([i], [j]) => i - j)
        .forEach(([i, a]) => {
          due(state, i, a);
        });
      return state.reduced;
    };
  };
}

/**
 * `reduceUntilInOrder` when `keepOrder`, otherwise `reduceUntilAsRead`.
 *
 * @internal
 */
export function reduceUntil<A, B>(
  limit: number,
  until: (a: A) => boolean,
  b: LazyArg<B>,
  f: (i: number, b: B, a: A) => B,
  keepOrder = false,
): (iterable: AsyncIterable<A>) => T.Task<Reduced<A, B>> {
  return keepOrder
    ? reduceUntilInOrder(limit, until, b, f)
    : reduceUntilAsRead(limit, until, b, f);
}

/**
 * Reduces every value, pulling up to `limit` at a time, with `f` seeing them
 * in the order their pulls started: a value that finishes ahead of an earlier
 * one waits for it.
 *
 * @internal
 */
export function reduceInOrderLimited<A, B>(
  limit: number,
  b: LazyArg<B>,
  f: (i: number, b: B, a: A) => B,
): (iterable: AsyncIterable<A>) => T.Task<B> {
  const reduce = reduceUntilInOrder<A, B>(limit, () => true, b, f);

  return (iterable) => {
    const run = reduce(iterable);
    return () => run().then(({ b }) => b);
  };
}
