import type { NextConfig } from 'next'

const API = process.env.API_ORIGIN ?? 'http://127.0.0.1:8000'

const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false, // it covers the tab bar, which matters when recording the demo
  turbopack: { root: __dirname },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/api/:path*` }]
  }
}

export default nextConfig
