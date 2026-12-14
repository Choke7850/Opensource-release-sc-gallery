/*
 * ==============================================================================
 * SC Gallery Open-Source / Source-Available Edition
 * Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
 * License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
 * Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
 * Commercial Licensing & Inquiries:
 *   Email: choke16614@gmail.com | toolscenter.co@gmail.com
 *   Web: https://www.toolscenter.co | https://www.toolscenter.site
 *   Fastwork: https://fastwork.com/user/tool
 *   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
 *   GitHub: https://github.com/Choke7850
 * ==============================================================================
 */

import type { MetadataRoute } from "next";

const BLOCKED_AI_AND_SCRAPER_AGENTS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "ClaudeBot",
  "Claude-Web",
  "anthropic-ai",
  "Google-Extended",
  "GoogleOther",
  "CCBot",
  "Bytespider",
  "PerplexityBot",
  "Perplexity-User",
  "Amazonbot",
  "Meta-ExternalAgent",
  "Meta-ExternalFetcher",
  "FacebookBot",
  "Diffbot",
  "Cohere-ai",
  "cohere-training-data-crawler",
  "Omgilibot",
  "Omgili",
  "YouBot",
  "Applebot-Extended",
  "Timpibot",
  "Webz.io",
  "ImagesiftBot",
  "AI2Bot",
  "Ai2Bot-Dolma",
  "DuckAssistBot",
  "MistralAI-User",
  "DeepSeek",
  "Kangaroo Bot",
  "PanguBot",
  "VelenPublicWebCrawler",
  "Scrapy",
  "DataForSeoBot",
  "SemrushBot",
  "AhrefsBot",
  "MJ12bot",
  "DotBot",
  "BLEXBot",
  "PetalBot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: BLOCKED_AI_AND_SCRAPER_AGENTS,
        disallow: "/",
      },
      {
        userAgent: "*",
        allow: ["/", "/events", "/privacy"],
        disallow: ["/admin", "/admin/", "/api/", "/my-reports", "/favorites"],
      },
    ],
    sitemap: "https://gallery.example.org/sitemap.xml",
    host: "https://gallery.example.org",
  };
}
