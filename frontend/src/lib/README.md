# `frontend/src/lib/`

> **Overview:** Pure TypeScript utilities: API client with CSRF handling, URL filter serialization, gallery session scroll cache, user UI preferences store, client telemetry beacon, Thai date formatting, BlurHash decoding, zero-dependency QR code matrix generator, and app metadata.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`api-client.ts`](./api-client.ts) | TypeScript/JS Module (106 lines). Exports: `ApiError`, `readCSRFCookie`, `ApiEnvelope`, `apiFetch`. |
| [`app-meta.ts`](./app-meta.ts) | TypeScript/JS Module (399 lines). Exports: `ReleaseNote`, `APP_META`. |
| [`blurhash-decoder.ts`](./blurhash-decoder.ts) | TypeScript/JS Module (49 lines). Exports: `decodeBlurHashToDataURL`. |
| [`browser-detect.ts`](./browser-detect.ts) | TypeScript/JS Module (321 lines). Exports: `InAppBrowserId`, `DevicePlatform`, `InAppBrowserInfo`, `detectInAppBrowser`, `getCleanCurrentUrl`, `buildLineExternalUrl`, `buildAndroidChromeIntentUrl`, `buildIOSChromeUrl`, `buildIOSSafariUrl`, `BrowserMenuGuide` (+1 more). |
| [`client-telemetry.ts`](./client-telemetry.ts) | TypeScript/JS Module (52 lines). Exports: `trackClientEvent`. |
| [`content-filter.ts`](./content-filter.ts) | TypeScript/JS Module (166 lines). Exports: `PROFANITY_LIST`, `PROFANITY_REGEXES`, `validateReasonFast`. |
| [`date-bkk.ts`](./date-bkk.ts) | TypeScript/JS Module (93 lines). Exports: `formatThaiDatePill`, `formatThaiDateTime`, `formatThaiShortDateTime`, `getThaiTimeSlotLabel`. |
| [`filter-url.ts`](./filter-url.ts) | TypeScript/JS Module (154 lines). Exports: `ALL_EVENTS_SENTINEL`, `EMPTY_FILTER_STATE`, `resolveDefaultEventSlug`, `parseFiltersFromParams`, `buildURLQueryFromFilters`, `buildAPIPhotoQuery`, `countActiveSecondaryFilters`. |
| [`gallery-session-cache.ts`](./gallery-session-cache.ts) | TypeScript/JS Module (134 lines). Exports: `GallerySessionSnapshot`, `isValidGalleryURL`, `saveGalleryMemorySnapshot`, `updateGalleryScrollY`, `loadGalleryMemorySnapshot`, `loadGalleryStorageMeta`, `getLastGalleryURL`. |
| [`justified-layout.ts`](./justified-layout.ts) | TypeScript/JS Module (205 lines). Exports: `JustifiedBox`, `VirtualGridRow`, `buildVirtualJustifiedRows`. |
| [`qr-matrix.ts`](./qr-matrix.ts) | TypeScript/JS Module (369 lines). Exports: `generateQrMatrix`. |
| [`smart-download.ts`](./smart-download.ts) | TypeScript/JS Module (342 lines). Exports: `DownloadDiagnosticCode`, `DownloadDiagnosticResult`, `reportDownloadErrorToAdmin`, `smartDownloadSinglePhoto`, `smartDownloadBulkZIP`. |
| [`story-card.ts`](./story-card.ts) | TypeScript/JS Module (1021 lines). Exports: `StoryTemplateId`, `StorySticker`, `StoryCardOptions`, `STORY_WIDTH`, `STORY_HEIGHT`, `STORY_TEMPLATES`, `STICKER_PRESETS`, `renderStoryCardCanvas`, `canvasToStoryPngFile`. |
| [`ui-preferences.ts`](./ui-preferences.ts) | TypeScript/JS Module (94 lines). Exports: `AiDockPosition`, `ControlSize`, `UiPreferences`, `DEFAULT_UI_PREFS`, `UI_PREFS_EVENT`, `OPEN_AI_FACE_EVENT`, `OPEN_UI_SETTINGS_EVENT`, `loadUiPreferences`, `applyFontScale`, `saveUiPreferences` (+2 more). |
| [`utils.ts`](./utils.ts) | TypeScript/JS Module (30 lines). Exports: `cn`, `formatBytes`. |
| [`wrapped-card.ts`](./wrapped-card.ts) | TypeScript/JS Module (380 lines). Exports: `renderWrappedStoryCanvas`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
