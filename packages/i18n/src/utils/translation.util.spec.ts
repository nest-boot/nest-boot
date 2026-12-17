import { RequestContext } from "@nest-boot/request-context";
import i18next from "i18next";

import { I18N } from "../i18n.constants.js";
import { t, translation } from "./translation.util.js";

describe("translation", () => {
  beforeEach(async () => {
    await i18next.init({
      lng: "en",
      resources: {
        en: { translation: { greeting: "Hello", welcome: "Hello {{name}}" } },
      },
    });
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

  it("uses the global instance when no request-scoped i18n instance is active and exposes t as an alias", async () => {
    expect(t).toBe(translation);
    expect(RequestContext.isActive()).toBe(false);
    expect(translation(["missing", "greeting"])).toBe("Hello");
    expect(t("welcome", { name: "Ada" })).toBe("Hello Ada");

    await RequestContext.run(
      () => {
        expect(translation("greeting")).toBe("Hello");
      },
      { type: "test" },
    );
  });
});
