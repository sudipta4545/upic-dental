import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  serverExternalPackages: ['pg-boss', '@prisma/client'],
  experimental: {
    optimizePackageImports: ['socket.io-client'],
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: process.env.AWS_S3_HOSTNAME ?? `${process.env.AWS_S3_BUCKET ?? 'upic-photos'}.s3.${process.env.AWS_REGION ?? 'us-east-1'}.amazonaws.com`,
        pathname: '/photos/**',
      },
    ],
  },
}

export default nextConfig
