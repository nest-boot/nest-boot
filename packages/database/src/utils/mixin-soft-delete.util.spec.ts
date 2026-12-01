import { EntitySchema } from "@mikro-orm/core";

import { BaseEntity } from "../entities/base.entity.js";
import { mixinSoftDelete } from "./mixin-soft-delete.util.js";

describe("mixinSoftDelete", () => {
  it("reuses the default standalone mixin when called without arguments", () => {
    const first = mixinSoftDelete();
    const second = mixinSoftDelete();

    expect(first).toBe(second);
    expect(first.name).toBe("WithSoftDelete");

    const schema = EntitySchema.REGISTRY.get(first);
    expect(schema?.meta.abstract).toBe(true);
    expect(schema?.meta.policies).toHaveLength(2);
    expect(schema?.meta.properties.deletedAt).toMatchObject({
      nullable: true,
      index: true,
    });
  });

  it("caches the default mixin per base class", () => {
    const first = mixinSoftDelete(BaseEntity);
    const second = mixinSoftDelete(BaseEntity);

    expect(first).toBe(second);
    expect(first.name).toBe("BaseEntityWithSoftDelete");
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);
  });

  it("applies custom decorators to deletedAt without mutating cached mixins", () => {
    const decorator = vi.fn();
    const decorated = mixinSoftDelete(BaseEntity, {
      decorators: [decorator],
    });
    const plain = mixinSoftDelete(BaseEntity);

    expect(decorated).not.toBe(plain);
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(decorated.prototype, "deletedAt");
  });

  it("supports disabling restrictive RLS policies via options", () => {
    const standalone = mixinSoftDelete({ policies: false });
    const withBase = mixinSoftDelete(BaseEntity, { policies: false });

    expect(EntitySchema.REGISTRY.get(standalone)?.meta.policies).toEqual([]);
    expect(EntitySchema.REGISTRY.get(withBase)?.meta.policies).toEqual([]);
  });
});
