import { type EntityMetadata, MetadataStorage, t } from "@mikro-orm/core";
import { Entity, Property } from "@mikro-orm/decorators/legacy";
import { BaseEntity, mixinSoftDelete, mixinTenant } from "@nest-boot/database";

import { createHistoryEntity } from "./create-history-entity.util.js";

@Entity()
class Article extends BaseEntity {
  @Property({ type: t.string, length: 140, unique: true })
  title!: string;

  @Property({ type: t.text })
  body!: string;

  @Property({ type: t.string, hidden: true })
  secret!: string;

  @Property({ type: t.string, persist: false })
  calculated!: string;
}

describe("createHistoryEntity", () => {
  it("selects independent columns without copying source constraints or mutating the source", () => {
    const getMeta = (entity: object) =>
      (entity as Record<symbol, EntityMetadata>)[MetadataStorage.META_SYMBOL];
    const full = getMeta(createHistoryEntity(Article));
    const included = getMeta(
      createHistoryEntity(Article, { include: ["title"] }),
    );
    const excluded = getMeta(
      createHistoryEntity(Article, { exclude: ["body"] }),
    );
    expect(Object.keys(included.properties)).toEqual(
      Object.keys(excluded.properties),
    );
    expect(included.properties).not.toHaveProperty("body");
    expect(full.properties).toHaveProperty("body");
    expect(full.properties).not.toHaveProperty("secret");
    expect(full.properties).not.toHaveProperty("calculated");
    expect(full.properties.title.length).toBe(140);
    expect(full.properties.title.unique).toBeUndefined();
    expect(getMeta(Article).properties.title.unique).toBe(true);
  });

  it("rejects unsupported or empty selections", () => {
    expect(() => createHistoryEntity(Article, { include: [] })).toThrow(
      /No snapshot fields/,
    );
    expect(() => createHistoryEntity(Article, { include: ["secret"] })).toThrow(
      /Article.secret/,
    );
    expect(() =>
      createHistoryEntity(Article, { include: ["calculated"] }),
    ).toThrow(/Article.calculated/);
  });

  it("refuses to silently discard additional RLS policies or ambiguous tenant scopes", () => {
    class Soft extends mixinSoftDelete(BaseEntity) {}
    class Optional extends mixinTenant(BaseEntity, {
      property: { entity: () => Article, nullable: true },
    }) {}
    class Multi extends mixinTenant(
      mixinTenant(BaseEntity, { property: { entity: () => Article } }),
      { property: { name: "another", entity: () => Article } },
    ) {}
    expect(() => createHistoryEntity(Soft)).toThrow(/policies/);
    expect(() => createHistoryEntity(Optional)).toThrow(/non-nullable/);
    expect(() => createHistoryEntity(Multi)).toThrow(/at most one/);
  });
});
