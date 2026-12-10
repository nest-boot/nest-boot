import {
  Controller,
  Get,
  SetMetadata,
  UseGuards,
  VERSION_NEUTRAL,
} from "@nestjs/common";
import {
  GUARDS_METADATA,
  PATH_METADATA,
  VERSION_METADATA,
} from "@nestjs/common/constants.js";

import { Public } from "../decorators/public.decorator.js";
import { configureController } from "./configure-controller.util.js";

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

@Controller({ path: "/base", version: VERSION_NEUTRAL })
@UseGuards(BaseGuard)
class SampleController {
  @Get()
  get() {
    return "ok";
  }
}

describe("configureController", () => {
  it("returns the base controller unchanged when neither path nor decorators are provided", () => {
    expect(configureController(SampleController)).toBe(SampleController);
    expect(configureController(SampleController, {})).toBe(SampleController);
    expect(configureController(SampleController, { decorators: [] })).toBe(
      SampleController,
    );
  });

  it("creates isolated subclasses with custom path and decorators without mutating base metadata", () => {
    const Custom = configureController(SampleController, {
      path: "/custom",
      decorators: [Public(), UseGuards(ExtraGuard), SetMetadata("tag", "v1")],
    });

    expect(Custom).not.toBe(SampleController);
    expect(Custom.name).toBe("SampleController");
    expect(Object.getPrototypeOf(Custom)).toBe(SampleController);
    expect(Reflect.getMetadata(PATH_METADATA, Custom)).toBe("/custom");
    expect(Reflect.getMetadata(VERSION_METADATA, Custom)).toBe(VERSION_NEUTRAL);
    expect(Reflect.getMetadata("tag", Custom)).toBe("v1");
    expect(Reflect.getMetadata(GUARDS_METADATA, Custom)).toEqual([
      BaseGuard,
      ExtraGuard,
    ]);

    expect(Reflect.getMetadata(PATH_METADATA, SampleController)).toBe("/base");
    expect(Reflect.getMetadata("tag", SampleController)).toBeUndefined();
    expect(Reflect.getMetadata(GUARDS_METADATA, SampleController)).toEqual([
      BaseGuard,
    ]);
  });

  it("supports array route paths and rejects invalid options or replacing decorators", () => {
    const Multi = configureController(SampleController, {
      path: ["/a", "/b"],
    });
    expect(Reflect.getMetadata(PATH_METADATA, Multi)).toEqual(["/a", "/b"]);

    expect(() =>
      configureController(SampleController, { path: 123 as unknown as string }),
    ).toThrow("Controller path must be a string or an array of strings");

    expect(() =>
      configureController(SampleController, {
        path: ["/ok", 1 as unknown as string],
      }),
    ).toThrow("Controller path must be a string or an array of strings");

    expect(() =>
      configureController(SampleController, {
        decorators: ["bad" as unknown as ClassDecorator],
      }),
    ).toThrow("Controller decorators must be an array of class decorators");

    const replacingDecorator = ((target: new () => object) =>
      class extends target {}) as unknown as ClassDecorator;
    expect(() =>
      configureController(SampleController, {
        decorators: [replacingDecorator],
      }),
    ).toThrow("Controller decorators cannot replace the controller class");
  });
});
