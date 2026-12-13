# Release Notes — SC Gallery `v2.7.1` (Public Source-Available Release)

**Release Date:** 2026-12-14  
**Tag:** `v2.7.1`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## What's New in `v2.7.1`

### 1. Pre-Upload Photo Staging Preview & Editing (`/admin/upload`)
- **Visual Review Before Upload (`UploadStagingPreview`)**: Selecting or dropping images in the Batch Uploader now stages them into an interactive preview grid instead of uploading immediately.
- **Full-Size Pre-Upload Lightbox**: Click any staged thumbnail to inspect sharpness at full size with keyboard navigation (`ArrowLeft` / `ArrowRight`), `Delete` to remove directly from preview, and `Esc` to close.
- **Flexible Editing & Safety**:
  - 1-click remove per photo, multi-select bulk remove, clear all, and 1-click **Undo** to restore accidentally removed items.
  - Drag-and-drop or click **"Add More"** anytime before confirming (with automatic duplicate skipping).
  - Pre-upload validation flags oversized (`> 95 MB`) or unsupported files with a 1-click **"Remove Problematic Files"** button, plus graceful fallback cards for `.HEIC` files on browsers without native HEIC rendering.
  - Automatic pagination for large batches (`> 36` photos), `beforeunload` protection, and a sticky confirmation bar summarizing photo count, total size, destination event/album, and photographer credit.

### 2. Bug Fix — Back-to-Gallery Button on `/favorites`
- Fixed an issue where clicking the back button on `/favorites` (as well as `/events`, `/wrapped`, and `/p/[shortCode]`) failed to return to the gallery because `GalleryClient`'s unmount cleanup saved the destination pathname into `sessionStorage` during Next.js App Router transitions.
- Guarded gallery session persistence to `/` only, added strict `isValidGalleryURL` checks (`/` or `/?...`), and auto-cleared any previously corrupted `sessionStorage` entry.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
