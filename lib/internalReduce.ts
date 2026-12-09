import { LazyArg } from "fp-ts/lib/function";
import * as O from "fp-ts/lib/Option";
import * as T from "fp-ts/lib/Task";
import { nextTick } from "node:process";
import { restart } from "./internalRestart";

export function getAsyncIteratorNextTask<A>(
  iterable: AsyncIterable<A>,
): T.Task<O.Option<A>> {
  // a new consumer: restart the source once, then share it between pulls
  const source = restart(iterable);

  async function next(): Promise<O.Option<A>> {
    for await (const value of source) {
      return O.some(value);
    }

    return O.none;
  }

  return next;
}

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
        next()
          .then(didRun)
          .catch((cause: unknown) => {
            isDone = true;

            reject(
              Error(
                "This should never have happened. Use AsyncIterableEither or AsyncIterableOption tryCatch function to handle errors",
                { cause },
              ),
            );
          });
      }

      function didRun(value: O.Option<A>) {
        if (O.isNone(value)) {
          isDone = true;
        } else {
          out = f(index++, out, value.value);

          if (!until(value.value)) {
            isDone = true;
          }
        }

        running--;

        // keeps it safe from race conditions
        // due to some iterators resolve synchronously
        nextTick(() => {
          run();
          if (running === 0) {
            resolve(out);
          }
        });
      }

      while (running < limit) {
        run();
      }
    });
}
