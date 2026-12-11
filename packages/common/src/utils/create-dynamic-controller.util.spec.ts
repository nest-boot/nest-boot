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
    const First = createDynamicController(Base, [
      (target) => target,
      SetMetadata("tag", "first"),
    ]);
    const Second = createDynamicController(Base);

    expect(First.name).toBe(Base.name);
    expect(Second).not.toBe(Base);
    expect(Reflect.getMetadata("tag", First)).toBe("first");
    expect(Reflect.getMetadata("tag", Second)).toBeUndefined();
    expect(Reflect.getMetadata("tag", Base)).toBeUndefined();
  });

  it("rejects replacement subclasses before applying later decorators", () => {
    class Base {}
    const replace = ((target: typeof Base) =>
      class extends target {}) as ClassDecorator;
    const next = vi.fn();

    expect(() => createDynamicController(Base, [replace, next])).toThrow(
      "Controller decorators cannot replace the class",
    );
    expect(next).not.toHaveBeenCalled();
  });
});
