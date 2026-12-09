import { createMDX } from "fumadocs-mdx/next";

const withMDX = createMDX();

/** @type {import('next').NextConfig} */
const config = {
  serverExternalPackages: ["takumi-js"],
  reactStrictMode: true,
  async rewrites() {
    return [
      {
        source: "/:lang(en|zh-Hans)/docs.mdx",
        destination: "/llms.mdx/:lang",
      },
      {
        source: "/:lang(en|zh-Hans)/docs/:path*.mdx",
        destination: "/llms.mdx/:lang/:path*",
      },
      {
        source: "/docs.mdx",
        destination: "/llms.mdx/en",
      },
      {
        source: "/docs/:path*.mdx",
        destination: "/llms.mdx/en/:path*",
      },
    ];
  },
};

export default withMDX(config);
