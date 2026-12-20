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

export interface ReleaseNote {
  version: string;
  date: string;
  title: string;
  changes: string[];
}

export const APP_META = {
  name: "SC Photo Gallery",
  thaiName: "ระบบคลังภาพกิจกรรม สภานักเรียนโรงเรียนของคุณ (Your School)",
  version: "v3.0.1.4-beta",
  buildDate: "20 ธ.ค. 2569",
  developer: "สภาฝ่าย IT",
  organization: "คณะกรรมการสภานักเรียน โรงเรียนของคุณ (Your School)",
  officialInstagramUrl: "https://www.instagram.com/your_organization_ig",
  officialInstagramHandle: "@your_organization_ig",
  contactInstagramUrl: "https://www.instagram.com/your_it_support_ig",
  contactInstagramHandle: "@your_it_support_ig",
  contactEmail: "contact@example.org",
  opensource: {
    repoUrl: "https://github.com/Choke7850/Opensource-release-sc-gallery",
    releaseTag: "v3.0.1.4-beta",
    releaseChannel: "Beta • Source-Available",
    licenseName: "PolyForm Noncommercial License 1.0.0",
    licenseShort: "PolyForm Noncommercial 1.0.0",
    licenseUrl: "https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE",
    authorName: "สุรยุทธ จันทาบุญ (Choke / Choke7850)",
    authorBrand: "ToolsCenter",
    authorEmail: "choke16614@gmail.com",
    authorOrgEmail: "noreply@example.org",
    authorWebsitePrimary: "https://www.toolscenter.co",
    authorWebsiteSecondary: "https://www.toolscenter.site",
    authorFastworkUrl: "https://fastwork.com/user/tool",
    authorInstagramUrl: "https://www.instagram.com/choke7850",
    authorInstagramHandle: "@choke7850",
    authorOrgInstagramUrl: "https://www.instagram.com/toolscenter.site",
    authorOrgInstagramHandle: "@toolscenter.site",
    authorGithubUrl: "https://github.com/Choke7850",
    authorGithubHandle: "Choke7850",
  },
} as const;
