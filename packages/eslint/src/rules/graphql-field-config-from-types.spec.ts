import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./graphql-field-config-from-types.js";

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: {
      projectService: {
        allowDefaultProject: ["*.ts*"],
        defaultProject: "tsconfig.json",
      },
      tsconfigRootDir: path.resolve(import.meta.dirname, "../.."),
    },
  },
});

ruleTester.run("graphql-field-config-from-types", rule, {
  valid: [
    /* typescript */ `
      @ObjectType()
      class User {
        static readonly category = "users";

        @Field(() => String)
        name!: string;
      }
    `,
    // Correct string type
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => String)
        name!: string;
      }
    `,
    // Correct number type (Float)
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => Float)
        score!: number;
      }
    `,
    // Correct number type (Int)
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => Int)
        age!: number;
      }
    `,
    // Correct boolean type
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => Boolean)
        isActive!: boolean;
      }
    `,
    // Correct nullable configuration
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => String, { nullable: true })
        name?: string;
      }
    `,
    // Correct array type
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => [String])
        tags!: string[];
      }
    `,
    // ID type
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => ID)
        id!: string;
      }
    `,
    // Custom type
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => Profile)
        profile!: Profile;
      }
    `,
    // Property with @HideField decorator does not need @Field
    /* typescript */ `
      @ObjectType()
      class User {
        @HideField()
        password!: string;
      }
    `,
    /* typescript */ `
      @InputType()
      class CreateUserInput {
        @HideField()
        internalToken?: string;
      }

      @ArgsType()
      class FindUsersArgs {
        @HideField()
        tenantScopeId!: string;
      }
    `,
    // Configured decorators can be ignored
    {
      code: /* typescript */ `
        @ObjectType()
        class User {
          @Internal()
          @Field(() => String)
          token!: string;
        }
      `,
      options: [
        {
          decorators: {
            Internal: "ignore" as const,
          },
        },
      ],
    },
    // Non-GraphQL model class is not checked
    /* typescript */ `
      class NotAGraphQLModel {
        field: string;
      }
    `,
    // Complex config object (with spread operator and conditional expression)
    /* typescript */ `
      @ObjectType()
      class Connection {
        @Field(() => String, {
          nullable: true,
          ...(filterableFields.length > 0
            ? {
                description: \`Apply filters.\`,
              }
            : {}),
        })
        query?: string;
      }
    `,
    // Methods are ignored
    /* typescript */ `
      @ObjectType()
      class User {
        method() {
          return "value";
        }
      }
    `,
    // Properties with no usable type information are skipped
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => String)
        settings = {};
      }
    `,
    // Computed property names fall back to normal type inference
    /* typescript */ `
      @ObjectType()
      class User {
        @Field(() => String)
        ["name"]!: string;
      }
    `,
  ],
  invalid: [
    // @Field type mismatch
    {
      code: /* typescript */ `
        @ObjectType()
        class User {
          @Field(() => Int)
          name!: string;
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class User {
          @Field(() => String)
          name!: string;
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // nullable configuration mismatch
    {
      code: /* typescript */ `
        @ObjectType()
        class User {
          @Field(() => String)
          name?: string;
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class User {
          @Field(() => String, { nullable: true })
          name?: string;
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Should not have nullable but it is set
    {
      code: /* typescript */ `
        @ObjectType()
        class User {
          @Field(() => String, { nullable: true })
          name!: string;
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class User {
          @Field(() => String)
          name!: string;
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Array type mismatch
    {
      code: /* typescript */ `
        @ObjectType()
        class User {
          @Field(() => String)
          tags!: string[];
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class User {
          @Field(() => [String])
          tags!: string[];
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Missing type function but has other config options (should be preserved)
    {
      code: /* typescript */ `
        @ObjectType()
        class PageInfo {
          @Field({
            complexity: 0,
            description: "Whether there are any pages prior to the current page.",
          })
          hasPreviousPage!: boolean;
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class PageInfo {
          @Field(() => Boolean, { complexity: 0, description: "Whether there are any pages prior to the current page." })
          hasPreviousPage!: boolean;
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // nullable config should preserve other options
    {
      code: /* typescript */ `
        @ObjectType()
        class User {
          @Field(() => String, { description: "User name" })
          name?: string;
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class User {
          @Field(() => String, { nullable: true, description: "User name" })
          name?: string;
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Complex config object (with spread operator) missing type function
    {
      code: /* typescript */ `
        @ObjectType()
        class Connection {
          @Field({
            nullable: true,
            ...(filterableFields.length > 0
              ? {
                  description: \`Apply filters.\`,
                }
              : {}),
          })
          query?: string;
        }
      `,
      output: /* typescript */ `
        import { Field } from "@nest-boot/graphql";
        @ObjectType()
        class Connection {
          @Field(() => String, { nullable: true, ...(filterableFields.length > 0
              ? {
                  description: \`Apply filters.\`,
                }
              : {}) })
          query?: string;
        }
      `,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Missing @Field decorator should infer scalar type from the property type
    {
      code: /* typescript */ `@ObjectType()
class User {
  name!: string;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => String)
  name!: string;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Missing @Field decorator should add required ID import
    {
      code: /* typescript */ `@ObjectType()
class User {
  id!: string;
}`,
      output: /* typescript */ `import { Field, ID } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => ID)
  id!: string;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Existing scalar imports should be reused
    {
      code: /* typescript */ `import { ID } from "@nest-boot/graphql";
@ObjectType()
class User {
  ownerID!: string;
}`,
      output: /* typescript */ `import { ID, Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => ID)
  ownerID!: string;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Record types should use GraphQLJSONObject and add its import
    {
      code: /* typescript */ `@ObjectType()
class User {
  @Field(() => String)
  metadata!: Record<string, unknown>;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";
@ObjectType()
class User {
  @Field(() => GraphQLJSONObject)
  metadata!: Record<string, unknown>;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Existing GraphQLJSONObject imports should be reused
    {
      code: /* typescript */ `import { GraphQLJSONObject } from "graphql-type-json";
@ObjectType()
class User {
  metadata!: Record<string, unknown>;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";
@ObjectType()
class User {
  @Field(() => GraphQLJSONObject)
  metadata!: Record<string, unknown>;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Ref<T | null> should unwrap the type and mark the field nullable
    {
      code: /* typescript */ `@ObjectType()
class User {
  friend!: Ref<User | null>;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => User, { nullable: true })
  friend!: Ref<User | null>;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Ref<T | undefined> should also mark the field nullable
    {
      code: /* typescript */ `@ObjectType()
class User {
  friend!: Ref<User | undefined>;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => User, { nullable: true })
  friend!: Ref<User | undefined>;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Heterogeneous unions without a compatible built-in GraphQL scalar report without broken autofix
    {
      code: /* typescript */ `@ObjectType()
class User {
  value!: string | number;

  mixedLiteral!: true | "pending";
}`,
      output: null,
      errors: [
        { messageId: "missingFieldDecorator" },
        { messageId: "missingFieldDecorator" },
      ],
    },
    // Undefined unions should be nullable
    {
      code: /* typescript */ `@ObjectType()
class User {
  nickname!: string | undefined;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => String, { nullable: true })
  nickname!: string | undefined;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Array<T> should be emitted as a GraphQL array type
    {
      code: /* typescript */ `@ObjectType()
class User {
  tags!: Array<string>;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => [String])
  tags!: Array<string>;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Bare Array references should still be handled as identifier types
    {
      code: /* typescript */ `@ObjectType()
class User {
  values!: Array;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => Array)
  values!: Array;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Literal initializers should be used when no type annotation exists
    {
      code: /* typescript */ `@ObjectType()
class User {
  published = true;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => Boolean)
  published = true;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Number literal initializers should infer Float
    {
      code: /* typescript */ `import { Float } from "@nest-boot/graphql";
@ObjectType()
class User {
  score = 1;
}`,
      output: /* typescript */ `import { Float, Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => Float)
  score = 1;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // String literal initializers should infer String
    {
      code: /* typescript */ `@ObjectType()
class User {
  title = "hello";
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
@ObjectType()
class User {
  @Field(() => String)
  title = "hello";
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Relation decorators configured for removal should remove @Field
    {
      code: /* typescript */ `@ObjectType()
class User {
  @HideField()
  @Field(() => String)
  password!: string;
}`,
      output: /* typescript */ `@ObjectType()
class User {
  @HideField()
  password!: string;
}`,
      errors: [{ messageId: "removeFieldDecorator" }],
    },
    {
      code: /* typescript */ `import { type Field as GqlField, type Int as GqlInt, ObjectType } from "@nest-boot/graphql";
@ObjectType()
class Metrics {
  @GqlField(() => GqlInt)
  count!: number;

  score!: number;
}`,
      output: [
        /* typescript */ `import { Field as GqlField, Int as GqlInt, ObjectType } from "@nest-boot/graphql";
@ObjectType()
class Metrics {
  @GqlField(() => GqlInt)
  count!: number;

  score!: number;
}`,
        /* typescript */ `import { Field as GqlField, Int as GqlInt, ObjectType, Float } from "@nest-boot/graphql";
@ObjectType()
class Metrics {
  @GqlField(() => GqlInt)
  count!: number;

  @GqlField(() => Float)
  score!: number;
}`,
      ],
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "missingFieldDecorator" },
      ],
    },
    // Preserves non-object options expressions (e.g. middleware) by reporting without autofix
    {
      code: /* typescript */ `import { Field, ObjectType, type FieldOptions } from "@nest-boot/graphql";
declare const protectedOptions: FieldOptions;
@ObjectType()
class ProtectedModel {
  @Field(() => [String], protectedOptions)
  secrets!: (string | null)[];
}`,
      output: null,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Skips nonpublic properties, preserves nested list depth, detects union-member nullability, and places nullable after spreads
    {
      code: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
type Matrix = string[][];
type MaybeText = "b" | null;
const shared = { description: "shared" };
@ObjectType()
class GraphqlEdgeCases {
  private credentials!: { [key: string]: string };
  protected internalFlag!: boolean;

  @Field(() => [[String]])
  validMatrix!: Matrix;

  @Field(() => [Array])
  brokenMatrix!: Matrix;

  @Field(() => [String])
  unionItems!: ("a" | MaybeText)[];

  @Field(() => String)
  unionOuter!: "a" | MaybeText;

  @Field(() => [String], { ...shared })
  spreadItems!: (string | null)[];
}`,
      output: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
type Matrix = string[][];
type MaybeText = "b" | null;
const shared = { description: "shared" };
@ObjectType()
class GraphqlEdgeCases {
  private credentials!: { [key: string]: string };
  protected internalFlag!: boolean;

  @Field(() => [[String]])
  validMatrix!: Matrix;

  @Field(() => [[String]])
  brokenMatrix!: Matrix;

  @Field(() => [String], { nullable: "items" })
  unionItems!: ("a" | MaybeText)[];

  @Field(() => String, { nullable: true })
  unionOuter!: "a" | MaybeText;

  @Field(() => [String], { ...shared, nullable: "items" })
  spreadItems!: (string | null)[];
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
  ],
});

describe("graphql-field-config-from-types diagnostic messages", () => {
  it("mentions @HideField() when @Field is missing or misaligned", () => {
    expect(rule.meta.messages.missingFieldDecorator).toContain("@HideField()");
    expect(rule.meta.messages.alignFieldDecoratorWithTsType).toContain(
      "@HideField()",
    );
  });
});
