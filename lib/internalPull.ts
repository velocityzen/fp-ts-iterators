import { LazyArg } from "fp-ts/lib/function.js";
import * as O from "fp-ts/lib/Option.js";

/**
 * Builds an iterable in this library's protocol from a function that gives
 * the generator for one pull: each `[Symbol.asyncIterator]()` call runs `next`
 * once, and the generator it returns yields that pull's element, if any.
 *
 * @internal
 */
export function pullEach<A>(
  next: LazyArg<AsyncGenerator<A>>,
): AsyncIterable<A> {
  return {
    async *[Symbol.asyncIterator]() {
      yield* next();
    },
  };
}

/**
 * Pulls a standard async iterator one element per pull. Calls to `next()` are
 * queued, so concurrent pulls never overlap on the iterator, and it is never
 * closed with `return()`. After it ends or throws, every pull gets nothing.
 *
 * @internal
 */
export function fromAsyncIterator<A>(
  open: LazyArg<AsyncIterator<A>>,
): AsyncIterable<A> {
  let iterator: AsyncIterator<A> | undefined;
  let isDone = false;
  let last: Promise<unknown> = Promise.resolve();

  function pull(): Promise<O.Option<A>> {
    const result = last.then(async (): Promise<O.Option<A>> => {
      if (isDone) {
        return O.none;
      }

      iterator ??= open();

      try {
        const next = await iterator.next();
        if (next.done === true) {
          isDone = true;
          return O.none;
        }
        return O.some(next.value);
      } catch (error) {
        isDone = true;
        throw error;
      }
    });

    // the next pull waits for this one, whether it fails or not
    last = result.catch(() => undefined);
    return result;
  }

  return {
    async *[Symbol.asyncIterator]() {
      const a = await pull();
      if (O.isSome(a)) {
        yield a.value;
      }
    },
  };
}
