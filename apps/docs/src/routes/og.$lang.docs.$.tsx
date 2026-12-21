import chineseFont from "@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-400-normal.woff2?inline";
import { createFileRoute } from "@tanstack/react-router";
import { ImageResponse } from "takumi-js/response";
import { i18n } from "../lib/i18n.js";
import { source } from "../lib/source.js";

export const Route = createFileRoute("/og/$lang/docs/$")({
  server: {
    handlers: {
      GET: ({ params }) => {
        const parts = params._splat?.split("/");
        if (
          parts?.pop() !== "image.webp" ||
          !i18n.languages.some((lang) => lang === params.lang)
        )
          return new Response(null, { status: 404 });
        const page = source.getPage(parts, params.lang);
        if (!page) return new Response(null, { status: 404 });

        return new ImageResponse(
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              flexDirection: "column",
              background: "#0d0d0d",
              color: "white",
              padding: 64,
              borderBottom: "10px solid #58385a",
            }}
          >
            <div style={{ fontSize: 60, fontWeight: 800, lineHeight: 1.2 }}>
              {page.data.title}
            </div>
            <div
              style={{
                fontSize: 34,
                color: "#ccc",
                lineHeight: 1.35,
                marginTop: 24,
              }}
            >
              {page.data.description}
            </div>
            <div
              style={{
                fontSize: 42,
                fontWeight: 600,
                marginTop: "auto",
                color: "#ff96ff",
              }}
            >
              Nest Boot
            </div>
          </div>,
          {
            width: 1200,
            height: 630,
            fonts: params.lang === "zh-Hans" ? [chineseFont] : undefined,
            format: "webp",
          },
        );
      },
    },
  },
});
