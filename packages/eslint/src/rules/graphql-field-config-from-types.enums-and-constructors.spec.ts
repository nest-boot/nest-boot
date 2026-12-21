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
      interface DynamicEnumType { readonly [brand]: unknown }
      declare const brand: unique symbol;
      declare const role: DynamicEnumType;
      class GraphQLEnumType {}
      const orderField = new GraphQLEnumType();
      @InputType()
      class Order {
        @Field(() => orderField)
        field!: string;
        @Field(() => [role])
        roles!: string[];
      }
    `,
    // Dynamic enum map (Record<string, string>) matches string and string[]
    /* typescript */ `
      const UserRole: Record<string, string> = { ADMIN: "admin", USER: "user" };
      @ObjectType()
      class User {
        @Field(() => [UserRole])
        roles!: string[];
      }
    `,
    // TypeScript enum matches an identical string literal union type alias
    /* typescript */ `
      enum Status {
        ACTIVE = "ACTIVE",
        DISABLED = "DISABLED",
      }
      type StatusValue = "ACTIVE" | "DISABLED";
      @ObjectType()
      class Member {
        @Field(() => Status)
        status!: StatusValue;
      }
    `,
    // Const enum object literal matches an identical string literal union
    /* typescript */ `
      const Status = {
        ACTIVE: "ACTIVE",
        DISABLED: "DISABLED",
      } as const;
      type StatusValue = "ACTIVE" | "DISABLED";
      @ObjectType()
      class Member {
        @Field(() => Status)
        status!: StatusValue;
      }
    `,
    // Runtime constructor (Type<T>) and EntityClass<T> match interface / generic property types
    /* typescript */ `
      interface Type<T = unknown> extends Function {
        new (...args: unknown[]): T;
      }
      type EntityClass<T = unknown> = Function & { prototype: T };
      interface EdgeInterface<T> {
        node: T;
      }
      function createConnection<Entity extends object>(
        entityClass: EntityClass<Entity>,
        EdgeClass: Type<EdgeInterface<Entity>>,
      ) {
        @ObjectType()
        class Edge {
          @Field(() => entityClass)
          node!: Entity;
        }
        @ObjectType()
        class Connection {
          @Field(() => [EdgeClass])
          edges!: EdgeInterface<Entity>[];
        }
        return { Edge, Connection };
      }
    `,
    // Generic mapped enum record matches its mapped value type
    /* typescript */ `
      type OrderFieldValue<T> = Extract<keyof T, string>;
      type OrderFieldType<T> = Record<string & keyof T, OrderFieldValue<T>>;
      function createOrder<Entity extends object>(
        OrderField: OrderFieldType<Entity>,
      ) {
        @InputType()
        class Order {
          @Field(() => OrderField as object)
          field!: OrderFieldValue<Entity>;
        }
        return Order;
      }
    `,
  ],
  invalid: [
    // Nullability mismatch preserves valid dynamic enum expression
    {
      code: /* typescript */ `const UserRole: Record<string, string> = {};
@ObjectType()
class User {
  @Field(() => [UserRole])
  roles?: string[];
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
const UserRole: Record<string, string> = {};
@ObjectType()
class User {
  @Field(() => [UserRole], { nullable: true })
  roles?: string[];
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Enum whose literal values do not match the union type must report without emitting an uncompilable type-alias value
    {
      code: /* typescript */ `enum Status {
  ACTIVE = "ACTIVE",
  DISABLED = "DISABLED",
}
type PartialStatus = "ACTIVE";
@ObjectType()
class Member {
  @Field(() => Status)
  status!: PartialStatus;
}`,
      output: null,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Mapped enum record for a different type parameter must not match
    {
      code: /* typescript */ `type OrderFieldValue<T> = Extract<keyof T, string>;
type OrderFieldType<T> = Record<string & keyof T, OrderFieldValue<T>>;
function createOrder<A extends object, B extends object>(
  OrderField: OrderFieldType<A>,
) {
  @InputType()
  class Order {
    @Field(() => OrderField as object)
    field!: OrderFieldValue<B>;
  }
  return Order;
}`,
      output: null,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Numeric enum map does not match string property
    {
      code: /* typescript */ `const NumericMap: Record<string, number> = {};
@ObjectType()
class Thing {
  @Field(() => NumericMap)
  label!: string;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
const NumericMap: Record<string, number> = {};
@ObjectType()
class Thing {
  @Field(() => String)
  label!: string;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Distinct empty classes must not be conflated structurally
    {
      code: /* typescript */ `class First {}
class Second {}
@ObjectType()
class Holder {
  @Field(() => Second)
  first!: First;
}`,
      output: /* typescript */ `import { Field } from "@nest-boot/graphql";
class First {}
class Second {}
@ObjectType()
class Holder {
  @Field(() => First)
  first!: First;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Built-in Number constructor is still rejected in favor of Float/Int
    {
      code: /* typescript */ `@ObjectType()
class Metrics {
  @Field(() => Number)
  score!: number;
}`,
      output: /* typescript */ `import { Field, Float } from "@nest-boot/graphql";
@ObjectType()
class Metrics {
  @Field(() => Float)
  score!: number;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Finite numeric TypeScript enum must not match unconstrained number
    {
      code: /* typescript */ `enum Priority {
  LOW = 0,
  HIGH = 1,
}
@ObjectType()
class Task {
  @Field(() => Priority)
  priority!: number;
}`,
      output: /* typescript */ `import { Field, Float } from "@nest-boot/graphql";
enum Priority {
  LOW = 0,
  HIGH = 1,
}
@ObjectType()
class Task {
  @Field(() => Float)
  priority!: number;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Inline object literal inside @Field callback is rejected (no stable enum identity)
    {
      code: /* typescript */ `type State = "ready";
@ObjectType()
class Job {
  @Field(() => ({ READY: "ready" } as const))
  state!: State;
}`,
      output: null,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Record<string, string> enum map must not override ID mapping on *Id fields
    {
      code: /* typescript */ `const Roles: Record<string, string> = { ADMIN: "admin" };
@ObjectType()
class Membership {
  @Field(() => Roles)
  userId!: string;
}`,
      output: /* typescript */ `import { Field, ID } from "@nest-boot/graphql";
const Roles: Record<string, string> = { ADMIN: "admin" };
@ObjectType()
class Membership {
  @Field(() => ID)
  userId!: string;
}`,
      errors: [{ messageId: "alignFieldDecoratorWithTsType" }],
    },
    // Missing @Field on a type-only interface reports without invalid runtime autofix
    {
      code: /* typescript */ `interface ProfileDto {
  bio: string;
}
@ObjectType()
class Account {
  profile!: ProfileDto;
}`,
      output: null,
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Missing @Field on a type-only imported runtime class promotes the import before adding @Field
    {
      code: /* typescript */ `import { ObjectType } from "@nest-boot/graphql";
import { type PublishedEntity } from "./test/fixtures/published-entity.js";
@ObjectType()
class Account {
  entity!: PublishedEntity;
}`,
      output: [
        /* typescript */ `import { ObjectType } from "@nest-boot/graphql";
import { PublishedEntity } from "./test/fixtures/published-entity.js";
@ObjectType()
class Account {
  entity!: PublishedEntity;
}`,
        /* typescript */ `import { ObjectType, Field } from "@nest-boot/graphql";
import { PublishedEntity } from "./test/fixtures/published-entity.js";
@ObjectType()
class Account {
  @Field(() => PublishedEntity)
  entity!: PublishedEntity;
}`,
      ],
      errors: [{ messageId: "missingFieldDecorator" }],
    },
    // Non-enum values (Date, primitive, empty object, non-literal object, computed enum, wrong literal set) are rejected
    {
      code: /* typescript */ `import { Field, Float, ObjectType } from "@nest-boot/graphql";
declare function compute(): number;
enum ComputedEnum {
  A = compute(),
}
const BuiltinDate = new Date();
const PrimitiveVal = 42;
const EmptyObj = {};
const PlainArray = ["a"];
const NonLiteralObj = { A: "a" };
const DisjointEnum = { OTHER: "other" } as const;
const SomeFn = (() => undefined) as (() => void) & { tag: string };
type ExpectedState = "ready";
type WideUnion = "ready" | number;
@ObjectType()
class BadEnums {
  @Field(() => ComputedEnum)
  computed!: ExpectedState;

  @Field(() => BuiltinDate)
  dateVal!: string;

  @Field(() => PrimitiveVal)
  primVal!: string;

  @Field(() => EmptyObj)
  emptyVal!: string;

  @Field(() => PlainArray)
  arrayVal!: string;

  @Field(() => SomeFn)
  fnVal!: string;

  @Field(() => NonLiteralObj)
  nonLitVal!: ExpectedState;

  @Field(() => DisjointEnum)
  disjointVal!: ExpectedState;

  @Field(() => DisjointEnum)
  wideVal!: WideUnion;

  @Field(() => String)
  wrongBuiltin!: number;

  @Field(() => UnresolvedRef)
  unknownVal!: string;
}`,
      output: /* typescript */ `import { Field, Float, ObjectType } from "@nest-boot/graphql";
declare function compute(): number;
enum ComputedEnum {
  A = compute(),
}
const BuiltinDate = new Date();
const PrimitiveVal = 42;
const EmptyObj = {};
const PlainArray = ["a"];
const NonLiteralObj = { A: "a" };
const DisjointEnum = { OTHER: "other" } as const;
const SomeFn = (() => undefined) as (() => void) & { tag: string };
type ExpectedState = "ready";
type WideUnion = "ready" | number;
@ObjectType()
class BadEnums {
  @Field(() => ComputedEnum)
  computed!: ExpectedState;

  @Field(() => String)
  dateVal!: string;

  @Field(() => String)
  primVal!: string;

  @Field(() => String)
  emptyVal!: string;

  @Field(() => String)
  arrayVal!: string;

  @Field(() => String)
  fnVal!: string;

  @Field(() => NonLiteralObj)
  nonLitVal!: ExpectedState;

  @Field(() => DisjointEnum)
  disjointVal!: ExpectedState;

  @Field(() => DisjointEnum)
  wideVal!: WideUnion;

  @Field(() => Float)
  wrongBuiltin!: number;

  @Field(() => String)
  unknownVal!: string;
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
    // Ambient built-in Object constructor and cross-enum numeric member unions are rejected
    {
      code: /* typescript */ `import { Field, Float, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
enum Alpha {
  X = 0,
}
enum Beta {
  Y = 1,
}
type CrossEnum = Alpha.X | Beta.Y;
declare const CrossScalar: GraphQLScalarType<CrossEnum>;
declare const AlphaArrayScalar: GraphQLScalarType<Alpha[]>;
@ObjectType()
class BuiltinAndCrossEnum {
  @Field(() => Object)
  payload!: Record<string, unknown>;

  @Field(() => CrossScalar)
  rank!: number;

  @Field(() => AlphaArrayScalar)
  ranks!: number[];
}`,
      output: /* typescript */ `import { Field, Float, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
enum Alpha {
  X = 0,
}
enum Beta {
  Y = 1,
}
type CrossEnum = Alpha.X | Beta.Y;
declare const CrossScalar: GraphQLScalarType<CrossEnum>;
declare const AlphaArrayScalar: GraphQLScalarType<Alpha[]>;
@ObjectType()
class BuiltinAndCrossEnum {
  @Field(() => GraphQLJSONObject)
  payload!: Record<string, unknown>;

  @Field(() => Float)
  rank!: number;

  @Field(() => [Float])
  ranks!: number[];
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
    // Non-matching mapped record aliases (non-primitive value, non-Record alias, mismatched alias target) are rejected
    {
      code: /* typescript */ `type NonPrimitiveMap<T> = Record<string & keyof T, { nested: T }>;
type OtherMapped<T> = { [K in keyof T]: string };
type AlphaValue<T> = Extract<keyof T, string>;
type BetaValue<T> = Extract<keyof T, string>;
type AlphaMap<T> = Record<string & keyof T, AlphaValue<T>>;
function createBad<T extends object>(
  bad1: NonPrimitiveMap<T>,
  bad2: OtherMapped<T>,
  bad3: AlphaMap<T>,
) {
  @InputType()
  class Bad {
    @Field(() => bad1 as object)
    f1!: AlphaValue<T>;

    @Field(() => bad2 as object)
    f2!: AlphaValue<T>;

    @Field(() => bad3 as object)
    f3!: BetaValue<T>;
  }
  return Bad;
}`,
      output: null,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
    // Aliased/member built-in constructors and nested object/union/index/intersection numeric enum mismatches are rejected
    {
      code: /* typescript */ `import { Field, Float, Int, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
enum Priority {
  LOW = 0,
  HIGH = 1,
}
const NativeObject = Object;
const NativeNumber = Number;
type OAuthProvider = "google" | "github";
type SortBit = 0 | 1;
type UserName = string;
interface BaseMeta {
  tag: string;
}
declare const PriorityObjScalar: GraphQLScalarType<{ priority: Priority }>;
declare const OptionalPriorityObjScalar: GraphQLScalarType<{
  priority?: Priority;
}>;
declare const UnionPriorityScalar: GraphQLScalarType<string | Priority>;
declare const UnionObjPriorityScalar: GraphQLScalarType<
  string | { priority: Priority }
>;
declare const NumIndexPriorityScalar: GraphQLScalarType<{
  [index: number]: Priority;
}>;
declare const IntersectedPriorityScalar: GraphQLScalarType<
  BaseMeta & { priority: Priority }
>;
@ObjectType()
class DeepTypeMismatches {
  @Field(() => globalThis.Object)
  globalObj!: Record<string, unknown>;

  @Field(() => NativeObject)
  aliasedObj!: Record<string, unknown>;

  @Field(() => NativeNumber)
  aliasedNum!: number;

  @Field(() => String)
  provider?: OAuthProvider;

  @Field(() => Int)
  bit?: SortBit;

  missingAlias!: UserName;

  inlineIndexMissing!: { [key: string]: unknown };

  @Field(() => PriorityObjScalar)
  badInlineObj!: { priority: number };

  @Field(() => OptionalPriorityObjScalar)
  badOptionalPropObj!: { priority?: number };

  @Field(() => UnionPriorityScalar)
  badUnion!: string | number;

  @Field(() => UnionObjPriorityScalar)
  badUnionObj!: string | { priority: number };

  @Field(() => NumIndexPriorityScalar)
  badNumIndex!: { [index: number]: number };

  @Field(() => IntersectedPriorityScalar)
  badIntersection!: BaseMeta & { priority: number };
}`,
      output: /* typescript */ `import { Field, Float, Int, ObjectType } from "@nest-boot/graphql";
import { GraphQLJSONObject } from "graphql-type-json";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
enum Priority {
  LOW = 0,
  HIGH = 1,
}
const NativeObject = Object;
const NativeNumber = Number;
type OAuthProvider = "google" | "github";
type SortBit = 0 | 1;
type UserName = string;
interface BaseMeta {
  tag: string;
}
declare const PriorityObjScalar: GraphQLScalarType<{ priority: Priority }>;
declare const OptionalPriorityObjScalar: GraphQLScalarType<{
  priority?: Priority;
}>;
declare const UnionPriorityScalar: GraphQLScalarType<string | Priority>;
declare const UnionObjPriorityScalar: GraphQLScalarType<
  string | { priority: Priority }
>;
declare const NumIndexPriorityScalar: GraphQLScalarType<{
  [index: number]: Priority;
}>;
declare const IntersectedPriorityScalar: GraphQLScalarType<
  BaseMeta & { priority: Priority }
>;
@ObjectType()
class DeepTypeMismatches {
  @Field(() => GraphQLJSONObject)
  globalObj!: Record<string, unknown>;

  @Field(() => GraphQLJSONObject)
  aliasedObj!: Record<string, unknown>;

  @Field(() => Float)
  aliasedNum!: number;

  @Field(() => String, { nullable: true })
  provider?: OAuthProvider;

  @Field(() => Int, { nullable: true })
  bit?: SortBit;

  @Field(() => String)
  missingAlias!: UserName;

  @Field(() => GraphQLJSONObject)
  inlineIndexMissing!: { [key: string]: unknown };

  @Field(() => PriorityObjScalar)
  badInlineObj!: { priority: number };

  @Field(() => OptionalPriorityObjScalar)
  badOptionalPropObj!: { priority?: number };

  @Field(() => UnionPriorityScalar)
  badUnion!: string | number;

  @Field(() => UnionObjPriorityScalar)
  badUnionObj!: string | { priority: number };

  @Field(() => NumIndexPriorityScalar)
  badNumIndex!: { [index: number]: number };

  @Field(() => IntersectedPriorityScalar)
  badIntersection!: BaseMeta & { priority: number };
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "missingFieldDecorator" },
        { messageId: "missingFieldDecorator" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
    // Supports createUnionType / custom union scalars for heterogeneous unions while rejecting mismatched unions
    {
      code: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
class Book {
  title!: string;
}
class Author {
  name!: string;
}
class Other {
  id!: string;
}
declare const SearchResultUnion: Book | Author;
declare const MixedLiteralScalar: GraphQLScalarType<true | "pending">;
@ObjectType()
class SearchResponse {
  @Field(() => SearchResultUnion)
  exactUnion!: Book | Author;

  @Field(() => SearchResultUnion)
  nullableUnion?: Book | Author;

  @Field(() => MixedLiteralScalar)
  nullableMixed?: true | "pending";

  @Field(() => SearchResultUnion)
  wrongUnion!: Book | Other;
}`,
      output: /* typescript */ `import { Field, ObjectType } from "@nest-boot/graphql";
class GraphQLScalarType<TInternal = unknown, TExternal = TInternal> {
  readonly _internal?: TInternal;
  readonly _external?: TExternal;
}
class Book {
  title!: string;
}
class Author {
  name!: string;
}
class Other {
  id!: string;
}
declare const SearchResultUnion: Book | Author;
declare const MixedLiteralScalar: GraphQLScalarType<true | "pending">;
@ObjectType()
class SearchResponse {
  @Field(() => SearchResultUnion)
  exactUnion!: Book | Author;

  @Field(() => SearchResultUnion, { nullable: true })
  nullableUnion?: Book | Author;

  @Field(() => MixedLiteralScalar, { nullable: true })
  nullableMixed?: true | "pending";

  @Field(() => SearchResultUnion)
  wrongUnion!: Book | Other;
}`,
      errors: [
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
        { messageId: "alignFieldDecoratorWithTsType" },
      ],
    },
  ],
});
