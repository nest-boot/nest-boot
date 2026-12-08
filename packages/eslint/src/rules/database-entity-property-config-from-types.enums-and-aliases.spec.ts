import path from "node:path";

import { RuleTester } from "@typescript-eslint/rule-tester";

import rule from "./database-entity-property-config-from-types.js";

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

ruleTester.run("database-entity-property-config-from-types", rule, {
  valid: [
    // Preserves @Enum decorators with spread options without false-positive array/nullable rewrites
    /* typescript */ `
      import { Entity, Enum } from "@mikro-orm/decorators/legacy";

      enum Role {
        ADMIN = "admin",
        USER = "user",
      }
      const sharedEnumOptions = { array: true, nativeEnumName: "role_enum" };

      @Entity()
      class SpreadEnumEntity {
        @Enum({ ...sharedEnumOptions, items: () => Role })
        roles!: Role[];
      }
    `,
    // Explicit JSON storage and numeric ArrayType converters are valid for readonly/mutable arrays
    /* typescript */ `
      import { ArrayType, t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class Metrics {
        @Property({ type: t.json })
        samples!: readonly number[];

        @Property({ type: new ArrayType(Number) })
        scores!: number[];
      }
    `,
    // Nullability inside a type alias is preserved on JSON-backed properties
    /* typescript */ `
      import { t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      type NullableProgress = string | number | null;

      @Entity()
      class Job {
        @Property({ type: t.json, nullable: true })
        progress!: NullableProgress;
      }
    `,
    // Resolved type aliases (unions, primitives, recursive JSON objects/tuples, interfaces) infer matching column types
    /* typescript */ `
      import { BooleanType, DateTimeType, ArrayType, t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      type StatusLiteral = "open" | "closed";
      type LevelLiteral = 1 | 2;
      type FlagUnion = true | false;
      type AlwaysTrue = true;
      type BigIntUnion = 1n | 2n;
      type NameAlias = string;
      type ScoreAlias = number;
      type ActiveAlias = boolean;
      type CursorAlias = bigint;
      type JsonValue = string | number | JsonValue[] | { [key: string]: JsonValue };
      type TupleUnion = string | [number, string];
      interface Metadata {
        tag?: string;
        counts: Record<string, number>;
      }
      type MetaOrString = string | Metadata;
      declare function parseUnknown(value: string): unknown;

      @Entity()
      class ResolvedTypes {
        @Property({ type: t.string })
        status!: StatusLiteral;

        @Property({ type: t.integer })
        level!: LevelLiteral;

        @Property({ type: BooleanType })
        flag!: FlagUnion;

        @Property({ type: t.boolean })
        alwaysTrue!: AlwaysTrue;

        @Property({ type: t.bigint })
        bigUnion!: BigIntUnion;

        @Property({ type: t.string })
        name!: NameAlias;

        @Property({ type: t.float })
        score!: ScoreAlias;

        @Property({ type: t.boolean })
        active!: ActiveAlias;

        @Property({ type: t.bigint })
        cursor!: CursorAlias;

        @Property({ type: DateTimeType })
        createdAt!: Date;

        @Property({ type: t.json })
        json!: JsonValue;

        @Property({ type: t.json })
        tuple!: TupleUnion;

        @Property({ type: t.json })
        metadata!: Metadata;

        @Property({ type: t.json })
        metaOrString!: MetaOrString;

        @Property({ type: ArrayType })
        bareArray!: string[];

        @Property({ type: new ArrayType(String) })
        labels!: string[];

        @Property({ type: new ArrayType(dynamicConverter) })
        dynamicNumbers!: number[];

        @Property({ type: new ArrayType(parseUnknown) })
        unknownNumbers!: number[];

        @Property({ type: new ArrayType((value): 0 | 1 => (value === "1" ? 1 : 0)) })
        bitFlags!: number[];
      }
    `,
    // ReadonlyArray and Array type aliases map consistently to array/vector/json column types
    /* typescript */ `
      import { ArrayType, t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      enum Status {
        OPEN = "open",
        CLOSED = "closed",
      }
      type ReadonlyTags = readonly string[];
      type LiteralTags = readonly ("a" | "b")[];
      type BitVector = readonly (0 | 1)[];
      type StatusList = Status[];
      type StatusAlias = Status;
      type ReadonlyVector = readonly number[];
      type ReadonlyFlags = readonly boolean[];
      type ReadonlyBigIds = readonly bigint[];
      const vectorTypes = { VectorType: class {} };

      @Entity()
      class Tagged {
        @Property({ type: t.array })
        tags!: ReadonlyTags;

        @Property({ type: t.array })
        literalTags!: LiteralTags;

        @Property({ type: new vectorTypes.VectorType(3) })
        bits!: BitVector;

        @Property({ type: t.array })
        statuses!: StatusList;

        @Property({ type: t.string })
        statusAlias!: StatusAlias;

        @Property({ type: t.json })
        jsonTags!: ReadonlyTags;

        @Property({ type: new VectorType(3) })
        embedding!: ReadonlyVector;

        @Property({ type: t.json })
        flags!: ReadonlyFlags;

        @Property({ type: new ArrayType(BigInt) })
        bigIds!: ReadonlyBigIds;
      }
    `,
    // Arrays of aliased element types, inline literals, inline object/tuple types, and @Enum({ array: true })
    /* typescript */ `
      import { ArrayType, Type, t } from "@mikro-orm/core";
      import { Entity, Enum, Property } from "@mikro-orm/decorators/legacy";

      enum Role {
        ADMIN = "admin",
        USER = "user",
      }
      type Tag = string;
      type Score = number;
      type Flag = boolean;
      type BigId = bigint;
      class BadTupleType extends Type<[number, bigint], string> {}

      @Entity()
      class ElementAliasesAndLiterals {
        @Property({ type: t.array })
        readonlyAliasedTags!: readonly Tag[];

        @Property({ type: new VectorType(3) })
        readonlyAliasedScores!: readonly Score[];

        @Property({ type: t.json })
        readonlyAliasedFlags!: readonly Flag[];

        @Property({ type: new ArrayType(BigInt) })
        readonlyAliasedBigIds!: readonly BigId[];

        @Property({ type: t.array })
        boxedStrings!: String[];

        @Property({ type: t.array })
        boxedNumbers!: Number[];

        @Property({ type: t.json })
        boxedBooleans!: Boolean[];

        @Property({ type: new ArrayType(BigInt) })
        boxedBigInts!: BigInt[];

        @Property({ type: t.array })
        inlineLiteralArray!: readonly ("a" | "b")[];

        @Property({ type: t.json })
        nullableElementArray!: (string | null)[];

        @Property({ type: t.string })
        inlineStringUnion!: "open" | "closed";

        @Property({ type: t.string })
        inlineTemplate!: \`k_\${string}\`;

        @Property({ type: t.integer })
        inlineNegativeLiteral!: -1 | 1;

        @Property({ type: t.boolean })
        inlineBooleanLiteral!: true;

        @Property({ type: t.bigint })
        inlineBigIntLiteral!: 1n | 2n;

        @Property({ type: t.json })
        inlineObject!: { count: number };

        @Property({ type: t.json })
        inlineTuple!: [number, string];

        @Property({ type: BadTupleType })
        nonJsonInlineTuple!: [number, bigint];

        @Enum({ items: () => Role, array: true })
        roles!: Role[];
      }
    `,
    // Non-JSON tuples, functions, and objects with bigint/Date properties are skipped for custom Types
    /* typescript */ `
      import { Type } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      type BadTuple = string | [number, bigint];
      type BadFn = string | (() => void);
      type BadCallableObj = string | ((() => void) & { tag: string });
      type BadObj = string | { id: bigint };
      type BadIndexObj = string | Record<string, bigint>;
      type BadNumIndexObj = string | { [index: number]: Date };
      class CustomType extends Type<unknown, string> {}

      @Entity()
      class NonJsonUnions {
        @Property({ type: CustomType })
        badTuple!: BadTuple;

        @Property({ type: CustomType })
        badFn!: BadFn;

        @Property({ type: CustomType })
        badCallableObj!: BadCallableObj;

        @Property({ type: CustomType })
        badObj!: BadObj;

        @Property({ type: CustomType })
        badIndexObj!: BadIndexObj;

        @Property({ type: CustomType })
        badNumIndexObj!: BadNumIndexObj;
      }
    `,
    // GraphQLJSONObject identifier maps to JSON
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.json })
        payload!: GraphQLJSONObject;
      }
    `,
    // Custom type arrays use t.json
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      class Profile {}

      @Entity()
      class User {
        @Property({ type: t.json })
        profiles!: Profile[];
      }
    `,
  ],
  invalid: [
    // Enum type should use @Enum decorator
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        enum Role {
          Admin,
          User
        }

        @Entity()
        class User {
          @Property()
          role!: Role;
        }
      `,
      output: /* typescript */ `
        import { Entity, Property, Enum } from "@mikro-orm/decorators/legacy";

        enum Role {
          Admin,
          User
        }

        @Entity()
        class User {
          @Enum({ items: () => Role })
          role!: Role;
        }
      `,
      errors: [{ messageId: "useEnumDecorator" }],
    },
    // @Enum nullable configuration mismatch
    {
      code: /* typescript */ `
        import { Entity, Enum } from "@mikro-orm/decorators/legacy";

        enum Role {
          Admin,
          User
        }

        @Entity()
        class User {
          @Enum({ items: () => Role })
          role?: Role;
        }
      `,
      output: /* typescript */ `
        import { Entity, Enum } from "@mikro-orm/decorators/legacy";

        enum Role {
          Admin,
          User
        }

        @Entity()
        class User {
          @Enum({ items: () => Role, nullable: true })
          role?: Role;
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Enum types without decorators should add @Enum
    {
      code: /* typescript */ `import { Entity } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  role!: Role;
}`,
      output: /* typescript */ `import { Entity, Enum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @Enum({ items: () => Role })
  role!: Role;
}`,
      errors: [{ messageId: "useEnumDecorator" }],
    },
    // Reuse existing Enum aliases in generated code
    {
      code: /* typescript */ `import { Entity, Enum as MikroEnum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  role!: Role;
}`,
      output: /* typescript */ `import { Entity, Enum as MikroEnum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @MikroEnum({ items: () => Role })
  role!: Role;
}`,
      errors: [{ messageId: "useEnumDecorator" }],
    },
    // Enum imports should be value imports even when @mikro-orm/core is type-only
    {
      code: /* typescript */ `import type { Ref } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  role!: Role;
}`,
      output: /* typescript */ `import type { Ref } from "@mikro-orm/core";
import { Entity, Enum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @Enum({ items: () => Role })
  role!: Role;
}`,
      errors: [{ messageId: "useEnumDecorator" }],
    },
    // Empty @Enum() should be rebuilt when nullable configuration is wrong
    {
      code: /* typescript */ `import { Entity, Enum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @Enum()
  role?: Role;
}`,
      output: /* typescript */ `import { Entity, Enum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @Enum({ items: () => Role, nullable: true })
  role?: Role;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Non-object @Enum arguments should be rebuilt
    {
      code: /* typescript */ `import { Entity, Enum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @Enum(() => Role)
  role?: Role;
}`,
      output: /* typescript */ `import { Entity, Enum } from "@mikro-orm/decorators/legacy";
enum Role {
  Admin,
  User
}
@Entity()
class User {
  @Enum({ items: () => Role, nullable: true })
  role?: Role;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Non-object @Property arguments should be replaced with object config
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property(() => String)
  name!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  name!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Readonly element aliases, enum arrays, and inline literal/object types autofix cleanly
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Enum, Property } from "@mikro-orm/decorators/legacy";
enum Role {
  ADMIN = "admin",
  USER = "user",
}
type Tag = string;
@Entity()
class ElementAliasFixes {
  @Property({ type: t.string })
  tags!: readonly Tag[];

  @Enum({ items: () => Role, nativeEnumName: "role_enum" })
  roles?: Role[];

  missingEnumArray!: Role[];

  @Property({ type: t.float })
  status!: "open" | "closed";

  @Property({ type: t.string })
  meta!: { count: number };
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Enum, Property } from "@mikro-orm/decorators/legacy";
enum Role {
  ADMIN = "admin",
  USER = "user",
}
type Tag = string;
@Entity()
class ElementAliasFixes {
  @Property({ type: t.array })
  tags!: readonly Tag[];

  @Enum({ items: () => Role, array: true, nativeEnumName: "role_enum", nullable: true })
  roles?: Role[];

  @Enum({ items: () => Role, array: true })
  missingEnumArray!: Role[];

  @Property({ type: t.string })
  status!: "open" | "closed";

  @Property({ type: t.json })
  meta!: { count: number };
}`,
      errors: [
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "useEnumDecorator" },
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Promotes type-only imports and preserves aliased decorators
    {
      code: /* typescript */ `import type { t } from "@mikro-orm/core";
import { Entity, type Property as Column } from "@mikro-orm/decorators/legacy";
@Entity()
class Item {
  @Column({ type: t.string })
  title!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
@Entity()
class Item {
  @Column({ type: t.string })
  title!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
@Entity()
class Item {
  enabled = true;
}`,
      output: [
        /* typescript */ `import { t, Opt } from "@mikro-orm/core";
import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
@Entity()
class Item {
  enabled: Opt<boolean> = true;
}`,
        /* typescript */ `import { t, Opt } from "@mikro-orm/core";
import { Entity, Property as Column } from "@mikro-orm/decorators/legacy";
@Entity()
class Item {
  @Column({ type: t.boolean })
  enabled: Opt<boolean> = true;
}`,
      ],
      errors: [
        { messageId: "useOptTypeForInitializedProperty" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Preserves computed/quoted/method options, hidden on @Enum conversion, BigIntType runtimeType, and const enum
    {
      code: /* typescript */ `import { BigIntType, t } from "@mikro-orm/core";
import { Entity, Enum, Property } from "@mikro-orm/decorators/legacy";
const enum ConstStatus {
  OPEN = "open",
  CLOSED = "closed",
}
enum LocalRole {
  ADMIN = "admin",
  USER = "user",
}
@Entity()
class DecoratorPreservation {
  @Property({ type: t.json, ["hidden"]: true, "custom-opt": true, serializer(v: unknown) { return v; } })
  settings?: { token: string };

  @Property({ type: t.array, hidden: true })
  roles!: readonly LocalRole[];

  @Property({ type: new BigIntType("bigint"), runtimeType: "string" })
  cursor!: bigint;

  status!: ConstStatus;

  @Property({ type: "number[]" })
  scores?: readonly number[];
}`,
      output: /* typescript */ `import { BigIntType, t } from "@mikro-orm/core";
import { Entity, Enum, Property } from "@mikro-orm/decorators/legacy";
const enum ConstStatus {
  OPEN = "open",
  CLOSED = "closed",
}
enum LocalRole {
  ADMIN = "admin",
  USER = "user",
}
@Entity()
class DecoratorPreservation {
  @Property({ type: t.json, ["hidden"]: true, "custom-opt": true, serializer(v: unknown) { return v; }, nullable: true })
  settings?: { token: string };

  @Enum({ items: () => LocalRole, array: true, hidden: true })
  roles!: readonly LocalRole[];

  @Property({ type: t.bigint, runtimeType: "string" })
  cursor!: bigint;

  @Property({ type: t.string })
  status!: ConstStatus;

  @Property({ type: "number[]", nullable: true })
  scores?: readonly number[];
}`,
      errors: [
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "useEnumDecorator" },
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Promotes type-only enum imports when generating @Enum({ items: () => ... })
    {
      code: /* typescript */ `import type { IsolationLevel } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
@Entity()
class TxConfig {
  levels!: readonly IsolationLevel[];
}`,
      output: /* typescript */ `import { IsolationLevel } from "@mikro-orm/core";
import { Entity, Enum } from "@mikro-orm/decorators/legacy";
@Entity()
class TxConfig {
  @Enum({ items: () => IsolationLevel, array: true })
  levels!: readonly IsolationLevel[];
}`,
      errors: [{ messageId: "useEnumDecorator" }],
    },
  ],
});
