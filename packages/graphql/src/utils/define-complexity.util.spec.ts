import { expectTypeOf } from "vitest";

import {
  defineComplexity,
  Field,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  ResolveField,
} from "../index.js";

class Book {
  title!: string;
}

describe("decorator complexity types", () => {
  it("defines reusable complexity callbacks with inferred result types", () => {
    const callback = () => 1;
    expect(defineComplexity(Book, callback)).toBe(callback);

    const bookComplexity = defineComplexity(Book, {
      estimate: ({ childComplexity }) => 1 + childComplexity,
      actual: ({ childComplexity, result }) => {
        expectTypeOf(result).toEqualTypeOf<Book | null | undefined>();
        return (result?.title.length ?? 0) + childComplexity;
      },
    });
    Query(() => Book, { complexity: bookComplexity });
    ObjectType({ complexity: bookComplexity })(Book);
    class Author {
      name!: string;
    }
    // @ts-expect-error The estimator expects a Book, not an Author.
    ObjectType("Author", { complexity: bookComplexity })(Author);
    // @ts-expect-error Both phases are required when pricing them independently.
    Query(() => Book, { complexity: { estimate: () => 1 } });
    // @ts-expect-error A shared estimator has no resolver result during preflight.
    Query(() => Book, { complexity: ({ result }) => result.title.length });
    // @ts-expect-error Costs are numbers or estimators.
    ObjectType({ complexity: { value: 5 } });

    const booksComplexity = defineComplexity([Book], {
      estimate: () => 1,
      actual: ({ result }) => {
        expectTypeOf(result).toEqualTypeOf<Book[] | null | undefined>();
        return result?.length ?? 1;
      },
    });
    ResolveField(() => [Book], { complexity: booksComplexity });

    defineComplexity(ID, {
      estimate: () => 1,
      actual: ({ result }) => {
        expectTypeOf(result).toBeUnknown();
        return 1;
      },
    });
  });

  it("infers result types from GraphQL return type functions", () => {
    Query(() => Book, {
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toEqualTypeOf<Book | null | undefined>();
          return 1;
        },
      },
    });
    ResolveField("books", () => [Book], {
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toEqualTypeOf<Book[] | null | undefined>();
          return 1;
        },
      },
    });
    // @ts-expect-error The mutation base cost is fixed by the rate limiter.
    Mutation(() => Int, { mutationComplexity: 0 });
    Mutation(() => Int, {
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toBeUnknown();
          return 1;
        },
      },
    });
    Field(() => String, {
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toEqualTypeOf<
            InstanceType<StringConstructor> | null | undefined
          >();
          return 1;
        },
      },
    });
  });

  it("preserves native field default values for GraphQL scalar types", () => {
    Field(() => ID, {
      defaultValue: 123,
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toBeUnknown();
          return 1;
        },
      },
    });
    Field(() => [ID], { defaultValue: [123] });
  });

  it("supports options-only overloads with an unknown result", () => {
    ResolveField({
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toEqualTypeOf<unknown>();
          return 1;
        },
      },
    });
    Field({
      complexity: {
        estimate: () => 1,
        actual: ({ result }) => {
          expectTypeOf(result).toEqualTypeOf<unknown>();
          return 1;
        },
      },
    });
    ResolveField("books", { complexity: 0 });
    Field();
  });
});
