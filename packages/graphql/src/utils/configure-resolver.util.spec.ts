import { SetMetadata, UseGuards } from "@nestjs/common";
import {
  ENTRY_PROVIDER_WATERMARK,
  GUARDS_METADATA,
} from "@nestjs/common/constants.js";
import { Field, ObjectType, Query, Resolver } from "@nestjs/graphql";

import { configureResolver } from "./configure-resolver.util.js";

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

describe("configureResolver", () => {
  it("returns the base resolver unchanged when no decorators are provided", () => {
    expect(configureResolver(SampleResolver)).toBe(SampleResolver);
    expect(configureResolver(SampleResolver, {})).toBe(SampleResolver);
    expect(configureResolver(SampleResolver, { decorators: [] })).toBe(
      SampleResolver,
    );
  });

  it("creates an isolated subclass with decorators without mutating the base resolver", () => {
    const Configured = configureResolver(SampleResolver, {
      decorators: [UseGuards(ExtraGuard), SetMetadata("role", "admin")],
    });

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

  it("rejects invalid decorators and decorators that replace the class", () => {
    expect(() =>
      configureResolver(SampleResolver, {
        decorators: ["bad" as unknown as ClassDecorator],
      }),
    ).toThrow("Resolver decorators must be an array of class decorators");

    const replacingDecorator = ((target: new () => object) =>
      class extends target {}) as unknown as ClassDecorator;
    expect(() =>
      configureResolver(SampleResolver, {
        decorators: [replacingDecorator],
      }),
    ).toThrow("Resolver decorators cannot replace the resolver class");
  });
});
