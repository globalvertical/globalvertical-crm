/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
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
