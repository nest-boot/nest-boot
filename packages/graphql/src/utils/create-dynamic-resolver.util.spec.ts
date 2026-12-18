import { SetMetadata, UseGuards } from "@nestjs/common";
import {
  ENTRY_PROVIDER_WATERMARK,
  GUARDS_METADATA,
} from "@nestjs/common/constants.js";

import { Field } from "../decorators/field.decorator.js";
import { ObjectType } from "../decorators/object-type.decorator.js";
import { Query } from "../decorators/query.decorator.js";
import { Resolver } from "../decorators/resolver.decorator.js";
import { createDynamicResolver } from "./create-dynamic-resolver.util.js";

class BaseGuard {
  canActivate() {
    return true;
  }
}

class ExtraGuard {
  canActivate() {
    return true;
  }
}

@ObjectType()
class SampleNode {
  @Field(() => String)
  name!: string;
}

@Resolver(() => SampleNode)
@UseGuards(BaseGuard)
class SampleResolver {
  @Query(() => Boolean)
  sampleOk(): boolean {
    return true;
  }
}

describe("createDynamicResolver", () => {
  it("returns the base resolver unchanged when no decorators are provided", () => {
    expect(createDynamicResolver(SampleResolver)).toBe(SampleResolver);
    expect(createDynamicResolver(SampleResolver, [])).toBe(SampleResolver);
  });

  it("creates an isolated subclass with decorators without mutating the base resolver", () => {
    const Configured = createDynamicResolver(SampleResolver, [
      UseGuards(ExtraGuard),
      SetMetadata("role", "admin"),
    ]);

    expect(Configured).not.toBe(SampleResolver);
    expect(Configured.name).toBe("SampleResolver");
    expect(Object.getPrototypeOf(Configured)).toBe(SampleResolver);
    expect(Reflect.getMetadata(ENTRY_PROVIDER_WATERMARK, Configured)).toBe(
      true,
    );
    expect(Reflect.getMetadata("role", Configured)).toBe("admin");
    expect(Reflect.getMetadata(GUARDS_METADATA, Configured)).toEqual([
      BaseGuard,
      ExtraGuard,
    ]);

    expect(Reflect.getMetadata("role", SampleResolver)).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, SampleResolver)).toEqual([
      BaseGuard,
    ]);
  });

  it("rejects decorators that replace the class", () => {
    const replacingDecorator = ((target: new () => object) =>
      class extends target {}) as unknown as ClassDecorator;
    expect(() =>
      createDynamicResolver(SampleResolver, [replacingDecorator]),
    ).toThrow("Resolver decorators cannot replace the resolver class");
  });
});
