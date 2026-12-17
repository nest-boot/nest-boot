import { InjectI18n } from "./decorators/index.js";
import { I18N } from "./i18n.constants.js";
import { I18nModule } from "./i18n.module.js";
import * as publicApi from "./index.js";
import { t, translation } from "./utils/index.js";

describe("public API", () => {
  it("exports the i18n module, decorator, token, and translation helpers without internal collaborators", () => {
    expect(publicApi.I18N).toBe(I18N);
    expect(publicApi.I18nModule).toBe(I18nModule);
    expect(publicApi.InjectI18n).toBe(InjectI18n);
    expect(publicApi.t).toBe(t);
    expect(publicApi.translation).toBe(translation);
    expect(publicApi).not.toHaveProperty("I18nMiddleware");
    expect(publicApi).not.toHaveProperty("I18nCoreModule");
  });
});
