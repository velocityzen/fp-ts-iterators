import { describe, expectTypeOf, test } from "vitest";
import * as AI from "../lib/AsyncIterable";
import * as AIE from "../lib/AsyncIterableEither";
import * as I from "../lib/Iterable";

interface Animal {
  name: string;
}

interface Dog extends Animal {
  bark: () => void;
}

const isDog = (_: number, a: Animal): a is Dog => "bark" in a;
const notFirst = (i: number, _: Animal) => i > 0;

declare const animals: Iterable<Animal>;
declare const dogs: Iterable<Dog>;
declare const asyncAnimals: AsyncIterable<Animal>;
declare const asyncDogs: AsyncIterable<Dog>;
declare const eitherAnimals: AIE.AsyncIterableEither<string, Animal>;
declare const eitherDogs: AIE.AsyncIterableEither<string, Dog>;
declare function takesDogs(dogs: Iterable<Dog>): void;
declare function takesAsyncDogs(dogs: AsyncIterable<Dog>): void;
declare function takesEitherDogs(
  dogs: AIE.AsyncIterableEither<string, Dog>,
): void;

describe("Iterable.filterWithIndex", () => {
  test("a refinement narrows", () => {
    expectTypeOf(I.filterWithIndex(isDog)(animals)).toEqualTypeOf<
      Iterable<Dog>
    >();
  });

  test("a predicate keeps the input's subtype", () => {
    expectTypeOf(I.filterWithIndex(notFirst)(dogs)).toEqualTypeOf<
      Iterable<Dog>
    >();
  });

  test("a predicate can't narrow", () => {
    // @ts-expect-error a predicate can't turn animals into dogs
    takesDogs(I.filterWithIndex(notFirst)(animals));
  });
});

describe("AsyncIterable.filterWithIndex", () => {
  test("a refinement narrows", () => {
    expectTypeOf(AI.filterWithIndex(isDog)(asyncAnimals)).toEqualTypeOf<
      AsyncIterable<Dog>
    >();
  });

  test("a predicate keeps the input's subtype", () => {
    expectTypeOf(AI.filterWithIndex(notFirst)(asyncDogs)).toEqualTypeOf<
      AsyncIterable<Dog>
    >();
  });

  test("a predicate can't narrow", () => {
    // @ts-expect-error a predicate can't turn animals into dogs
    takesAsyncDogs(AI.filterWithIndex(notFirst)(asyncAnimals));
  });
});

describe("AsyncIterableEither.filterWithIndex", () => {
  test("a predicate keeps the input's subtype", () => {
    expectTypeOf(
      AIE.filterWithIndex<string, Animal>(notFirst)(eitherDogs),
    ).toEqualTypeOf<AIE.AsyncIterableEither<string, Dog>>();
  });

  test("a predicate can't narrow", () => {
    const filterAnimals = AIE.filterWithIndex<string, Animal>(notFirst);
    // @ts-expect-error a predicate can't turn animals into dogs
    takesEitherDogs(filterAnimals(eitherAnimals));
  });
});
