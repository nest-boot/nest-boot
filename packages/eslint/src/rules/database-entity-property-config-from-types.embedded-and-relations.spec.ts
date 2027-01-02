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

ruleTester.run(
  "database-entity-property-config-from-types (embeddables, relations, and non-persisted members)",
  rule,
  {
    valid: [
      // Aligned @Embeddable() and @Embedded() variants (flat, prefixed, nullable, object, array, tuple, concrete subclass, discriminated polymorphic, aliased, inherited declare)
      /* typescript */ `
        import { BaseEntity, Opt, OptionalProps, t } from "@mikro-orm/core";
        import {
          Embeddable,
          Embedded,
          Embedded as Embed,
          Entity,
          Formula,
          PrimaryKey,
          Property,
          SerializedPrimaryKey,
        } from "@mikro-orm/decorators/legacy";
        import * as orm from "@mikro-orm/decorators/legacy";

        function Sealed(_target: Function): void {}
        function Tagged() {
          return (_target: Function): void => {};
        }
        const resolveAddress = () => Address;

        class AddressBase {
          country = "US";
        }

        @Sealed
        @Tagged()
        @Embeddable()
        class Address extends AddressBase {
          @Property({ type: t.string })
          city!: string;

          @Property({ type: t.string, nullable: true })
          postalCode?: string | null;
        }

        interface ContactContract {
          kind: string;
        }

        const baseContactOpts = { abstract: true, discriminatorColumn: "kind" } as const;

        @Embeddable(baseContactOpts)
        abstract class BaseContact implements ContactContract {
          @Property({ type: t.string })
          kind!: string;
        }

        @Embeddable({ discriminatorValue: "postal" })
        class PostalContact extends BaseContact {
          @Property({ type: t.string })
          street!: string;
        }

        @Embeddable({ discriminatorValue: "email" })
        class EmailContact extends BaseContact {
          @Property({ type: t.string })
          email!: string;
        }

        class BaseCustomer extends BaseEntity {
          @Embedded(() => Address)
          inheritedAddress!: Address;
        }

        @Sealed
        @Entity()
        class Customer extends BaseCustomer {
          static readonly TABLE_NAME = "customers";
          #cachedScore = 0;
          private transientToken?: string;
          protected draftNote = "pending";
          [OptionalProps]?: "previousAddresses";

          @PrimaryKey({ type: t.integer })
          id!: number;

          @SerializedPrimaryKey()
          serializedId!: string;

          @Formula((alias) => \`\${alias}.id * 10\`)
          computedScore!: number;

          @Property({ type: t.string })
          private secretLabel!: string;

          @Property({ type: t.datetime })
          createdAt = new Date();

          @Embedded(resolveAddress)
          dynamicThunkAddress!: Address;

          @Embedded(() => resolveAddress())
          callBodyThunkAddress!: Address;

          @Embedded(() => Address, { array: true })
          genericAddresses!: Array<Address>;

          @Embedded({ ...baseContactOpts, entity: () => Address })
          spreadObjectEmbedded!: Address;

          @Embedded(() => [...[EmailContact, PostalContact]])
          spreadThunkEmbedded!: PostalContact | EmailContact;

          @Embedded(() => Address, {}, baseContactOpts as never)
          extraArgEmbedded!: Address;

          @Embedded()
          phantomEmbedded!: never;

          @Embedded(() => Address)
          billingAddress!: Address;

          @Embedded(() => Address)
          baseTypedAddress!: AddressBase;

          @Embedded(() => Address, { prefix: "shipping_" })
          shippingAddress!: Address;

          @Embedded(() => Address, { nullable: true })
          nullableAddress?: Address | null;

          @Embedded(() => Address, { object: true })
          objectAddress!: Address;

          @Embedded({ entity: () => Address, object: true, nullable: true })
          nullableObjectAddress: Address | null = null;

          @Embedded(() => Address, { array: true })
          addresses!: Address[];

          @Embedded(() => Address, { array: true })
          stops!: [start: Address, end: Address];

          @Embedded(() => Address, { array: true })
          readonlyStops!: readonly [Address, Address];

          @Embedded(() => Address, { array: true })
          previousAddresses: Opt<Address[]> = [];

          @Embedded(() => [EmailContact, PostalContact])
          contact!: PostalContact | EmailContact;

          @Embedded(() => [EmailContact, PostalContact], { array: true, nullable: true })
          contacts?: (PostalContact | EmailContact)[] | null;

          @Embed(() => Address)
          aliasedAddress!: Address;

          @orm.Embedded(() => Address)
          namespacedAddress!: Address;

          declare inheritedAddress: Address;
        }
      `,
      // Aligned To-One relations (including inverse @OneToOne default nullability and explicit nullable: false), dynamic/spread options, and phantom `never` composite-FK constraints
      /* typescript */ `
        import { Opt, Ref, t } from "@mikro-orm/core";
        import { Entity, ManyToOne, OneToOne, PrimaryKey } from "@mikro-orm/decorators/legacy";
        import { WorkspaceManyToOne } from "@nest-boot/auth";
        import { TenantManyToOne } from "@nest-boot/database";

        const sharedOptions = { ref: true, nullable: true };
        declare const dynamicOwner: boolean;

        @Entity()
        class Task {
          @PrimaryKey({ type: t.uuid })
          id!: string;

          @ManyToOne(() => Task, { ref: true })
          parent!: Ref<Task>;

          @ManyToOne(() => Task, { ref: true, nullable: true })
          reviewer: Ref<Task> | null = null;

          @ManyToOne(() => Task)
          unannotated!: never;

          @ManyToOne(() => Task)
          noTypeAnnotation;

          @OneToOne(() => Task, { owner: true, ref: true })
          ownedRequired!: Ref<Task>;

          @OneToOne(() => Task, { inversedBy: "parent", ref: true })
          ownedByInversedBy!: Ref<Task>;

          @OneToOne(() => Task, { owner: dynamicOwner, ref: true })
          dynamicOwnerRel?: Ref<Task> | null;

          @OneToOne(() => Task, (task) => task.ownedRequired)
          inversePositionalNoOptions?: Opt<Ref<Task | null>>;

          @OneToOne(() => Task, (task) => task.ownedRequired, { ref: true })
          inverseOptionalDefault?: Opt<Ref<Task | null>>;

          @OneToOne(() => Task, (task) => task.parent, { ref: true, nullable: true })
          inverseOptionalExplicit?: Opt<Ref<Task | null>>;

          @OneToOne(() => Task, (task) => task.parent, { ref: true, nullable: false })
          inverseRequired!: Ref<Task>;

          @WorkspaceManyToOne(() => Task)
          project!: Ref<Task>;

          @WorkspaceManyToOne(() => Task, { nullable: true })
          cycle?: Ref<Task> | null;

          @TenantManyToOne(() => Task, { tenantFieldName: "org_id", nullable: true })
          department: Ref<Task> | null = null;

          @ManyToOne(() => Task, sharedOptions)
          dynamicOpts?: Ref<Task> | null;

          @ManyToOne(() => Task, { ...sharedOptions })
          spreadOpts!: Ref<Task>;

          @ManyToOne(() => Task, {
            nullable: true,
            hidden: true,
            mapToPk: true,
            joinColumns: ["external_id", "org_id"],
            referencedColumnNames: ["id", "org_id"],
          })
          declare external: never;
        }
      `,
    ],
    invalid: [
      // Issue #837 reproduction: aligns @Embeddable() scalar column and Customer @PrimaryKey while preserving aligned @Embedded()
      {
        code: `import { BaseEntity } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
@Embeddable()
class Address {
  @Property({ type: "string" })
  city!: string;
}
@Entity()
export class Customer extends BaseEntity {
  @PrimaryKey()
  id!: number;

  @Embedded(() => Address, { nullable: true })
  address?: Address | null;
}`,
        output: [
          `import { BaseEntity, t } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
@Embeddable()
class Address {
  @Property({ type: t.string })
  city!: string;
}
@Entity()
export class Customer extends BaseEntity {
  @PrimaryKey()
  id!: number;

  @Embedded(() => Address, { nullable: true })
  address?: Address | null;
}`,
          `import { BaseEntity, t } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
@Embeddable()
class Address {
  @Property({ type: t.string })
  city!: string;
}
@Entity()
export class Customer extends BaseEntity {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @Embedded(() => Address, { nullable: true })
  address?: Address | null;
}`,
        ],
        errors: [
          { messageId: "alignPropertyDecoratorWithTsType" },
          { messageId: "alignPropertyDecoratorWithTsType" },
        ],
      },
      // Synchronizes @Embedded target thunk, array: true (including tuples), concrete subclass base annotations, and discriminated polymorphic unions
      {
        code: `import { Opt, t } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, Property } from "@mikro-orm/decorators/legacy";
class AddressBase {
  country = "US";
}
@Embeddable()
class Address extends AddressBase {
  @Property({ type: t.string })
  city!: string;
}
@Embeddable({ abstract: true, discriminatorColumn: "kind" })
abstract class BaseContact {
  @Property({ type: t.string })
  kind!: string;
}
@Embeddable({ discriminatorValue: "postal" })
class PostalContact extends BaseContact {
  @Property({ type: t.string })
  street!: string;
}
@Embeddable({ discriminatorValue: "email" })
class EmailContact extends BaseContact {
  @Property({ type: t.string })
  email!: string;
}
type Contact = PostalContact | EmailContact;
type AddressList = Address[];
type AddressPair = [Address, Address];
const sharedEmbedOpts = { prefix: "shared_" };
@Entity()
class Customer {
  @Embedded()
  billing!: Address;

  @Embedded()
  initAddress = new Address();

  @Embedded(() => Address)
  initAddresses = [];

  @Embedded(() => Address)
  initNullAddress = null;

  @Embedded(() => EmailContact, sharedEmbedOpts)
  sharedAddress!: Address;

  @Embedded()
  shipping?: Address | null;

  @Embedded(() => Address)
  baseTypedNullable?: AddressBase | null;

  @Embedded(() => Address, { nullable: true, prefix: "home_" })
  home!: Address;

  @Embedded(() => Address)
  addresses!: readonly Address[];

  @Embedded(() => Address)
  aliasedAddresses!: AddressList;

  @Embedded(() => Address)
  aliasedStops!: AddressPair;

  @Embedded(() => Address)
  stops!: [Address, Address];

  @Embedded(() => [Address])
  previousAddresses: Opt<Address[]> = [];

  @Embedded(() => Address, { array: true })
  singleAddress!: Address;

  @Embedded({ entity: () => Address, object: true })
  objectAddress: Address | null = null;

  @Embedded({ object: true })
  untargetedObject!: Address;

  @Embedded(() => [PostalContact, Address])
  mismatchedPolymorphic!: Contact;

  @Embedded()
  contacts?: Contact[] | null;
}`,
        output: `import { Opt, t } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, Property } from "@mikro-orm/decorators/legacy";
class AddressBase {
  country = "US";
}
@Embeddable()
class Address extends AddressBase {
  @Property({ type: t.string })
  city!: string;
}
@Embeddable({ abstract: true, discriminatorColumn: "kind" })
abstract class BaseContact {
  @Property({ type: t.string })
  kind!: string;
}
@Embeddable({ discriminatorValue: "postal" })
class PostalContact extends BaseContact {
  @Property({ type: t.string })
  street!: string;
}
@Embeddable({ discriminatorValue: "email" })
class EmailContact extends BaseContact {
  @Property({ type: t.string })
  email!: string;
}
type Contact = PostalContact | EmailContact;
type AddressList = Address[];
type AddressPair = [Address, Address];
const sharedEmbedOpts = { prefix: "shared_" };
@Entity()
class Customer {
  @Embedded(() => Address)
  billing!: Address;

  @Embedded(() => Address)
  initAddress = new Address();

  @Embedded(() => Address, { array: true })
  initAddresses = [];

  @Embedded(() => Address, { nullable: true })
  initNullAddress = null;

  @Embedded(() => Address, sharedEmbedOpts)
  sharedAddress!: Address;

  @Embedded(() => Address, { nullable: true })
  shipping?: Address | null;

  @Embedded(() => Address, { nullable: true })
  baseTypedNullable?: AddressBase | null;

  @Embedded(() => Address, { prefix: "home_" })
  home!: Address;

  @Embedded(() => Address, { array: true })
  addresses!: readonly Address[];

  @Embedded(() => Address, { array: true })
  aliasedAddresses!: AddressList;

  @Embedded(() => Address, { array: true })
  aliasedStops!: AddressPair;

  @Embedded(() => Address, { array: true })
  stops!: [Address, Address];

  @Embedded(() => Address, { array: true })
  previousAddresses: Opt<Address[]> = [];

  @Embedded(() => Address)
  singleAddress!: Address;

  @Embedded({ entity: () => Address, object: true, nullable: true })
  objectAddress: Address | null = null;

  @Embedded(() => Address, { object: true })
  untargetedObject!: Address;

  @Embedded(() => [PostalContact, EmailContact])
  mismatchedPolymorphic!: Contact;

  @Embedded(() => [PostalContact, EmailContact], { array: true, nullable: true })
  contacts?: Contact[] | null;
}`,
        errors: [
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
        ],
      },
      // Refuses unsafe target synthesis when union lacks discriminatorColumn, target class is not @Embeddable(), or target class is not imported in scope
      {
        code: `const localHelper = 1;
import { t } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, Property } from "@mikro-orm/decorators/legacy";
import type { UnimportedAddressList } from "./test/fixtures/embeddable-address.js";
class UndecoratedBase {}
class PlainImpl extends UndecoratedBase {}
const sharedOpts = { prefix: "u_" };
@Embeddable()
class Alpha {
  @Property({ type: t.string })
  a!: string;
}
@Embeddable()
class Beta extends UndecoratedBase {
  @Property({ type: t.string })
  b!: string;
}
@Entity()
class Customer {
  static readonly TAG = localHelper;

  @Embedded()
  undiscriminated!: Alpha | Beta;

  @Embedded()
  undecorated!: UndecoratedBase;

  @Embedded()
  unimportedAlias!: UnimportedAddressList;

  @Embedded(() => PlainImpl)
  plainSub!: UndecoratedBase;

  @Embedded(() => PlainImpl, sharedOpts)
  plainSubDynamicOpts!: UndecoratedBase;

  @Property({ ...sharedOpts })
  spreadPropertyEmbed!: Alpha;
}`,
        output: null,
        errors: [
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "useEmbeddedDecorator" },
        ],
      },
      // Promotes type-only import of an @Embeddable class (including aliased array types) and replaces @Property with @Embedded
      {
        code: `import { t } from "@mikro-orm/core";
import { Embedded, Entity, Property } from "@mikro-orm/decorators/legacy";
import type { EmbeddableAddress } from "./test/fixtures/embeddable-address.js";
type ImportedAddressList = EmbeddableAddress[];
const sharedImportedOpts = { prefix: "imp_" };
@Entity()
class Customer {
  address!: EmbeddableAddress;

  @Embedded(() => EmbeddableAddress, sharedImportedOpts)
  dynamicOptsAddress!: EmbeddableAddress;

  @Embedded()
  importedList!: ImportedAddressList;

  @Property({ type: t.json, hidden: true })
  backupAddress?: EmbeddableAddress | null;
}`,
        output: [
          `import { t } from "@mikro-orm/core";
import { Embedded, Entity, Property } from "@mikro-orm/decorators/legacy";
import { EmbeddableAddress } from "./test/fixtures/embeddable-address.js";
type ImportedAddressList = EmbeddableAddress[];
const sharedImportedOpts = { prefix: "imp_" };
@Entity()
class Customer {
  address!: EmbeddableAddress;

  @Embedded(() => EmbeddableAddress, sharedImportedOpts)
  dynamicOptsAddress!: EmbeddableAddress;

  @Embedded()
  importedList!: ImportedAddressList;

  @Property({ type: t.json, hidden: true })
  backupAddress?: EmbeddableAddress | null;
}`,
          `import { t } from "@mikro-orm/core";
import { Embedded, Entity, Property } from "@mikro-orm/decorators/legacy";
import { EmbeddableAddress } from "./test/fixtures/embeddable-address.js";
type ImportedAddressList = EmbeddableAddress[];
const sharedImportedOpts = { prefix: "imp_" };
@Entity()
class Customer {
  @Embedded(() => EmbeddableAddress)
  address!: EmbeddableAddress;

  @Embedded(() => EmbeddableAddress, sharedImportedOpts)
  dynamicOptsAddress!: EmbeddableAddress;

  @Embedded(() => EmbeddableAddress, { array: true })
  importedList!: ImportedAddressList;

  @Embedded(() => EmbeddableAddress, { hidden: true, nullable: true })
  backupAddress?: EmbeddableAddress | null;
}`,
        ],
        errors: [
          { messageId: "useEmbeddedDecorator" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "alignEmbeddedDecoratorWithTsType" },
          { messageId: "useEmbeddedDecorator" },
        ],
      },
      // Promotes type-only Embedded import without corrupting the @Embedded decorator
      {
        code: `import { t } from "@mikro-orm/core";
import { Embeddable, type Embedded, Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
@Embeddable()
class Address {
  @Property({ type: t.string })
  city!: string;
}
@Entity()
class Customer {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @Embedded(() => Address, { nullable: true })
  address?: Address | null;
}`,
        output: `import { t } from "@mikro-orm/core";
import { Embeddable, Embedded, Entity, PrimaryKey, Property } from "@mikro-orm/decorators/legacy";
@Embeddable()
class Address {
  @Property({ type: t.string })
  city!: string;
}
@Entity()
class Customer {
  @PrimaryKey({ type: t.integer })
  id!: number;

  @Embedded(() => Address, { nullable: true })
  address?: Address | null;
}`,
        errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
      },
      // Non-MikroORM local @Embedded() decorator is not treated as an ORM mapping decorator
      {
        code: `import { Entity } from "@mikro-orm/decorators/legacy";
function Embedded(): PropertyDecorator { return () => undefined; }
class PlainBox {}
@Entity()
class Customer {
  @Embedded()
  box!: PlainBox;
}`,
        output: `import { Entity, Property } from "@mikro-orm/decorators/legacy";
function Embedded(): PropertyDecorator { return () => undefined; }
class PlainBox {}
@Entity()
class Customer {
  @Property()
  @Embedded()
  box!: PlainBox;
}`,
        errors: [{ messageId: "alignPropertyDecoratorWithTsType" }],
      },
      // Synchronizes nullable on To-One relations (including parenthesized targets and inverse @OneToOne nullable: false semantics)
      {
        code: `import { Ref } from "@mikro-orm/core";
import { Entity, ManyToOne, OneToOne } from "@mikro-orm/decorators/legacy";
import { WorkspaceManyToOne } from "@nest-boot/auth";
import { TenantManyToOne } from "@nest-boot/database";

type NullableIssueRef = Ref<Issue> | null;

@Entity()
class Issue {
  @ManyToOne(() => Issue,)
  trailingCommaNullable!: NullableIssueRef;

  @OneToOne(() => Issue, { mappedBy: "parent" })
  optionMappedByRequired!: Ref<Issue>;

  @ManyToOne((() => Issue))
  parenAddNullable?: Ref<Issue> | null;

  @ManyToOne((() => Issue), { nullable: true })
  parenRemoveNullable!: Ref<Issue>;

  @ManyToOne(() => Issue)
  unionTargetNullable!: Ref<Issue> | Ref<Issue> | null;

  @ManyToOne(() => Issue)
  onlyNullRelation: null | undefined = null;

  @ManyToOne(() => Issue, { ref: true })
  parent: Ref<Issue> | null = null;

  @ManyToOne(() => Issue, { ref: true, nullable: true })
  owner!: Ref<Issue>;

  @WorkspaceManyToOne(() => Issue)
  project?: Ref<Issue> | null;

  @WorkspaceManyToOne(() => Issue, { nullable: true })
  workspaceItem!: Ref<Issue>;

  @TenantManyToOne(() => Issue, { tenantFieldName: "org_id" })
  department?: Ref<Issue>;

  @OneToOne(() => Issue, (issue) => issue.parent, { ref: true })
  inverseRequired!: Ref<Issue>;

  @OneToOne(() => Issue, "parent", { nullable: false })
  inverseNullableWithFalse?: Ref<Issue>;

  @ManyToOne()
  bareNullable?: Ref<Issue>;

  @ManyToOne({ nullable: true })
  bareRequired!: Ref<Issue>;
}`,
        output: `import { Ref } from "@mikro-orm/core";
import { Entity, ManyToOne, OneToOne } from "@mikro-orm/decorators/legacy";
import { WorkspaceManyToOne } from "@nest-boot/auth";
import { TenantManyToOne } from "@nest-boot/database";

type NullableIssueRef = Ref<Issue> | null;

@Entity()
class Issue {
  @ManyToOne(() => Issue, { nullable: true })
  trailingCommaNullable!: NullableIssueRef;

  @OneToOne(() => Issue, { mappedBy: "parent", nullable: false })
  optionMappedByRequired!: Ref<Issue>;

  @ManyToOne((() => Issue), { nullable: true })
  parenAddNullable?: Ref<Issue> | null;

  @ManyToOne((() => Issue))
  parenRemoveNullable!: Ref<Issue>;

  @ManyToOne(() => Issue, { nullable: true })
  unionTargetNullable!: Ref<Issue> | Ref<Issue> | null;

  @ManyToOne(() => Issue, { nullable: true })
  onlyNullRelation: null | undefined = null;

  @ManyToOne(() => Issue, { ref: true, nullable: true })
  parent: Ref<Issue> | null = null;

  @ManyToOne(() => Issue, { ref: true })
  owner!: Ref<Issue>;

  @WorkspaceManyToOne(() => Issue, { nullable: true })
  project?: Ref<Issue> | null;

  @WorkspaceManyToOne(() => Issue)
  workspaceItem!: Ref<Issue>;

  @TenantManyToOne(() => Issue, { tenantFieldName: "org_id", nullable: true })
  department?: Ref<Issue>;

  @OneToOne(() => Issue, (issue) => issue.parent, { ref: true, nullable: false })
  inverseRequired!: Ref<Issue>;

  @OneToOne(() => Issue, "parent")
  inverseNullableWithFalse?: Ref<Issue>;

  @ManyToOne({ nullable: true })
  bareNullable?: Ref<Issue>;

  @ManyToOne()
  bareRequired!: Ref<Issue>;
}`,
        errors: [
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
          { messageId: "alignRelationDecoratorWithTsType" },
        ],
      },
    ],
  },
);
