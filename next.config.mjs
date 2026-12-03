/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // OVH's mutualized hosting only runs PHP (no Node.js process), so this
  // deploys as a static export: the editor, ink and shape recognition all
  // run client-side and work fully; only the live cross-device sync has no
  // backend to reach, and falls back to "Hors ligne" automatically.
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
