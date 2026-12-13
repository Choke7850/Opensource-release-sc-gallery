# Release Notes — SC Gallery `v2.5.0` (Public Source-Available Release)

**Release Date:** 2026-12-13  
**Tag:** `v2.5.0`  
**Author & Sole Copyright Holder:** Surayut Chanthabun (Choke / Choke7850) — ToolsCenter  
**License:** PolyForm Noncommercial License 1.0.0 ([LICENSE](https://github.com/Choke7850/Opensource-release-sc-gallery/blob/main/LICENSE))

---

## What's New in `v2.5.0`

### 1. AI Face-Lock Anti-Stalking Security, Quotas & Permanent Auto-Ban
- **1 Account = 1 Owner Face (`000019_face_security_and_limits.up.sql`)**: Locks the first enrolled face vector as the account's permanent owner anchor (`anchor_embedding`), preventing unauthorized searches using other people's photos.
- **Strict Face-Update Quotas**: Limits face photo updates to **1 change per 7 days (weekly)** and **2 changes per 30 days (monthly)**, with cooldown enforcement preserved even if a user deletes their biometric profile under PDPA.
- **Identity Verification & Permanent Auto-Ban**: Every face update is verified against the owner's anchor face; non-self mismatches trigger warning strikes and **permanently suspend AI Face Search after 4 strikes** (Super Admin can review/unban via `POST /api/v1/admin/face/{userId}/unban`).
- **Mandatory Policy Re-Consent (`2026-12-v2`) & Upgraded `/privacy`**: Existing consented users are automatically prompted to read and re-accept the upgraded PDPA & anti-stalking policy before continuing.

### 2. Interactive Animated User Manual (`/guide`)
- Full step-by-step manual covering every feature of the platform.
- Interactive **Mobile Touch Gestures** vs. **PC Keyboard & Mouse Shortcuts** switcher with live Framer Motion visual demos.
- Accessible directly from the Public Footer, Profile Menu, and PC Right-Click Context Menu.

### 3. IG Story Card Studio (10 Templates + Interactive Stickers)
- **10 Visual Templates**: Liquid Glass, Minimal Light, Editorial Dark, Polaroid with masking tape, 35mm Film Strip with amber date stamp, Pastel Pink, Pastel Sky, Sunset, Cyber Neon, and full Custom Color Mode.
- **Interactive Sticker & Emoji Layer**: 20 cute emoji & badge stamps that users can drag freely on the live preview, scale, rotate, and bake directly into 1080x1920 PNG exports along with custom captions, corner radius, and borders.

---

## Author & Commercial Licensing
Free for personal, school, educational, and non-profit use. Commercial use requires a separate written license from the sole copyright holder:

- **Email:** `choke16614@gmail.com` | `toolscenter.co@gmail.com`
- **Web:** [www.toolscenter.co](https://www.toolscenter.co) | [www.toolscenter.site](https://www.toolscenter.site)
- **Fastwork:** [fastwork.com/user/tool](https://fastwork.com/user/tool)
- **Instagram:** [@choke7850](https://www.instagram.com/choke7850) | [@toolscenter.site](https://www.instagram.com/toolscenter.site)
- **GitHub:** [github.com/Choke7850](https://github.com/Choke7850)
