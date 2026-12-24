import type { NextConfig } from "next";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseHostname = supabaseUrl ? new URL(supabaseUrl).hostname : undefined;

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  images: {
    remotePatterns: supabaseHostname
      ? [
          {
            hostname: supabaseHostname,
            pathname: "/storage/v1/object/**",
            protocol: "https",
          },
        ]
      : [],
  },
  // 개발 중 왼쪽 아래 Next 배지가 모바일 하단 탭을 가려서 끈다(배포 화면과 무관).
  devIndicators: false,
  reactStrictMode: true,
};

export default nextConfig;
