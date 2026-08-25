/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The pipeline uses Node-only libraries (pg, rss-parser); keep them external to the
  // server bundle so they are required at runtime rather than traced/bundled.
  serverExternalPackages: ["pg", "rss-parser", "@neondatabase/serverless"],
};

export default nextConfig;
