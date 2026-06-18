import type { NextConfig } from 'next'
import { withSentryConfig } from '@sentry/nextjs'

const nextConfig: NextConfig = {
  // Top-level in Next.js 15+ (was experimental.serverComponentsExternalPackages in v14)
  serverExternalPackages: ['bullmq', 'ioredis', '@prisma/client'],
  experimental: {
    optimizePackageImports: ['socket.io-client'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: process.env.R2_PUBLIC_HOSTNAME ?? 'photos.upic.com',
        pathname: '/photos/**',
      },
    ],
  },
}

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  // Suppress Sentry build output outside of CI
  silent: !process.env.CI,
  // Upload wider set of source maps for better stack traces
  widenClientFileUpload: true,
  // Don't expose source maps to the browser
  hideSourceMaps: true,
  // Remove Sentry logger statements from client bundles
  disableLogger: true,
  // No Vercel Cron monitoring needed
  automaticVercelMonitors: false,
})
