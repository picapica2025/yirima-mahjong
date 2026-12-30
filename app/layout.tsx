import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";
import "./parlor.css";
import "./gilt.css";
import "./ivory.css";
import "./studio.css";
import "./calls.css";

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "yique-mahjong-2026.ghwsocio918.chatgpt.site";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    title: "谐不压怔！一日麻！",
    description: "杨振山快来，就等你来玩了！免登入開房，四人連線玩日本立直、台灣十六張、四川血戰、香港三番與自訂房規，也能單人練習。",
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      title: "谐不压怔！一日麻！",
      description: "杨振山快来，就等你来玩了！",
      type: "website",
      images: [{ url: `${origin}/og.png`, width: 1000, height: 523, alt: "谐不压怔！一日麻！四人牌桌" }],
    },
    twitter: { card: "summary_large_image", title: "谐不压怔！一日麻！", description: "杨振山快来，就等你来玩了！", images: [`${origin}/og.png`] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-Hant">
    <head><link rel="preload" as="image" href="/parlor/tiles.png?v=5" media="(resolution < 2dppx)"/></head>
    <body>{children}</body>
  </html>;
}
