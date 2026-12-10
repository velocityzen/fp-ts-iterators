/**
 * The package root, with every module as a namespace.
 *
 * `import { AsyncIterable as AI } from "fp-ts-iterators"` works with any
 * `moduleResolution`. The subpath imports, such as
 * `fp-ts-iterators/AsyncIterable`, load one module and need `node16`,
 * `nodenext` or `bundler`.
 *
 * @since 1.0.0
 */

/**
 * @since 1.0.0
 */
export * as Iterable from "./Iterable.js";

/**
 * @since 1.0.0
 */
export * as IterableEither from "./IterableEither.js";

/**
 * @since 1.0.0
 */
export * as IterableOption from "./IterableOption.js";

/**
 * @since 1.0.0
 */
export * as AsyncIterable from "./AsyncIterable.js";

/**
 * @since 1.0.0
 */
export * as AsyncIterableEither from "./AsyncIterableEither.js";

/**
 * @since 1.0.0
 */
export * as AsyncIterableOption from "./AsyncIterableOption.js";

/**
 * @since 1.0.0
 */
export * as AsyncIterableReduce from "./AsyncIterableReduce.js";
