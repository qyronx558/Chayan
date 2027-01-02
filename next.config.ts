import type { NextConfig } from "next";
import { isProduction } from "./src/lib/app-env";
import { MOVED_PAGES } from "./src/lib/moved-pages";

const ACCOUNT_PAGES = ["/login", "/register", "/forgot-password", "/reset-password", "/private-applications", "/employer", "/connect/:path*"]

/** Private job pages are not stored (ISR writes are billed). The CDN keeps a copy for an hour, so an edit shows within two. */
const PRIVATE_JOB_CDN_CACHE = "public, s-maxage=3600, stale-while-revalidate=3600"

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  output: process.env.DOCKER === "true" ? "standalone" : undefined,
  poweredByHeader: false,
  // ChayanJobs and QuickX have separate root layouts, so an unknown address has no layout of its own.
  experimental: { globalNotFound: true },
  async redirects() {
    return MOVED_PAGES.map((page) => ({ ...page, permanent: true }))
  },
  async headers() {
    // Pages that host the in-app browser. Official application forms framed
    // there need the camera (live photo), location (exam centre) and payment
    // sheets, and a frame can only be granted what its host page is allowed.
    const browserShellPolicy = {
      key: "Permissions-Policy",
      value: "camera=*, microphone=(), geolocation=*, payment=*, usb=()",
    }
    const browserShellRoutes = [
      "/browse",
      "/apply/:slug/start",
      "/private-jobs/:slug/apply",
      "/result/:slug/view",
      "/admit-card/:slug/view",
      "/answer-key/:slug/view",
      "/syllabus/:slug/view",
      "/admission/:slug/view",
    ]
    return [
      {
        source: "/:path*",
        headers: [
          // Browsers must use HTTPS for this site for the next two years.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          // Never guess a file's type from its content.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Only this site may frame its own pages (blocks clickjacking).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        ],
      },
      ...[
        "/api/admin/:path*",
        "/api/auth/:path*",
        "/api/users/:path*",
        "/api/user/:path*",
        "/api/employer/:path*",
        "/api/applications/:path*",
        "/api/private-applications/:path*",
        "/api/bookmarks/:path*",
        "/api/stats",
        "/api/comments/:path*",
        "/api/private-jobs/recommendations",
        "/api/cron/:path*",
        "/api/track/:path*",
        "/api/push/:path*",
        "/api/mcp/:path*",
        "/connect/:path*",
      ].map((source) => ({ source, headers: [{ key: "Cache-Control", value: "private, no-store" }] })),
      {
        source: "/private-jobs/:slug((?!remote$|freshers$|walkins$|refer$)[^/]+)",
        headers: [{ key: "Vercel-CDN-Cache-Control", value: PRIVATE_JOB_CDN_CACHE }],
      },
      // The globe's pictures never change under the same name, so browsers keep them and don't ask again.
      { source: "/globe/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // A changed service worker must reach phones at once.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      // Account screens: useful to the person signing in, useless as a search result.
      ...ACCOUNT_PAGES.map((source) => ({ source, headers: [{ key: "X-Robots-Tag", value: "noindex" }] })),
      // Google may read list data to render a page, but never lists the data itself in search.
      { source: "/api/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] },
      // Listed after the site-wide rule so this value wins on these routes.
      ...browserShellRoutes.map((source) => ({ source, headers: [browserShellPolicy] })),
      // Local and dev copies: tell search engines not to index anything.
      ...(isProduction() ? [] : [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }]),
    ]
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
