import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import type { ReactNode } from "react";

import css from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Request trace · Nest Boot" },
    ],
    links: [{ rel: "stylesheet", href: css }],
  }),
  shellComponent: Document,
});

/**
 * Renders the Start document shell.
 * @param props - Shell properties.
 * @param props.children - Active route.
 * @returns HTML document.
 */
function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
