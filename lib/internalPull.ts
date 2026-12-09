import { LazyArg } from "fp-ts/lib/function.js";
import * as O from "fp-ts/lib/Option.js";
import { consume, fromPull } from "./internalProtocol.js";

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
  // pulls whose read has not finished yet
  let reading = 0;
  // the latest pull's read
  let last: Promise<O.Option<A>> = Promise.resolve(O.none);

  async function read(): Promise<O.Option<A>> {
    try {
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
    } finally {
      reading--;
    }
  }

  function pull(): Promise<O.Option<A>> {
    // with no read in flight, read now; otherwise once the latest one
    // finishes, whether it fails or not
    reading++;
    const result = reading === 1 ? read() : last.then(read, read);
    last = result;
    return result;
  }

  return fromPull(pull);
}

/**
 * The core of every filtering combinator. Builds an iterable in this
 * library's protocol whose pulls each read `fa` one element at a time until
 * `step` keeps one. Every read takes the next index when it starts, which is
 * the element's position in the source whatever order parallel pulls finish
 * in. When the source ends, the pull yields what `onEnd` returns, if anything.
 *
 * Rejected elements are skipped in a loop, so a long run of them takes
 * constant memory (MM-1150).
 *
 * `step` and `onEnd` may return a `Promise`; plain values skip the `await`.
 *
 * @internal
 */
export function pullFilterMap<A, B>(
  fa: AsyncIterable<A>,
  step: (index: number, a: A) => O.Option<B> | Promise<O.Option<B>>,
  onEnd?: () => O.Option<B> | Promise<O.Option<B>>,
): AsyncIterable<B> {
  // a new consumer: restart the source once, then share it between pulls
  const pull = consume(fa);
  let i = 0;

  return fromPull(async () => {
    for (;;) {
      // the element's position in the source: this read starts now
      const index = i++;
      const maybeA = await pull();

      if (O.isNone(maybeA)) {
        return onEnd ? onEnd() : O.none;
      }

      const result = step(index, maybeA.value);
      const maybeB = result instanceof Promise ? await result : result;
      if (O.isSome(maybeB)) {
        return maybeB;
      }
    }
  });
}
