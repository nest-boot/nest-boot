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
      import { Field, ID, InputType } from "@nest-boot/graphql";
      @InputType()
      class PostQueryInput {
        @Field(() => [ID])
        postIds!: string[];

        @Field(() => [ID], { nullable: true })
        ids?: readonly number[];

        @Field(() => [ID], { nullable: "items" })
        pageIDs!: (string | null)[];
      }
    `,
    /* typescript */ `
      import { Field, ID, InputType } from "@nest-boot/graphql";
      type Keys = readonly string[];
      @InputType()
      class Changes {
        @Field(() => [ID], { nullable: true })
        memberIdsToAdd?: string[];

        @Field(() => [ID])
        labelIdsToRemove!: Keys;

        @Field(() => [ID], { nullable: "items" })
        productIdsToPublish!: (number | null)[];
      }
    `,
    /* typescript */ `
      @InputType()
      class Filters {
        @Field(() => [String])
        memberIdsToday!: string[];

        @Field(() => [String])
        grids!: string[];

        @Field(() => [Boolean])
        flagIds!: boolean[];

        @Field(() => String)
        memberIdsToAdd!: string;

        @Field(() => [Boolean])
        memberIdsToCheck!: boolean[];

        @Field(() => [Member])
        memberIdsToReview!: Member[];
      }
    `,
  ],
  invalid: [
    {
      code: /* typescript */ `import { Field, ID, InputType } from "@nest-boot/graphql";
@InputType()
class PostQueryInput {
  @Field(() => [String])
  postIds!: string[];
}`,
      output: /* typescript */ `import { Field, ID, InputType } from "@nest-boot/graphql";
@InputType()
class PostQueryInput {
  @Field(() => [ID])
  postIds!: string[];
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    {
      code: /* typescript */ `import { Field, ID, InputType } from "@nest-boot/graphql";
@InputType()
class Changes {
  @Field(() => [String], { nullable: true })
  memberIdsToAdd?: string[];
}`,
      output: /* typescript */ `import { Field, ID, InputType } from "@nest-boot/graphql";
@InputType()
class Changes {
  @Field(() => [ID], { nullable: true })
  memberIdsToAdd?: string[];
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    {
      code: /* typescript */ `@InputType()
class Changes {
  labelIdsToRemove!: Array<string>;
}`,
      output: /* typescript */ `import { Field, ID } from "@nest-boot/graphql";
@InputType()
class Changes {
  @Field(() => [ID])
  labelIdsToRemove!: Array<string>;
}`,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
  ],
});
