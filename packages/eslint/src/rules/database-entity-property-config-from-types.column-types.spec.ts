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
    // Decimal and BigInt string storage are valid string configurations
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: new BigIntType('string') })
        externalId!: string;
      }
    `,
    // Instantiated t.bigint("string") and t.decimal("string") are valid string configurations
    /* typescript */ `
      import { t } from "@mikro-orm/core";
      import { Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class ApiKey {
        @PrimaryKey({ type: new t.bigint("string"), autoincrement: true })
        id!: string;

        @Property({ type: new t.decimal("string") })
        amount!: string;
      }
    `,
    // Native bigint properties accept t.bigint and BigIntType("bigint")
    /* typescript */ `
      import { BigIntType, t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class EventCursor {
        @Property({ type: new BigIntType("bigint"), default: 0 })
        lastEventMs!: bigint;

        @Property({ type: new t.bigint("bigint") })
        lastEventSeq!: bigint;

        @Property({ type: t.bigint })
        counter!: bigint;
      }
    `,
    // Heterogeneous union type aliases use t.json storage
    /* typescript */ `
      import { t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      type JobProgress = string | boolean | number | object;

      @Entity()
      class Job {
        @Property({ type: t.json, nullable: true })
        progress!: JobProgress | null;
      }
    `,
    // Custom class DTOs may explicitly opt into JSON storage
    /* typescript */ `
      import { t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      class Profile {}

      @Entity()
      class User {
        @Property({ type: t.json })
        profile!: Profile;
      }
    `,
    // Integer width variants and instantiated t.bigint("number") / t.decimal("number") are valid number configurations
    /* typescript */ `
      import { t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class Stats {
        @Property({ type: t.smallint })
        rank!: number;

        @Property({ type: new t.bigint("number") })
        total!: number;

        @Property({ type: new t.decimal("number") })
        ratio!: number;
      }
    `,
    // Constant and dynamic constructor modes are resolved via the type checker or preserved
    /* typescript */ `
      import { BigIntType, DecimalType } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      const STRING_MODE = "string";
      declare const dynamicMode: "string" | "number";

      @Entity()
      class Ledger {
        @Property({ type: new BigIntType(STRING_MODE) })
        externalId!: string;

        @Property({ type: new DecimalType(dynamicMode) })
        amount!: number;
      }
    `,
    // DateType and TimeType hydrate to strings in MikroORM
    /* typescript */ `
      import { DateType, TimeType } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class Schedule {
        @Property({ type: new DateType() })
        day!: string;

        @Property({ type: new TimeType() })
        startTime!: string;
      }
    `,
    // Unions with non-JSON-serializable members and bigint[] are skipped so custom Types are preserved
    /* typescript */ `
      import { ArrayType, Type } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      type MixedValue = string | bigint;
      type BigIntArrayUnion = string | bigint[];
      type DateUnion = boolean | Date;
      class MixedValueType extends Type<MixedValue, string> {}
      class BigIntArrayUnionType extends Type<BigIntArrayUnion, string> {}
      class DateUnionType extends Type<DateUnion, string> {}

      @Entity()
      class Custom {
        @Property({ type: MixedValueType })
        mixed!: MixedValue;

        @Property({ type: BigIntArrayUnionType })
        payload!: BigIntArrayUnion;

        @Property({ type: DateUnionType })
        dated!: DateUnion;

        @Property({ type: new ArrayType(BigInt) })
        ids!: bigint[];
      }
    `,
    // DecimalType honors runtimeType: "number" or reflection metadata when constructor mode is omitted
    /* typescript */ `
      import { DecimalType } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class Invoice {
        @Property({ type: new DecimalType(), runtimeType: "number" })
        amount!: number;

        @Property({ type: new DecimalType() })
        reflectedAmount!: number;

        @Property({ type: new DecimalType(), runtimeType: undefined })
        rawAmount!: string;
      }
    `,
    // String literal array types ("number[]" / "string[]"), inline unions, and object intersections are preserved
    /* typescript */ `
      import { Type, t } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      interface BaseMeta {
        tag: string;
      }
      interface ExtraMeta {
        count: number;
      }
      type CombinedMeta = BaseMeta & ExtraMeta;
      class InlineMixedType extends Type<string | bigint, string> {}

      @Entity()
      class ArrayAndIntersectionConfig {
        @Property({ type: "number[]" })
        scores!: readonly number[];

        @Property({ type: "string[]" })
        labels!: readonly string[];

        @Property({ type: t.json, nullable: true })
        inlineUnion!: (string | number) | null;

        @Property({ type: InlineMixedType })
        inlineCustom!: string | bigint;

        @Property({ type: t.json })
        aliasedIntersection!: CombinedMeta;

        @Property({ type: t.json })
        inlineIntersection!: { a: string } & { b: number };
      }
    `,
    // Decimal and BigInt number storage are valid number configurations
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: new DecimalType('number') })
        score!: number;
      }
    `,
    // VectorType is valid for number arrays
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: new VectorType(3) })
        embedding!: number[];
      }
    `,
    // VectorType class reference is valid for number arrays
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: VectorType })
        embedding!: number[];
      }
    `,
    // Capitalized primitive wrapper names are supported
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: t.string })
        name!: String;

        @Property({ type: t.float })
        score!: Number;

        @Property({ type: t.boolean })
        active!: Boolean;
      }
    `,
    // DecimalType class reference is valid for strings
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: DecimalType })
        amount!: string;
      }
    `,
    // BigIntType class reference is valid for numbers
    /* typescript */ `
      import { Entity, Property } from "@mikro-orm/decorators/legacy";

      @Entity()
      class User {
        @Property({ type: BigIntType })
        amount!: number;
      }
    `,
  ],
  invalid: [
    // Array type configuration mismatch
    {
      code: /* typescript */ `
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.string })
          tags!: number[];
        }
      `,
      output: /* typescript */ `
        import { t } from "@mikro-orm/core";
        import { Entity, Property } from "@mikro-orm/decorators/legacy";

        @Entity()
        class User {
          @Property({ type: t.array })
          tags!: number[];
        }
      `,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Record types should use t.json
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  metadata!: Record<string, unknown>;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.json })
  metadata!: Record<string, unknown>;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Heterogeneous inline union types should use t.json
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  value!: string | number;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.json })
  value!: string | number;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Undefined unions should be nullable
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  nickname!: string | undefined;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string, nullable: true })
  nickname!: string | undefined;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Ref<T | null> should unwrap the type and preserve nullable
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  owner!: Ref<User | null>;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ nullable: true })
  owner!: Ref<User | null>;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Ref<T | undefined> should unwrap the type and preserve nullable
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  owner!: Ref<User | undefined>;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ nullable: true })
  owner!: Ref<User | undefined>;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // PrimaryKey number fields should default to t.integer when missing
    {
      code: /* typescript */ `import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @PrimaryKey()
  id!: number;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @PrimaryKey({ type: t.integer })
  id!: number;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // PrimaryKey string fields should preserve PrimaryKey decorator and options
    {
      code: /* typescript */ `import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @PrimaryKey({ type: t.float, length: 255 })
  id!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, PrimaryKey } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @PrimaryKey({ type: t.string, length: 255 })
  id!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Custom class types should remove unnecessary type config
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
class Profile {}
@Entity()
class User {
  @Property({ type: t.string })
  profile!: Profile;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
class Profile {}
@Entity()
class User {
  @Property()
  profile!: Profile;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Missing decorators for custom class types should add an empty @Property()
    {
      code: /* typescript */ `import { Entity } from "@mikro-orm/decorators/legacy";
class Profile {}
@Entity()
class User {
  profile!: Profile;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
class Profile {}
@Entity()
class User {
  @Property()
  profile!: Profile;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // String arrays should use t.array
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  tags!: string[];
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.array })
  tags!: string[];
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Boolean arrays should use JSON storage
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.array })
  flags!: boolean[];
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.json })
  flags!: boolean[];
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Record arrays should use JSON storage
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.array })
  records!: Record<string, unknown>[];
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.json })
  records!: Record<string, unknown>[];
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Bare Array references should remove unnecessary type config
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  values!: Array;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property()
  values!: Array;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Nullable number arrays should keep valid vector config and add nullable
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: VectorType })
  embedding?: number[];
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: VectorType, nullable: true })
  embedding?: number[];
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Invalid BigInt string storage for number should be replaced
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: new BigIntType('string') })
  score!: number;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.float })
  score!: number;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Invalid BigInt number storage for string should be replaced
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: new BigIntType('number') })
  externalId!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  externalId!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Instantiated t.bigint("bigint") on string should be replaced
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: new t.bigint("bigint") })
  externalId!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class User {
  @Property({ type: t.string })
  externalId!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Instantiated BigIntType("string") on bigint should be replaced
    {
      code: /* typescript */ `import { BigIntType } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class EventCursor {
  @Property({ type: new BigIntType("string") })
  lastEventMs!: bigint;
}`,
      output: /* typescript */ `import { BigIntType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class EventCursor {
  @Property({ type: t.bigint })
  lastEventMs!: bigint;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Heterogeneous union with wrong scalar type should be fixed to t.json
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
type JobProgress = string | boolean | number | object;
@Entity()
class Job {
  @Property({ type: t.string, nullable: true })
  progress!: JobProgress | null;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
type JobProgress = string | boolean | number | object;
@Entity()
class Job {
  @Property({ type: t.json, nullable: true })
  progress!: JobProgress | null;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Nullability fix should preserve valid new t.bigint("string")
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class ApiKey {
  @Property({ type: new t.bigint("string") })
  externalId?: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class ApiKey {
  @Property({ type: new t.bigint("string"), nullable: true })
  externalId?: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Constant mismatched mode on BigIntType should still be reported
    {
      code: /* typescript */ `import { BigIntType } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
const NUMBER_MODE = "number";
@Entity()
class User {
  @Property({ type: new BigIntType(NUMBER_MODE) })
  externalId!: string;
}`,
      output: /* typescript */ `import { BigIntType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
const NUMBER_MODE = "number";
@Entity()
class User {
  @Property({ type: t.string })
  externalId!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // String-hydrating DateType constructor should be rejected on Date properties
    {
      code: /* typescript */ `import { DateType } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Event {
  @Property({ type: new DateType() })
  day!: Date;
}`,
      output: /* typescript */ `import { DateType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Event {
  @Property({ type: t.datetime })
  day!: Date;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // ArrayType with String converter should be rejected on number[]
    {
      code: /* typescript */ `import { ArrayType } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Metrics {
  @Property({ type: new ArrayType(String) })
  values!: number[];
}`,
      output: /* typescript */ `import { ArrayType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Metrics {
  @Property({ type: t.array })
  values!: number[];
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // IntervalType / t.interval hydrates to PostgresInterval on PostgreSQL, not string
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Timer {
  @Property({ type: new t.interval() })
  duration!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Timer {
  @Property({ type: t.string })
  duration!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Alias-declared nullability should add nullable: true rather than drop it
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
type NullableProgress = string | number | null;
@Entity()
class Job {
  @Property({ type: t.json })
  progress!: NullableProgress;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
type NullableProgress = string | number | null;
@Entity()
class Job {
  @Property({ type: t.json, nullable: true })
  progress!: NullableProgress;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // ArrayType with Number converter should be rejected on string[]
    {
      code: /* typescript */ `import { ArrayType } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Tags {
  @Property({ type: new ArrayType(Number) })
  labels!: string[];
}`,
      output: /* typescript */ `import { ArrayType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Tags {
  @Property({ type: t.array })
  labels!: string[];
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Nullability fix preserves BooleanType, BigIntType, and explicit t.json on readonly arrays
    {
      code: /* typescript */ `import { BigIntType, BooleanType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Flags {
  @Property({ type: BooleanType })
  enabled?: boolean;

  @Property({ type: new BigIntType("bigint") })
  cursor?: bigint;

  @Property({ type: t.json })
  samples?: readonly number[];
}`,
      output: /* typescript */ `import { BigIntType, BooleanType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Flags {
  @Property({ type: BooleanType, nullable: true })
  enabled?: boolean;

  @Property({ type: new BigIntType("bigint"), nullable: true })
  cursor?: bigint;

  @Property({ type: t.json, nullable: true })
  samples?: readonly number[];
}`,
      errors: [
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Unknown custom constructor expression on string falls back to t.string
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
const Custom = { Type: class {} };
@Entity()
class Item {
  @Property({ type: new Custom.Type() })
  name!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
const Custom = { Type: class {} };
@Entity()
class Item {
  @Property({ type: t.string })
  name!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // DecimalType(undefined) honors runtimeType fallback and is rejected on mismatched string property
    {
      code: /* typescript */ `import { DecimalType } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Invoice {
  @Property({ type: new DecimalType(undefined), runtimeType: "number" })
  amount!: string;
}`,
      output: /* typescript */ `import { DecimalType, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
@Entity()
class Invoice {
  @Property({ type: t.string, runtimeType: "number" })
  amount!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
  ],
});
