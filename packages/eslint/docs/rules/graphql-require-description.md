# nest-boot/graphql-require-description

📝 Require non-empty GraphQL descriptions on types, fields, operations, arguments, enums, unions, and scalars.

<!-- end auto-generated rule header -->

The `recommended` preset checks TypeScript source files and disables this rule for tests under `**/test/**` or matching `*.{spec,spec-d,test,test-d}.*`.

Provide a non-empty `description` on each of the following GraphQL declarations.

- Type decorators: `@ObjectType()`, `@InterfaceType()`, and `@InputType()`. Abstract base classes decorated with `{ isAbstract: true }` are not emitted as standalone GraphQL types and may omit the class-level `description`, while their `@Field()` properties still require descriptions.
- Field and operation decorators: `@Field()`, `@Query()`, `@Mutation()`, `@Subscription()`, and `@ResolveField()`.
- Named argument decorators: `@Args("id", { ... })` and `@Args({ name: "id", ... })`. Flattened `@ArgsType()` containers (`@Args()` or `@Args({ type: () => MyArgs })`) take their argument descriptions from the `@Field()` declarations on the `@ArgsType()` class.
- Enums, unions, and custom scalars: `GraphQLEnumOptions` (provide an enum `description` and describe static `valuesMap` members. Descriptions for dynamic `values` members are optional), `createUnionType()`, `@Scalar()` classes (`description` property or getter), and `new GraphQLScalarType()`.

`nestBoot.configs.recommended` disables this rule for test and fixture files (`**/test/**` and `**/*.{spec,spec-d,test,test-d}.*`) via ESLint flat config `files` overrides; customize the file scope directly in your ESLint configuration when needed.

## Examples

### Incorrect

```ts
import {
  Args,
  Field,
  ID,
  InputType,
  Mutation,
  ObjectType,
  Query,
  type GraphQLEnumOptions,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

enum IssueStatus {
  OPEN = "open",
  CLOSED = "closed",
}

export const issueStatusEnum = {
  type: IssueStatus,
  name: "IssueStatus",
} satisfies GraphQLEnumOptions;

@ObjectType()
class Issue {
  @Field(() => ID)
  id!: string;

  @Field(() => IssueStatus, { description: "   " })
  status!: IssueStatus;
}

@InputType()
class CreateIssueInput {
  @Field(() => String)
  title!: string;
}

@Resolver(() => Issue)
class IssueResolver {
  @Query(() => Issue, { nullable: true })
  issue(@Args("id", { type: () => ID }) id: string): Issue | null {
    return null;
  }

  @Mutation(() => Issue)
  createIssue(@Args("input") input: CreateIssueInput): Issue {
    throw new Error(input.title);
  }

  @ResolveField(() => String)
  summary(): string {
    return "";
  }
}
```

### Correct

```ts
import {
  Args,
  ArgsType,
  Field,
  ID,
  InputType,
  Mutation,
  ObjectType,
  Query,
  type GraphQLEnumOptions,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

enum IssueStatus {
  OPEN = "open",
  CLOSED = "closed",
}

export const issueStatusEnum = {
  type: IssueStatus,
  name: "IssueStatus",
  description: "Lifecycle status of an issue.",
  valuesMap: {
    OPEN: { description: "Issue is open and active." },
    CLOSED: { description: "Issue has been resolved or closed." },
  },
} satisfies GraphQLEnumOptions;

@ObjectType({ isAbstract: true })
abstract class BaseNode {
  @Field(() => ID, { description: "Unique identifier of the record." })
  id!: string;
}

@ObjectType({ description: "An issue tracked within a workspace." })
class Issue extends BaseNode {
  @Field(() => IssueStatus, {
    description: "Current lifecycle status of the issue.",
  })
  status!: IssueStatus;
}

@InputType({ description: "Input payload for creating a new issue." })
class CreateIssueInput {
  @Field(() => String, { description: "Short summary title of the issue." })
  title!: string;
}

@ArgsType()
class IssueLookupArgs {
  @Field(() => ID, { description: "Unique identifier of the issue to fetch." })
  id!: string;
}

@Resolver(() => Issue)
class IssueResolver {
  @Query(() => Issue, {
    nullable: true,
    description: "Fetches a single issue by ID, or null if not found.",
  })
  issue(@Args() args: IssueLookupArgs): Issue | null {
    void args;
    return null;
  }

  @Mutation(() => Issue, {
    description: "Creates a new issue in the current workspace.",
  })
  createIssue(
    @Args("input", {
      type: () => CreateIssueInput,
      description: "Fields for creating the issue.",
    })
    input: CreateIssueInput,
  ): Issue {
    throw new Error(input.title);
  }

  @ResolveField(() => String, {
    description: "Human-readable one-line summary of the issue.",
  })
  summary(): string {
    return "";
  }
}
```
