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
    // Custom GraphQLScalarType<TInternal> matches TInternal
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      interface FilterQuery<T> {
        field?: keyof T;
      }
      function createArgs<Entity extends object>(
        FilterScalar: GraphQLScalarType<FilterQuery<Entity>>,
      ) {
        @ArgsType()
        class Args {
          @Field(() => FilterScalar, { nullable: true })
          filter?: FilterQuery<Entity> | null;
        }
        return Args;
      }
    `,
    // Custom scalar handling an entire array value without list brackets
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      declare const StringArrayScalar: GraphQLScalarType<string[]>;
      @ObjectType()
      class Thing {
        @Field(() => StringArrayScalar)
        values!: string[];
      }
    `,
    // Nullability inside a type alias is preserved when matching a custom scalar
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      declare const CustomTextScalar: GraphQLScalarType<string>;
      type MaybeText = string | null;
      @ObjectType()
      class Note {
        @Field(() => CustomTextScalar, { nullable: true })
        text!: MaybeText;
      }
    `,
    // Custom GraphQLScalarType still matches ID-named fields
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      declare const UuidScalar: GraphQLScalarType<string>;
      @ObjectType()
      class Account {
        @Field(() => UuidScalar)
        userId!: string;
      }
    `,
    // Readonly arrays, scalar subclasses, aliased enums, and generic Record<K, V> maps match
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      class SubScalar extends GraphQLScalarType<string, string> {}
      declare const MySubScalar: SubScalar;
      enum Status {
        ACTIVE = "ACTIVE",
        DISABLED = "DISABLED",
      }
      const StatusRef = Status;
      type UnionRole = "admin" | "user";
      declare const UnionRoleMap: Record<string, UnionRole>;
      function createGeneric<K extends string>(GenericMap: Record<K, string>) {
        @ObjectType()
        class Item {
          @Field(() => [String])
          tags!: readonly string[];

          @Field(() => MySubScalar)
          code!: string;

          @Field(() => StatusRef)
          status!: Status;

          @Field(() => UnionRoleMap)
          role!: UnionRole;

          @Field(() => GenericMap)
          dynamicVal!: string;
        }
        return Item;
      }
    `,
    // Unconstrained generics, recursive array scalars, intersection scalars, array aliases, and nullable: "items" / "itemsAndList"
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      interface Type<T = unknown> extends Function {
        new (...args: unknown[]): T;
      }
      type Tree = Tree[];
      type TreeB = TreeB[];
      declare const TreeScalar: GraphQLScalarType<Tree>;
      declare const IntersectedStringScalar: GraphQLScalarType<string> & {
        readonly tag: "custom";
      };
      enum Role {
        ADMIN = "ADMIN",
        USER = "USER",
      }
      type ReadonlyTags = readonly string[];
      type ReadonlyFlags = readonly boolean[];
      type ReadonlyScores = readonly number[];
      type ReadonlyLiterals = readonly ("x" | "y")[];
      type ReadonlyRecords = readonly Record<string, unknown>[];
      type ReadonlyRoles = readonly Role[];
      type MaybeText = string | null;
      type NullableItemsAlias = readonly (string | null)[];
      function createGenericBox<T>(ItemClass: Type<T>) {
        @ObjectType()
        class Box {
          @Field(() => ItemClass)
          item!: T;

          @Field(() => ItemClass, { nullable: true })
          maybeItem!: T | null;

          @Field(() => ItemClass)
          unionParam!: T | string extends never ? never : T;

          @Field(() => TreeScalar)
          tree!: TreeB;

          @Field(() => IntersectedStringScalar, { nullable: false })
          label!: string;

          @Field(() => [ID])
          parentId!: ReadonlyTags;

          @Field(() => [String])
          tags!: ReadonlyLiterals;

          @Field(() => [Boolean])
          flags!: ReadonlyFlags;

          @Field(() => [Float])
          scores!: ReadonlyScores;

          @Field(() => [GraphQLJSONObject])
          records!: ReadonlyRecords;

          @Field(() => [Role])
          roles!: ReadonlyRoles;

          @Field(() => [String], { nullable: "items" })
          inlineNullableItems!: (string | null)[];

          @Field(() => [IntersectedStringScalar], { nullable: "items" })
          scalarNullableItems!: MaybeText[];

          @Field(() => [String], { nullable: "itemsAndList" })
          bothNullable!: NullableItemsAlias | null;
        }
        return Box;
      }
    `,
    // Nullable array aliases with whole-value scalars, primitive/Record/Date aliases, inline literals, and structural scalar matching
    /* typescript */ `
      class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
        readonly _internal?: TInternal;
        readonly _external?: TExternal;
      }
      enum Status {
        ACTIVE = "ACTIVE",
        DISABLED = "DISABLED",
      }
      enum Priority {
        LOW = 0,
        HIGH = 1,
      }
      type NullableTags = string[] | null;
      type Tags = string[];
      type UserName = string;
      type Score = number;
      type Flag = boolean;
      type Payload = Record<string, unknown>;
      type Timestamp = Date;
      type OAuthProvider = "google" | "github";
      type SortBit = 0 | 1;
      type MaybeText = string | null;
      type JsonMapA = { [key: string]: unknown };
      type JsonMapB = { [key: string]: unknown };
      interface RecursiveNodeA {
        label: string;
        next?: RecursiveNodeA;
      }
      interface RecursiveNodeB {
        label: string;
        next?: RecursiveNodeB;
      }
      declare const NullableTagsScalar: GraphQLScalarType<string[] | null>;
      declare const JsonMapScalar: GraphQLScalarType<JsonMapA>;
      declare const RecursiveNodeScalar: GraphQLScalarType<RecursiveNodeA>;
      declare const PriorityPayloadScalar: GraphQLScalarType<{
        priority: Priority;
      }>;
      @ObjectType()
      class ExtendedTypeCoverage {
        @Field(() => NullableTagsScalar, { nullable: true })
        aliasedNullableArray!: NullableTags;

        @Field(() => NullableTagsScalar, { nullable: true })
        unionNullableArray!: Tags | null;

        @Field(() => String)
        userName!: UserName;

        @Field(() => Int)
        score!: Score;

        @Field(() => Boolean)
        flag!: Flag;

        @Field(() => GraphQLJSONObject)
        payload!: Payload;

        @Field(() => Date)
        createdAt!: Timestamp;

        @Field(() => String)
        provider!: OAuthProvider;

        @Field(() => Int)
        bit!: SortBit;

        @Field(() => [String], { nullable: "items" })
        maybeTexts!: MaybeText[];

        @Field(() => [String])
        aliasedElemTags!: UserName[];

        @Field(() => [GraphQLJSONObject])
        aliasedRecordItems!: Payload[];

        @Field(() => Status)
        inlineEnumUnion!: "ACTIVE" | "DISABLED";

        @Field(() => [Status])
        inlineEnumArray!: ("ACTIVE" | "DISABLED")[];

        @Field(() => String)
        templateLit!: \`v\${number}\`;

        @Field(() => Float)
        negativeLit!: -1;

        @Field(() => Boolean)
        boolLit!: true;

        @Field(() => PriorityPayloadScalar)
        inlinePayload!: { priority: Priority };

        @Field(() => GraphQLJSONObject)
        inlineIndexMap!: { [key: string]: unknown };

        @Field(() => JsonMapScalar)
        unknownIndex!: JsonMapB;

        @Field(() => RecursiveNodeScalar)
        recursiveNode!: RecursiveNodeB;
      }
    `,
  ],
  invalid: [
    // Whole-array custom scalar preserves non-list callback when fixing nullability
    {
      code: /* typescript */ `class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare const StringArrayScalar: GraphQLScalarType<string[]>;
@ObjectType()
class Thing {
  @Field(() => StringArrayScalar)
  values?: string[];
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare const StringArrayScalar: GraphQLScalarType<string[]>;
@ObjectType()
class Thing {
  @Field(() => StringArrayScalar, { nullable: true })
  values?: string[];
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Custom scalar wrapping a numeric enum must not match unconstrained number
    {
      code: /* typescript */ `class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
enum Priority {
  LOW = 0,
  HIGH = 1,
}
declare const PriorityScalar: GraphQLScalarType<Priority>;
@ObjectType()
class Task {
  @Field(() => PriorityScalar)
  score!: number;
}`,
      output: /* typescript */ `import { Field, Float } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
enum Priority {
  LOW = 0,
  HIGH = 1,
}
declare const PriorityScalar: GraphQLScalarType<Priority>;
@ObjectType()
class Task {
  @Field(() => Float)
  score!: number;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Alias-declared nullability should require { nullable: true } on matched scalar
    {
      code: /* typescript */ `class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare const CustomTextScalar: GraphQLScalarType<string>;
type MaybeText = string | null;
@ObjectType()
class Note {
  @Field(() => CustomTextScalar)
  text!: MaybeText;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare const CustomTextScalar: GraphQLScalarType<string>;
type MaybeText = string | null;
@ObjectType()
class Note {
  @Field(() => CustomTextScalar, { nullable: true })
  text!: MaybeText;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Nullable list items must require and autofix { nullable: "items" } / { nullable: "itemsAndList" }
    {
      code: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare const CustomStringScalar: GraphQLScalarType<string>;
type MaybeText = string | null;
type ReadonlyTags = readonly string[];
@ObjectType()
class ListItemNullability {
  @Field(() => [CustomStringScalar])
  values!: MaybeText[];

  @Field(() => [String])
  optionalItems?: (string | null)[];

  aliasedTags!: ReadonlyTags;
}`,
      output: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare const CustomStringScalar: GraphQLScalarType<string>;
type MaybeText = string | null;
type ReadonlyTags = readonly string[];
@ObjectType()
class ListItemNullability {
  @Field(() => [CustomStringScalar], { nullable: "items" })
  values!: MaybeText[];

  @Field(() => [String], { nullable: "itemsAndList" })
  optionalItems?: (string | null)[];

  @Field(() => [String])
  aliasedTags!: ReadonlyTags;
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "missingFieldDecorator" },
      ],
    },
    // Numeric enum inside tuple/set/record scalars and invalid nullable options are rejected
    {
      code: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
import { Opt, Ref } from "@mikro-orm/core";
import { GraphQLJSONObject } from "graphql-type-json";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
class User {}
enum Priority {
  LOW = 0,
  HIGH = 1,
}
declare const PriorityRecordScalar: GraphQLScalarType<Record<string, Priority>>;
declare const PriorityTupleScalar: GraphQLScalarType<[Priority, string]>;
declare const PrioritySetScalar: GraphQLScalarType<Set<Priority>>;
type TupleAlias = [number, string];
type SetAlias = Set<number>;
@ObjectType()
class TupleAndRecordCheck {
  @Field(() => PriorityRecordScalar)
  scores!: Record<string, number>;

  @Field(() => PriorityTupleScalar)
  pair!: TupleAlias;

  @Field(() => PrioritySetScalar)
  setVal!: SetAlias;

  @Field(() => String, { nullable: "bogus" as never })
  badNullable!: string;

  @Field(() => User)
  nestedOptRef!: Opt<Ref<User> | null>;
}`,
      output: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
import { Opt, Ref } from "@mikro-orm/core";
import { GraphQLJSONObject } from "graphql-type-json";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
class User {}
enum Priority {
  LOW = 0,
  HIGH = 1,
}
declare const PriorityRecordScalar: GraphQLScalarType<Record<string, Priority>>;
declare const PriorityTupleScalar: GraphQLScalarType<[Priority, string]>;
declare const PrioritySetScalar: GraphQLScalarType<Set<Priority>>;
type TupleAlias = [number, string];
type SetAlias = Set<number>;
@ObjectType()
class TupleAndRecordCheck {
  @Field(() => GraphQLJSONObject)
  scores!: Record<string, number>;

  @Field(() => PriorityTupleScalar)
  pair!: TupleAlias;

  @Field(() => PrioritySetScalar)
  setVal!: SetAlias;

  @Field(() => String)
  badNullable!: string;

  @Field(() => User, { nullable: true })
  nestedOptRef!: Opt<Ref<User> | null>;
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
    // Parenthesized sequence expression in semantic callback preserves grouping when fixing nullability
    {
      code: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare function trackUse(): void;
declare const CustomStringScalar: GraphQLScalarType<string>;
@ObjectType()
class GroupedCallback {
  @Field(() => (trackUse(), CustomStringScalar))
  text?: string;
}`,
      output: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
declare function trackUse(): void;
declare const CustomStringScalar: GraphQLScalarType<string>;
@ObjectType()
class GroupedCallback {
  @Field(() => (trackUse(), CustomStringScalar), { nullable: true })
  text?: string;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
  ],
});
