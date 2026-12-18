import { ConfigService } from "@nest-boot/config";
import {
  type DynamicModule,
  Injectable,
  Module,
  type Type,
} from "@nestjs/common";
import { Test, type TestingModule } from "@nestjs/testing";
import { Liquid } from "liquidjs";

import { ViewModule } from "./view.module.js";

@Injectable()
class LiquidConsumer {
  constructor(readonly liquid: Liquid) {}
}

@Module({
  imports: [ViewModule],
  providers: [LiquidConsumer],
})
class FeatureModule {}

describe("ViewModule", () => {
  const modules: TestingModule[] = [];

  afterEach(async () => {
    await Promise.all(modules.splice(0).map((module) => module.close()));
  });

  it("provides Liquid with default options, HTML escaping, and feature exports", async () => {
    const module = await compile(ViewModule);
    const liquid = module.get(Liquid);

    expect(liquid).toBeInstanceOf(Liquid);
    expect(module.get(LiquidConsumer).liquid).toBe(liquid);
    expect(liquid.options).toMatchObject({
      root: ["views/"],
      partials: ["views/partials/"],
      layouts: ["views/layouts/"],
      extname: ".liquid",
      outputEscape: expect.any(Function),
    });
    await expect(
      liquid.parseAndRender("Hello, {{ name | upcase }}!", {
        name: "Nest Boot",
      }),
    ).resolves.toBe("Hello, NEST BOOT!");

    const html = '<img src=x onerror="alert(1)">';
    await expect(liquid.parseAndRender("{{ html }}", { html })).resolves.toBe(
      "&lt;img src=x onerror=&#34;alert(1)&#34;&gt;",
    );
    await expect(
      liquid.parseAndRender("{{ html | raw }}", { html }),
    ).resolves.toBe(html);
  });

  it.each([
    [true, undefined, true],
    [false, undefined, false],
    [true, false, false],
    [false, true, true],
  ] as const)(
    "resolves the template cache (production=%s, cache=%s)",
    async (isProduction, cache, expected) => {
      const module = await Test.createTestingModule({
        imports: [ViewModule.forRoot({ cache })],
      })
        .overrideProvider(ConfigService)
        .useValue({ isProduction })
        .compile();
      modules.push(module);
      expect(Boolean(module.get(Liquid).options.cache)).toBe(expected);
    },
  );

  it("creates Liquid with synchronous registration options and exports it", async () => {
    const module = await compile(
      ViewModule.forRoot({
        root: ["templates/"],
        partials: ["templates/includes/"],
        layouts: ["templates/layouts/"],
        extname: ".html",
        strictVariables: true,
        outputEscape: "json",
      }),
    );
    const liquid = module.get(Liquid);

    expect(module.get(LiquidConsumer).liquid).toBe(liquid);
    expect(liquid.options).toMatchObject({
      root: ["templates/"],
      partials: ["templates/includes/"],
      layouts: ["templates/layouts/"],
      extname: ".html",
      strictVariables: true,
    });
    await expect(
      liquid.parseAndRender("{{ value }}", { value: 'a"b' }),
    ).resolves.toBe('"a\\"b"');
  });

  it("creates Liquid with asynchronous registration options and exports it", async () => {
    const useFactory = vi.fn(() =>
      Promise.resolve({
        cache: true,
        extname: ".template",
        globals: { product: "Nest Boot" },
      }),
    );
    const module = await compile(ViewModule.forRootAsync({ useFactory }));
    const liquid = module.get(Liquid);

    expect(useFactory).toHaveBeenCalledOnce();
    expect(module.get(LiquidConsumer).liquid).toBe(liquid);
    expect(liquid.options).toMatchObject({
      root: ["views/"],
      partials: ["views/partials/"],
      layouts: ["views/layouts/"],
      extname: ".template",
      globals: { product: "Nest Boot" },
    });
    expect(liquid.options.cache).toBeDefined();
  });

  /**
   * Compiles a Nest testing module with the given ViewModule registration and FeatureModule.
   * @param viewModule - View module registration to test.
   * @returns Compiled Nest testing module.
   */
  async function compile(
    viewModule: DynamicModule | Type,
  ): Promise<TestingModule> {
    const module = await Test.createTestingModule({
      imports: [viewModule, FeatureModule],
    }).compile();
    modules.push(module);
    return module;
  }
});
