import type { GraphiQLOptions } from "../interfaces/graphi-ql-options.interface.js";

/**
 * Render the GraphiQL editor with an SSE-capable client.
 * @param options - Editor options and endpoint.
 * @returns An HTML page.
 */
export function renderGraphiQL(options: GraphiQLOptions): string {
  const { url = "/graphql", headers = {}, ...editor } = options;
  const config = JSON.stringify({
    url,
    headers,
    editor: {
      defaultEditorToolsVisibility: true,
      shouldPersistHeaders: true,
      ...editor,
    },
  }).replaceAll("<", "\\u003c");
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>GraphiQL</title>
    <style>body { margin: 0 } #graphiql { height: 100dvh }</style>
    <link rel="stylesheet" href="https://esm.sh/graphiql@6.1.1/dist/style.css" crossorigin>
    <script type="importmap">
      {
        "imports": {
          "react": "https://esm.sh/react@19.3.1",
          "react/": "https://esm.sh/react@19.3.1/",
          "react-dom": "https://esm.sh/react-dom@19.3.1",
          "react-dom/": "https://esm.sh/react-dom@19.3.1/",
          "graphiql": "https://esm.sh/graphiql@6.1.1?standalone&external=react,react-dom,@graphiql/react,graphql",
          "graphiql/setup-workers/esm.sh": "https://esm.sh/graphiql@6.1.1/setup-workers/esm.sh?deps=@graphiql/react@1.2.0",
          "@graphiql/react": "https://esm.sh/@graphiql/react@1.2.0?standalone&external=react,react-dom,graphql,@graphiql/toolkit,@emotion/is-prop-valid",
          "@graphiql/toolkit": "https://esm.sh/@graphiql/toolkit@1.1.0?standalone&external=graphql",
          "graphql": "https://esm.sh/graphql@17.1.0",
          "graphql-sse": "https://cdn.jsdelivr.net/npm/graphql-sse@2.6.4/lib/client.mjs",
          "@emotion/is-prop-valid": "data:text/javascript,"
        }
      }
    </script>
  </head>
  <body>
    <div id="graphiql">Loading...</div>
    <script type="module">
      import React from "react";
      import { createRoot } from "react-dom/client";
      import { GraphiQL } from "graphiql";
      import { createTransport } from "@graphiql/toolkit";
      import { createClient } from "graphql-sse";
      import "graphiql/setup-workers/esm.sh";

      const { url, headers, editor } = ${config};
      const transport = {
        url, method: "POST", supportedMethods: ["POST"],
        send(request) {
          // The toolkit passes only operation parameters to subscriptionClient.
          const merged = new Headers(headers);
          for (const [key, value] of Object.entries(request.headers ?? {})) merged.set(key, value);
          const subscriptionClient = createClient({ url, headers: Object.fromEntries(merged) });
          return createTransport({ url, headers, subscriptionClient, supportedMethods: ["POST"] }).send(request);
        },
      };
      createRoot(document.getElementById("graphiql")).render(
        React.createElement(GraphiQL, { transport, ...editor }),
      );
    </script>
  </body>
</html>`;
}
