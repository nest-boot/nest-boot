import { RequestContext } from "@nest-boot/request-context";
import i18next from "i18next";

import { I18N } from "../i18n.constants.js";
import { getDefaultI18nInstance } from "./get-default-i18n-instance.util.js";
import { setDefaultI18nInstance } from "./set-default-i18n-instance.util.js";
import { t, translation } from "./translation.util.js";

describe("translation", () => {
  beforeEach(async () => {
    setDefaultI18nInstance(undefined);
    await i18next.init({
      lng: "en",
      resources: {
        en: { translation: { greeting: "Hello", welcome: "Hello {{name}}" } },
      },
    });
  });

  afterEach(() => {
    setDefaultI18nInstance(undefined);
  });

  it("prefers the module-initialized fallback instance over the global singleton outside RequestContext", async () => {
    const moduleInstance = i18next.createInstance();
    await moduleInstance.init({
      lng: "en",
      resources: { en: { translation: { greeting: "Module Hello" } } },
    });
    setDefaultI18nInstance(moduleInstance);

    expect(getDefaultI18nInstance()).toBe(moduleInstance);
    expect(translation("greeting")).toBe("Module Hello");
  });

  it("uses the request-scoped i18n instance", async () => {
    const instance = i18next.createInstance();
    await instance.init({
      lng: "en",
      resources: { de: { translation: { greeting: "Hallo" } } },
    });

    await RequestContext.run(
      () => {
        RequestContext.set(I18N, instance);
        expect(translation("greeting", { lng: "de" })).toBe("Hallo");
      },
      { type: "test" },
    );
  });

  it("uses the global instance outside a request context", () => {
    expect(RequestContext.isActive()).toBe(false);
    expect(translation(["missing", "greeting"])).toBe("Hello");
    expect(t("welcome", { name: "Ada" })).toBe("Hello Ada");
  });

  it("uses the global instance when the active context has no i18n instance", async () => {
    await RequestContext.run(
      () => {
        expect(translation("greeting")).toBe("Hello");
      },
      { type: "test" },
    );
  });

  it("exports t as an alias", () => {
    expect(t).toBe(translation);
  });
});
