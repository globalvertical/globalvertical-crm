/** @type {import('next').NextConfig} */
const nextConfig = {
  // `next start` cannot consume a standalone build, so long-running cloud hosts
  // (Render) build without it; local/Docker keeps the standalone output.
  ...(process.env.CLOUD_DEPLOY === '1' ? {} : { output: 'standalone' }),
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ['pdfkit', 'bcryptjs', 'web-push', 'sharp'],
    outputFileTracingIncludes: {
      '/api/customers/**': ['./node_modules/sharp/**/*', './node_modules/@img/**/*', './public/fonts/**/*', './public/brand/**/*']
    }
  },
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: false }
};

export default nextConfig;
