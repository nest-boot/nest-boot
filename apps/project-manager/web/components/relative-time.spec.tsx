// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import en from "../../locales/en/common.json";
import zh from "../../locales/zh/common.json";
import { RelativeTime } from "./relative-time.js";

const i18n = createInstance();
beforeEach(async () => {
  await i18n.init({
    lng: "en",
    resources: { en: { common: en }, zh: { common: zh } },
  });
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-12T00:00:00Z"));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function show(value: string) {
  return render(
    <I18nextProvider i18n={i18n}>
      <RelativeTime value={value} timeZone="Asia/Shanghai" />
    </I18nextProvider>,
  );
}

it("switches with the interface language and ticks at the next minute", async () => {
  const value = "2026-01-11T23:59:01Z";
  const view = show(value);
  const time = screen.getByText("Just now");
  expect(time.getAttribute("datetime")).toBe(value);
  await act(async () => {
    await i18n.changeLanguage("zh");
  });
  expect(time.textContent).toBe("刚刚");
  expect(time.title).toContain("07:59");
  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(time.textContent).toBe("1分钟前");
  await act(async () => {
    await i18n.changeLanguage("en");
  });
  expect(time.textContent).toBe("1 minute ago");
  view.unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it.each([
  ["2026-01-11T23:01:00Z", "59 minutes ago"],
  ["2026-01-11T23:00:00Z", "1 hour ago"],
  ["2026-01-11T00:00:00Z", "1 day ago"],
  ["2026-01-05T00:00:01Z", "6 days ago"],
  ["2026-01-05T00:00:00Z", "Jan 5"],
  ["2025-12-31T16:00:00Z", "Jan 1"],
  ["2025-12-31T15:59:59Z", "Dec 31, 2025"],
])("formats %s in the workspace time zone", (value, label) => {
  show(value);
  expect(screen.getByText(label).tagName).toBe("TIME");
});
