import type { NextConfig } from "next";

const config: NextConfig = {
  basePath: "/ucs",
  devIndicators: false,
  outputFileTracingIncludes: {
    "/krds/inspector/api/*": ["./inspector/dist/**/*", "./inspector/package.json", "./inspector/rules/**/*", "./node_modules/{playwright,playwright-core,axe-core,pngjs}/**/*"],
  },
  outputFileTracingExcludes: {
    "/*": ["./.ucs-local/**/*", "./test-results/**/*"],
  },
  experimental: {
    // Six optional images up to 5 MiB each plus text and multipart boundaries.
    serverActions: { bodySizeLimit: "32mb" },
  },
  async redirects() {
    return [
      { source: "/index.html", destination: "/", permanent: false },
      { source: "/project", destination: "/projects", permanent: false },
      { source: "/sub/project.html", destination: "/projects", permanent: false },
      { source: "/sub/about.html", destination: "/about", permanent: false },
      { source: "/sub/krds.html", destination: "/krds", permanent: false },
    ];
  },
};

export default config;
