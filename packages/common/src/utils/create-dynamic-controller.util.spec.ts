import { SetMetadata } from "@nestjs/common";

import { createDynamicController } from "./create-dynamic-controller.util.js";

describe("createDynamicController", () => {
  it("creates a named subclass of an abstract controller", () => {
    abstract class Base {}
    const controller = createDynamicController(Base, [], "NamedController");
    expect(controller.name).toBe("NamedController");
    expect(new controller()).toBeInstanceOf(Base);
  });

  it("decorates each registration independently and leaves the base class unchanged", () => {
    class Base {}
    const First = createDynamicController(Base, [SetMetadata("tag", "first")]);
    const Second = createDynamicController(Base);

    expect(First.name).toBe(Base.name);
    expect(Second).not.toBe(Base);
    expect(Reflect.getMetadata("tag", First)).toBe("first");
    expect(Reflect.getMetadata("tag", Second)).toBeUndefined();
    expect(Reflect.getMetadata("tag", Base)).toBeUndefined();
  });

  it("preserves metadata through a replacement subclass", () => {
    class Base {}
    const extend = ((target: typeof Base) =>
      class extends target {}) as ClassDecorator;
    const controller = createDynamicController(Base, [
      SetMetadata("before", true),
      extend,
      SetMetadata("after", true),
    ]);
    expect(Reflect.getMetadata("before", controller)).toBe(true);
    expect(Reflect.getOwnMetadata("after", controller)).toBe(true);
  });

  it("rejects a replacement that would discard earlier decorators", () => {
    class Base {}
    class UnrelatedRegistration extends Base {}
    expect(() =>
      createDynamicController(Base, [
        SetMetadata("protected", true),
        (() => UnrelatedRegistration) as ClassDecorator,
      ]),
    ).toThrow(TypeError);
  });
});
