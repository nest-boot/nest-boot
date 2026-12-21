import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
  useRouterState,
} from "@tanstack/react-router";
import { i18n } from "../lib/i18n.js";
import "../global.css";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Nest Boot" },
    ],
  }),
  component: Root,
  notFoundComponent: () => (
    <main className="m-auto">
      <h1>404</h1>
      <a href="/">Nest Boot</a>
    </main>
  ),
});

function Root() {
  const locale = useRouterState({
    select: (state) => state.location.pathname.split("/")[1],
  });
  return (
    <html
      lang={
        i18n.languages.find((lang) => lang === locale) ?? i18n.defaultLanguage
      }
      suppressHydrationWarning
    >
      <head>
        <HeadContent />
      </head>
      <body className="flex flex-col min-h-screen">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
