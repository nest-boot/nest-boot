import { EntitySchema } from "@mikro-orm/core";

import { BaseEntity } from "../entities/base.entity.js";
import { mixinPosition } from "./mixin-position.util.js";

describe("mixinPosition", () => {
  it("caches the default mixin per base class", () => {
    const first = mixinPosition(BaseEntity);
    const second = mixinPosition(BaseEntity);

    expect(first).toBe(second);
    expect(first.name).toBe("BaseEntityWithPosition");
    expect(Object.getPrototypeOf(first)).toBe(BaseEntity);
    expect(EntitySchema.REGISTRY.get(first)?.meta.abstract).toBe(true);
  });

  it("applies custom decorators to position without mutating cached mixins", () => {
    const decorator = vi.fn();
    const decorated = mixinPosition(BaseEntity, {
      decorators: [decorator],
    });
    const plain = mixinPosition(BaseEntity);

    expect(decorated).not.toBe(plain);
    expect(decorator).toHaveBeenCalledTimes(1);
    expect(decorator).toHaveBeenCalledWith(decorated.prototype, "position");
  });

  it("rejects base classes that do not extend BaseEntity", () => {
    class PlainClass {}

    expect(() => mixinPosition(PlainClass as never)).toThrow(/BaseEntity/);
  });
});
