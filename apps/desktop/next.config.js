/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'export',
  distDir: 'out',
  images: {
    unoptimized: true,
  },
  // Tauri doesn't support SSR
  experimental: {
    // Required for Tauri
  },
};

module.exports = nextConfig;
