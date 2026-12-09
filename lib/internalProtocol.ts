import * as O from "fp-ts/lib/Option.js";

// The library's protocol: every `[Symbol.asyncIterator]()` call gives an
// iterator for one element, the next one from a cursor shared by every pull,
// so folds can pull in parallel.
//
// Iterables built by this library also carry that one-element read as a
// function behind the `PULL` symbol. Combinators and folds call it directly,
// so an element passes through a pipeline as one promise per layer instead of
// an async generator per layer. `[Symbol.asyncIterator]()` is built on the
// same function, for consumers outside the library. Iterables written by hand
// in the protocol have no `PULL`; they are read through their iterators.
//
// The symbols are registered (`Symbol.for`), so the ESM and CommonJS builds of
// one version read each other's iterables.

const PULL = Symbol.for("fp-ts-iterators/pull");

/**
 * Reads the next element, or `None` at the end. Each call claims its element
 * when it is made, so parallel calls take one element each. It never throws:
 * a failure rejects the promise.
 *
 * @internal
 */
export type Pull<A> = () => Promise<O.Option<A>>;

interface Pullable<A> extends AsyncIterable<A> {
  [PULL]: Pull<A>;
}

// An iterator for one element: the first `next()` pulls, every later call,
// and every call after `return()`, ends.
class PullIterator<A> implements AsyncIterableIterator<A> {
  private pull: Pull<A> | undefined;

  constructor(pull: Pull<A>) {
    this.pull = pull;
  }

  next(): Promise<IteratorResult<A>> {
    const pull = this.pull;
    if (pull === undefined) {
      return Promise.resolve({ done: true, value: undefined });
    }

    this.pull = undefined;
    return pull().then(toIteratorResult);
  }

  return(value?: unknown): Promise<IteratorResult<A>> {
    this.pull = undefined;
    return Promise.resolve({ done: true, value });
  }

  [Symbol.asyncIterator](): AsyncIterableIterator<A> {
    return this;
  }
}

function toIteratorResult<A>(maybeA: O.Option<A>): IteratorResult<A> {
  return O.isSome(maybeA)
    ? { done: false, value: maybeA.value }
    : { done: true, value: undefined };
}

/**
 * Builds an iterable in the library's protocol from its pull function.
 *
 * @internal
 */
export function fromPull<A>(pull: Pull<A>): AsyncIterable<A> {
  const source: Pullable<A> = {
    [Symbol.asyncIterator]: () => new PullIterator(pull),
    [PULL]: pull,
  };

  return source;
}

/**
 * Reads one element of an iterable in the library's protocol through its
 * iterator, for iterables without a pull function. Takes one element and
 * closes the iterator, as `for await` would.
 *
 * @internal
 */
export async function readOne<A>(
  source: AsyncIterable<A>,
): Promise<O.Option<A>> {
  const iterator = source[Symbol.asyncIterator]();
  const result = await iterator.next();
  if (result.done === true) {
    return O.none;
  }

  await iterator.return?.();
  return O.some(result.value);
}

/**
 * The pull function of an iterable in the library's protocol.
 *
 * @internal
 */
export function pullOf<A>(fa: AsyncIterable<A>): Pull<A> {
  return PULL in fa ? (fa as Pullable<A>)[PULL] : () => readOne(fa);
}

// Sources built from a value (`of`, `fromLazyArg`, `fromIO`, `fromTask`,
// `fromIterable`, and `Do` through `of`) can be restarted: every consumer gets
// its own copy, so one such source can start any number of pipelines.
//
// A consumer restarts its source once, when it is built. Its pulls then share
// that copy's cursor, so parallel pulls still take one element each.

const RESTART = Symbol.for("fp-ts-iterators/restart");

interface Restartable<A> extends Pullable<A> {
  [RESTART]: () => AsyncIterable<A>;
}

/** @internal */
export function restartable<A>(make: () => AsyncIterable<A>): AsyncIterable<A> {
  // used by a consumer that reads without restarting, such as `for await`
  let shared: Pull<A> | undefined;

  // async, so a `make` that throws rejects the pull
  async function pull(): Promise<O.Option<A>> {
    shared ??= pullOf(make());
    return shared();
  }
  const source: Restartable<A> = {
    [Symbol.asyncIterator]: () => new PullIterator(pull),
    [PULL]: pull,
    [RESTART]: make,
  };

  return source;
}

/** @internal */
export function restart<A>(fa: AsyncIterable<A>): AsyncIterable<A> {
  return RESTART in fa ? (fa as Restartable<A>)[RESTART]() : fa;
}

/**
 * Starts a new consumer of `fa`: restarts it once if it can be, then gives the
 * pull function every read of this consumer shares.
 *
 * @internal
 */
export function consume<A>(fa: AsyncIterable<A>): Pull<A> {
  return pullOf(restart(fa));
}
