const withBundleAnalyzer = require("@next/bundle-analyzer")({
  enabled: process.env.ANALYZE === "true",
});

const withPWA = require("next-pwa")({
  dest: "public",
  disable: process.env.NODE_ENV === "development",
  register: true,
  skipWaiting: true,
  exclude: [
    /^\/api\/payment\//, // تمام مسیرهای API پرداخت
    /^\/payment\//,      // تمام صفحات پرداخت
  ],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  images: {
    remotePatterns: [
      { protocol: "http", hostname: "localhost" },
      { protocol: "http", hostname: "127.0.0.1" },
      { protocol: "https", hostname: "**" },
      { protocol: "https", hostname: "trustseal.enamad.ir" },
      {
        protocol: 'https',
        hostname: 'auisyflifvylebhgwcfe.supabase.co',
      },
    ],
  },
  
  experimental: {
    // این بخش باعث می‌شود Next.js سعی نکند این پکیج‌ها را باندل کند
    serverComponentsExternalPackages: ["sharp", "onnxruntime-node", "@xenova/transformers"],
  },

  async redirects() {
    return [
      {
        source: '/:path*',
        has: [
          { type: 'host', value: 'rhynoai.ir' },
        ],
        destination: 'https://www.rhynoai.ir/:path*',
        permanent: true,
      },
    ];
  },

  webpack: (config, { isServer }) => {
    // ۱. حل مشکل فایل‌های .node (باینری)
    config.module.rules.push({
      test: /\.node$/,
      use: "node-loader",
    });

    // ۲. مدیریت نادیده گرفتن فایل‌های PWA در حالت Watch
    if (!isServer) {
      const ignored = Array.isArray(config.watchOptions.ignored)
        ? config.watchOptions.ignored
        : [];
      config.watchOptions.ignored = [
        ...ignored,
        /public\/sw\.js$/,
        /public\/workbox-.*\.js$/,
      ];
    }

    // ۳. فیکس کردن ارورهای مربوط به ماژول‌های سیستم‌عامل در سمت کلاینت
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      };
    }

    return config;
  },

  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PUT, DELETE, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization" },
        ],
      },
    ];
  },
};

module.exports = withBundleAnalyzer(withPWA(nextConfig));