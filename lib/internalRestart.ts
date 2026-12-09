// Sources built from a value (`of`, `fromLazyArg`, `fromIO`, `fromTask`,
// `fromIterable`, and `Do` through `of`) can be restarted: every consumer gets
// its own copy, so one such source can start any number of pipelines.
//
// A consumer restarts its source once, when it is built. Its pulls then share
// that copy's cursor, so parallel pulls still take one element each.

const RESTART = Symbol.for("fp-ts-iterators/restart");

interface Restartable<A> extends AsyncIterable<A> {
  [RESTART]: () => AsyncIterable<A>;
}

/** @internal */
export function restartable<A>(make: () => AsyncIterable<A>): AsyncIterable<A> {
  // used by a consumer that iterates without restarting, such as `for await`
  let shared: AsyncIterable<A> | undefined;

  const source: Restartable<A> = {
    [Symbol.asyncIterator]() {
      shared ??= make();
      return shared[Symbol.asyncIterator]();
    },
    [RESTART]: make,
  };

  return source;
}

/** @internal */
export function restart<A>(fa: AsyncIterable<A>): AsyncIterable<A> {
  return RESTART in fa ? (fa as Restartable<A>)[RESTART]() : fa;
}
