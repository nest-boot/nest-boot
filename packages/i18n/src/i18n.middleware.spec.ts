const mocks = vi.hoisted(() => ({
  handle: vi.fn(),
  setRequestContextValue: vi.fn(),
  setLanguage: vi.fn(),
}));

vi.mock("@nest-boot/request-context", () => ({
  RequestContext: {
    set: mocks.setRequestContextValue,
    setLanguage: mocks.setLanguage,
  },
}));

vi.mock("i18next", () => ({
  default: { name: "shared-i18next" },
}));

vi.mock("i18next-http-middleware", () => ({
  handle: mocks.handle,
}));

import type { Request, Response } from "express";
import i18next from "i18next";

import { I18N } from "./i18n.constants.js";
import { I18nMiddleware } from "./i18n.middleware.js";

describe("I18nMiddleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("stores the detected request instance before continuing", () => {
    const requestI18n = { language: "de" };
    const request = { i18n: requestI18n } as unknown as Request;
    const response = {} as Response;
    const next = vi.fn();
    mocks.handle.mockReturnValue(
      (_request: Request, _response: Response, handlerNext: () => void) => {
        handlerNext();
      },
    );

    const middleware = new I18nMiddleware(i18next);
    middleware.use(request, response, next);

    expect(mocks.setRequestContextValue).toHaveBeenCalledWith(
      I18N,
      requestI18n,
    );
    expect(mocks.setLanguage).toHaveBeenCalledWith("de");
    expect(next).toHaveBeenCalledOnce();
  });
});
