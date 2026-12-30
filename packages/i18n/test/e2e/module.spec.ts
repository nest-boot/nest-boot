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
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import i18next, { type i18n } from "i18next";
import request from "supertest";

import { I18N, I18nModule, InjectI18n, translation } from "../../src/index.js";

@Controller("translations")
class TranslationController {
  constructor(@InjectI18n() private readonly i18n: i18n) {}

  @Get()
  translate(): TranslationResponse {
    return {
      injected: this.i18n.t("greeting"),
      language: RequestContext.getLanguage(),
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

  beforeEach(() => {
    vi.spyOn(process, "cwd").mockReturnValue(
      join(import.meta.dirname, "../fixtures"),
    );
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("isolates the default English application from a multilingual application", async () => {
    const multilingual = await createApp(
      I18nModule.forRoot({ languages: ["en", "de"] }),
    );
    const english = await createApp(I18nModule);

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

    const fallback = await request(english.getHttpServer())
      .get("/translations")
      .set("accept-language", "de")
      .expect(200);
    expect(fallback.body).toEqual({
      injected: "Hello",
      language: "en",
      requestScoped: "Hello",
    });
  });

  it("uses a configured regional translation before the base language", async () => {
    const app = await createApp(
      I18nModule.forRoot({ languages: ["en", "de", "de-AT"] }),
    );

    const [austrian, german] = await Promise.all(
      ["de-AT", "de-DE"].map((language) =>
        request(app.getHttpServer())
          .get("/translations")
          .set("accept-language", language)
          .expect(200),
      ),
    );

    expect(austrian.body).toMatchObject({ requestScoped: "Grüß Gott" });
    expect(german.body).toMatchObject({ requestScoped: "Hallo" });
  });

  it("uses the application language in workers and isolates scoped overrides", async () => {
    const app = await createApp(
      I18nModule.forRoot({ languages: ["en", "de"], fallbackLanguage: "de" }),
    );
    await RequestContext.run(
      async () => {
        expect(RequestContext.getLanguage()).toBe("de");
        expect(translation("greeting")).toBe("Hallo");
        await RequestContext.run(() => {
          RequestContext.setLanguage("en");
          expect(translation("greeting")).toBe("Hello");
          expect(translation("greeting", { lng: "de" })).toBe("Hallo");
        });
        expect(translation("greeting")).toBe("Hallo");
      },
      { type: "queue", moduleRef: app.get(ModuleRef) },
    );
  });

  it("resolves command and queue translations per application without replacing the global instance", async () => {
    await i18next.init({
      lng: "en",
      resources: { en: { translation: { greeting: "Standalone" } } },
    });
    const english = await createApp(I18nModule.forRoot());
    const german = await createApp(I18nModule.forRoot({ languages: ["de"] }));

    const messages = await Promise.all([
      RequestContext.run(() => translation("greeting"), {
        type: "command",
        moduleRef: english.get(ModuleRef),
      }),
      RequestContext.run(() => translation("greeting"), {
        type: "queue",
        moduleRef: german.get(ModuleRef),
      }),
    ]);

    expect(messages).toEqual(["Hello", "Hallo"]);
    expect(translation("greeting")).toBe("Standalone");
  });

  it("uses the first language and namespace when no defaults are supplied", async () => {
    const app = await createApp(
      I18nModule.forRoot({
        languages: ["de", "en"],
        namespaces: ["account", "common"],
      }),
    );

    const response = await request(app.getHttpServer())
      .get("/translations")
      .set("accept-language", "fr")
      .expect(200);

    expect(response.body).toEqual({
      injected: "Willkommen",
      language: "de",
      requestScoped: "Willkommen",
    });
  });

  it("honors explicit defaults in an asynchronously registered module", async () => {
    const app = await createApp(
      I18nModule.forRootAsync({
        useFactory: () =>
          Promise.resolve({
            languages: ["de", "en"],
            namespaces: ["account", "common"],
            fallbackLanguage: "en",
            defaultNamespace: "common",
          }),
      }),
    );
    const response = await request(app.getHttpServer())
      .get("/translations")
      .expect(200);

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
