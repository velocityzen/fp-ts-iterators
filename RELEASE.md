# fp-ts-iterators 1.0.1

This release makes `alt`, `concat`, `append` and `prepend` in `AsyncIterable`
faster under parallel folds, and fixes a delay between their two sources. The
API did not change. You can upgrade from 1.0.0 without code changes.

## 🐛 Fixes

- After a long first source, a `*Par` fold over `alt`, `concat` or `append`
  started to read the second source late. The delay grew with the number of
  elements, to thousands of promise steps. It is now a few steps at any length.
- The same folds kept a promise for each element of the first source, and used
  a few extra megabytes of memory. They now keep only the reads in progress.

## 🔧 Improvements

- With a limit of 16, `alt`, `concat`, `append` and `prepend` read their sources
  in about 20 to 35% less time. With one read at a time, the second source is
  also faster, but the first can take about 5% more time.
- On the [docs site](https://velocityzen.github.io/fp-ts-iterators/), type names
  such as `PredicateTask` and `OrderOptions` are now links on the
  `AsyncIterableEither` and `AsyncIterableOption` pages.

**Full changelog:**
https://github.com/velocityzen/fp-ts-iterators/compare/1.0.0...1.0.1
