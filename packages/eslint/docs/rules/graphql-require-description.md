# nest-boot/graphql-require-description

📝 Require non-empty GraphQL descriptions on types, fields, operations, arguments, enums, unions, and scalars.

💼 This rule is enabled in the ✅ `recommended` config.

<!-- end auto-generated rule header -->

要求所有暴露到 GraphQL Schema 的元素均提供非空 `description`，以保证生成的 SDL 与 GraphQL 自省文档 100% 完整：

- 类型装饰器：`@ObjectType()`、`@InterfaceType()`、`@InputType()`（标注 `isAbstract: true` 的抽象基类不会直接生成到 Schema，可省略类级 `description`，但其上的 `@Field()` 仍需提供 `description`）。
- 字段与操作装饰器：`@Field()`、`@Query()`、`@Mutation()`、`@Subscription()`、`@ResolveField()`。
- 具名参数装饰器：`@Args("id", { ... })` 或 `@Args({ name: "id", ... })`（展开整个 `@ArgsType()` 类的 `@Args()` 或 `@Args({ type: () => MyArgs })` 由该 `@ArgsType()` 类上的 `@Field()` 提供描述）。
- 枚举、联合与自定义标量：`registerEnumType()`（同时要求类级 `description` 与枚举成员 `valuesMap` 描述）、`createUnionType()`、`@Scalar()` 类（`description` 属性或 getter）以及 `new GraphQLScalarType()`。

默认跳过 `test/` 目录与 `*.spec.*` / `*.spec-d.*` 测试文件中的临时 fixture 类型（可通过 `checkTestFiles: true` 显式开启）。

## Options

<!-- begin auto-generated rule options list -->

| Name             | Description                                                        | Type    |
| :--------------- | :----------------------------------------------------------------- | :------ |
| `checkTestFiles` | Whether to enforce GraphQL descriptions in test and fixture files. | Boolean |

<!-- end auto-generated rule options list -->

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
  registerEnumType,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

enum IssueStatus {
  OPEN = "open",
  CLOSED = "closed",
}

registerEnumType(IssueStatus, {
  name: "IssueStatus",
});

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
  registerEnumType,
  ResolveField,
  Resolver,
} from "@nest-boot/graphql";

enum IssueStatus {
  OPEN = "open",
  CLOSED = "closed",
}

registerEnumType(IssueStatus, {
  name: "IssueStatus",
  description: "Lifecycle status of an issue.",
  valuesMap: {
    OPEN: { description: "Issue is open and active." },
    CLOSED: { description: "Issue has been resolved or closed." },
  },
});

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
