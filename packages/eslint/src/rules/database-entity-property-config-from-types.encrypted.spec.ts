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
    // EncryptedProperty omits storage type options, aligns nullable, and accepts string-compatible types
    /* typescript */ `
      import type { Hidden, Opt } from "@mikro-orm/core";
      import { Entity, Property } from "@mikro-orm/decorators/legacy";
      import {
        EncryptedProperty,
        EncryptedProperty as Secret,
        EncryptedType,
        EncryptedType as CipherType,
      } from "@nest-boot/database-crypt";
      import * as crypt from "@nest-boot/database-crypt";

      enum SecretKind {
        ApiKey = "api_key",
        OAuth = "oauth",
      }
      type SecretAlias = string;
      const sharedOptions = { context: "user:shared" };

      @Entity()
      class User {
        @EncryptedProperty()
        secret!: string;

        @EncryptedProperty({ context: "user:token", lazy: false })
        token!: "primary" | "secondary";

        @EncryptedProperty()
        apiKey!: \`sk_\${string}\`;

        @EncryptedProperty()
        aliasedSecret!: SecretAlias;

        @EncryptedProperty()
        kind!: SecretKind;

        @EncryptedProperty()
        defaultSecret: Opt<string> = "initial";

        @EncryptedProperty()
        hiddenSecret!: Hidden<string>;

        @EncryptedProperty({ nullable: true })
        optionalSecret?: string | null;

        @EncryptedProperty(sharedOptions)
        sharedSecret!: string;

        @Secret({ context: "user:aliased", nullable: true })
        aliasedDecoratorSecret?: string;

        @crypt.EncryptedProperty({ context: "user:ns" })
        namespacedDecoratorSecret!: string;

        @EncryptedProperty()
        anySecret!: any;

        @EncryptedProperty()
        untypedSecret;

        @Property({ type: EncryptedType })
        directEncrypted!: string;

        @Property({ type: new EncryptedType("user:ssn"), nullable: true })
        ssn?: string | null;

        @Property({ type: new CipherType("user:cipher") })
        aliasedEncryptedType!: string;

        @Property({ type: crypt.EncryptedType })
        namespacedEncryptedType!: string;

        @Property({ type: new EncryptedType("user:tier") })
        encryptedEnumTier!: SecretKind;

        @Property({ type: EncryptedType, nullable: true })
        nullableEncryptedEnumTier?: SecretKind | null;
      }
    `,
    // Preserves explicit nullable overrides on @EncryptedProperty when an options spread is present
    /* typescript */ `
      import { Entity } from "@mikro-orm/decorators/legacy";
      import { EncryptedProperty } from "@nest-boot/database-crypt";
      const shared = { context: "user:shared", nullable: true };
      @Entity()
      class User {
        @EncryptedProperty({ ...shared, nullable: false })
        secret!: string;
      }
    `,
  ],
  invalid: [
    // EncryptedProperty aligns options and omits managed storage keys
    {
      code: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { EncryptedProperty } from "@nest-boot/database-crypt";
const shared = { context: "user:shared" };
const nullableKey = "nullable";
@Entity()
class User {
  @EncryptedProperty({ type: t.string })
  secret!: string;

  @EncryptedProperty()
  nullableSecret?: string | null;

  @EncryptedProperty({})
  emptyOptionsSecret!: string;

  @EncryptedProperty({ nullable: false })
  redundantFalseSecret!: string;

  @EncryptedProperty({ [nullableKey]: false })
  computedFalseSecret!: string;

  @EncryptedProperty<User>({ context: "user:key" })
  contextualSecret!: string;

  @EncryptedProperty({ type: t.string, columnType: "text", columnTypes: ["text"], length: 255, context: "user:token", nullable: false })
  token?: string | null;

  @EncryptedProperty(shared)
  validSharedSecret!: string;

  @EncryptedProperty({ ...shared, type: t.string, nullable: false })
  spreadNullableFalseSecret!: string;
}`,
      output: /* typescript */ `import { t } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { EncryptedProperty } from "@nest-boot/database-crypt";
const shared = { context: "user:shared" };
const nullableKey = "nullable";
@Entity()
class User {
  @EncryptedProperty()
  secret!: string;

  @EncryptedProperty({ nullable: true })
  nullableSecret?: string | null;

  @EncryptedProperty()
  emptyOptionsSecret!: string;

  @EncryptedProperty()
  redundantFalseSecret!: string;

  @EncryptedProperty()
  computedFalseSecret!: string;

  @EncryptedProperty({ context: "user:key" })
  contextualSecret!: string;

  @EncryptedProperty({ context: "user:token", nullable: true })
  token?: string | null;

  @EncryptedProperty(shared)
  validSharedSecret!: string;

  @EncryptedProperty({ ...shared, nullable: false })
  spreadNullableFalseSecret!: string;
}`,
      errors: [
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
      ],
    },
    // Single-pass fix on @EncryptedProperty and @SearchableProperty without promoting forbidden type-only references
    {
      code: /* typescript */ `import type { Opt, t } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import type { FullTextType } from "@mikro-orm/postgresql";
import { SearchableProperty } from "@nest-boot/database";
import { EncryptedProperty } from "@nest-boot/database-crypt";
@Entity()
class User {
  @EncryptedProperty({ type: t.string })
  secret: Opt<string> = "initial";

  @SearchableProperty({ properties: "secret", type: FullTextType, nullable: false })
  search!: string;
}`,
      output: /* typescript */ `import type { Opt, t } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import type { FullTextType } from "@mikro-orm/postgresql";
import { SearchableProperty } from "@nest-boot/database";
import { EncryptedProperty } from "@nest-boot/database-crypt";
@Entity()
class User {
  @EncryptedProperty()
  secret: Opt<string> = "initial";

  @SearchableProperty({ properties: "secret" })
  search!: string;
}`,
      errors: [
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignSearchablePropertyOptions" },
      ],
    },
    // Initialized @EncryptedProperty requires Opt<string>, and aliased/namespace/untyped managed decorators align cleanly
    {
      code: /* typescript */ `import type { Opt } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
import { EncryptedProperty as Secret } from "@nest-boot/database-crypt";
import * as crypt from "@nest-boot/database-crypt";
@Entity()
class User {
  @Secret()
  initializedSecret: string = "default";

  @Secret({ length: 128 })
  nullableAliased?: string;

  @crypt.EncryptedProperty({ columnType: "text" })
  namespacedSecret!: string;

  @Secret<User>({ length: 64, nullable: true })
  untypedSecret;

  @SearchableProperty<User>({ properties: "initializedSecret", index: true })
  untypedSearch;
}`,
      output: /* typescript */ `import type { Opt } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { SearchableProperty } from "@nest-boot/database";
import { EncryptedProperty as Secret } from "@nest-boot/database-crypt";
import * as crypt from "@nest-boot/database-crypt";
@Entity()
class User {
  @Secret()
  initializedSecret: Opt<string> = "default";

  @Secret({ nullable: true })
  nullableAliased?: string;

  @crypt.EncryptedProperty()
  namespacedSecret!: string;

  @Secret({ nullable: true })
  untypedSecret;

  @SearchableProperty({ properties: "initializedSecret" })
  untypedSearch;
}`,
      errors: [
        { messageId: "useOptTypeForInitializedProperty" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignEncryptedPropertyOptions" },
        { messageId: "alignSearchablePropertyOptions" },
      ],
    },
    // Promotes type-only EncryptedType import when used in @Property
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import type { EncryptedType } from "@nest-boot/database-crypt";
@Entity()
class User {
  @Property({ type: EncryptedType })
  secret!: string;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { EncryptedType } from "@nest-boot/database-crypt";
@Entity()
class User {
  @Property({ type: EncryptedType })
  secret!: string;
}`,
      errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
    },
    // Preserves EncryptedType in @Property on string fields and string-valued enums without importing t
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { EncryptedType } from "@nest-boot/database-crypt";
enum SecretKind {
  ApiKey = "api_key",
  Token = "token",
}
@Entity()
class User {
  @Property({ type: new EncryptedType("user:ssn") })
  ssn?: string;

  @Property({ type: new EncryptedType("user:kind") })
  kind?: SecretKind;
}`,
      output: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { EncryptedType } from "@nest-boot/database-crypt";
enum SecretKind {
  ApiKey = "api_key",
  Token = "token",
}
@Entity()
class User {
  @Property({ type: new EncryptedType("user:ssn"), nullable: true })
  ssn?: string;

  @Property({ type: new EncryptedType("user:kind"), nullable: true })
  kind?: SecretKind;
}`,
      errors: [
        { messageId: "alignPropertyDecoratorWithTsType" },
        { messageId: "alignPropertyDecoratorWithTsType" },
      ],
    },
    // Rejects EncryptedType in @Property on non-string-compatible or array fields without stripping encryption via autofix
    {
      code: /* typescript */ `import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { EncryptedType } from "@nest-boot/database-crypt";
enum NumericStatus {
  Active = 0,
  Disabled = 1,
}
@Entity()
class User {
  @Property({ type: new EncryptedType("user:status") })
  status!: NumericStatus;

  @Property({ type: EncryptedType })
  count!: number;

  @Property({ type: EncryptedType })
  tags!: string[];

  @Property({ type: EncryptedType })
  unknownSecret!: unknown;
}`,
      errors: [
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
      ],
    },
    // Rejects non-string property types on @EncryptedProperty without autofixing
    {
      code: /* typescript */ `import type { Opt } from "@mikro-orm/core";
import { Entity } from "@mikro-orm/decorators/legacy";
import { EncryptedProperty } from "@nest-boot/database-crypt";
enum NumericCode {
  First = 1,
  Second = 2,
}
@Entity()
class InvalidEncryptedFields {
  @EncryptedProperty()
  count!: number;

  @EncryptedProperty()
  code!: NumericCode;

  @EncryptedProperty()
  active!: boolean;

  @EncryptedProperty()
  sequence!: bigint;

  @EncryptedProperty()
  expiresAt!: Date;

  @EncryptedProperty()
  tags!: string[];

  @EncryptedProperty()
  payload!: { key: string };

  @EncryptedProperty()
  unknownValue!: unknown;

  @EncryptedProperty()
  initializedCount: Opt<number> = 0;
}`,
      output: null,
      errors: [
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
        { messageId: "encryptedPropertyRequiresStringType" },
      ],
    },
  ],
});
