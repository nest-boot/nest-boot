import { join } from "node:path";

import { RequestContext } from "@nest-boot/request-context";
import {
  Controller,
  type DynamicModule,
  Get,
  type INestApplication,
  Module,
  type Type,
} from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { BackendModule, i18n } from "i18next";
import request from "supertest";

import { I18N, I18nModule, InjectI18n, translation } from "../../src/index.js";

@Controller("translations")
class TranslationController {
  constructor(@InjectI18n() private readonly i18n: i18n) {}

  @Get()
  translate(): TranslationResponse {
    return {
      injected: this.i18n.t("greeting"),
      language: RequestContext.get<i18n>(I18N)?.language,
      requestScoped: translation("greeting"),
    };
  }
}

interface TranslationResponse {
  injected: string;
  language?: string;
  requestScoped: string;
}

@Module({
  imports: [I18nModule],
  controllers: [TranslationController],
})
class FeatureModule {}

describe("I18nModule - e2e", () => {
  const apps: INestApplication[] = [];

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("isolates bare I18nModule from resources configured by an earlier or concurrent application", async () => {
    const configuredApp = await createApp(I18nModule.forRoot(createOptions()));
    const defaultApp = await createApp(I18nModule);

    const configuredResponse = await request(configuredApp.getHttpServer())
      .get("/translations")
      .set("accept-language", "de")
      .expect(200);
    const defaultGermanResponse = await request(defaultApp.getHttpServer())
      .get("/translations")
      .set("accept-language", "de")
      .expect(200);
    const defaultFallbackResponse = await request(defaultApp.getHttpServer())
      .get("/translations")
      .expect(200);

    expect(configuredResponse.body).toEqual({
      injected: "Hello",
      language: "de",
      requestScoped: "Hallo",
    });
    expect(defaultGermanResponse.body).toEqual({
      injected: "greeting",
      language: "en",
      requestScoped: "greeting",
    });
    expect(defaultFallbackResponse.body).toEqual({
      injected: "greeting",
      language: "en",
      requestScoped: "greeting",
    });
  });

  it("loads common.json from the application root and preloads only supported languages", async () => {
    vi.spyOn(process, "cwd").mockReturnValue(
      join(import.meta.dirname, "../fixtures"),
    );
    const english = await createApp(I18nModule.forRoot());
    const multilingual = await createApp(
      I18nModule.forRoot({ supportedLngs: ["en", "de"] }),
    );

    expect(english.get<i18n>(I18N).t("greeting")).toBe("Hello");
    expect(english.get<i18n>(I18N).hasResourceBundle("de", "common")).toBe(
      false,
    );
    expect(multilingual.get<i18n>(I18N).t("greeting", { lng: "de" })).toBe(
      "Hallo",
    );

    const response = await request(multilingual.getHttpServer())
      .get("/translations")
      .set("accept-language", "de-DE")
      .expect(200);

    expect(response.body).toMatchObject({
      injected: "Hello",
      requestScoped: "Hallo",
    });
  });

  it("preloads translations from an asynchronous backend before serving requests", async () => {
    const backend: BackendModule = {
      type: "backend",
      init: vi.fn(),
      read(language, _namespace, callback) {
        queueMicrotask(() => {
          callback(null, { greeting: language === "de" ? "Hallo" : "Hello" });
        });
      },
    };
    const app = await createApp(
      I18nModule.forRoot({ plugins: [backend], supportedLngs: ["en", "de"] }),
    );

    expect(app.get<i18n>(I18N).t("greeting", { lng: "de" })).toBe("Hallo");
    const response = await request(app.getHttpServer())
      .get("/translations")
      .set("accept-language", "de")
      .expect(200);

    expect(response.body).toEqual({
      injected: "Hello",
      language: "de",
      requestScoped: "Hallo",
    });
  });

  it("initializes an asynchronously registered module", async () => {
    const useFactory = vi.fn(() => Promise.resolve(createOptions()));
    const app = await createApp(I18nModule.forRootAsync({ useFactory }));

    const response = await request(app.getHttpServer())
      .get("/translations")
      .expect(200);

    expect(useFactory).toHaveBeenCalledOnce();
    expect(response.body).toEqual({
      injected: "Hello",
      language: "en",
      requestScoped: "Hello",
    });
  });

  /**
   * Returns initialized test application and its exposed dependencies.
   * @param i18nModule - Internationalization module registration to test.
   * @returns Initialized test application and its exposed dependencies.
   */
  async function createApp(
    i18nModule: DynamicModule | Type,
  ): Promise<INestApplication> {
    const moduleRef = await Test.createTestingModule({
      imports: [i18nModule, FeatureModule],
    }).compile();
    const app = moduleRef.createNestApplication();
    apps.push(app);
    await app.init();

    return app;
  }
});

/**
 * Returns options configured for the test.
 * @returns Options configured for the test.
 */
function createOptions() {
  return {
    detection: {
      caches: [],
      order: ["header"],
    },
    supportedLngs: ["en", "de"],
    lng: "en",
    resources: {
      de: { common: { greeting: "Hallo" } },
      en: { common: { greeting: "Hello" } },
    },
  };
}
