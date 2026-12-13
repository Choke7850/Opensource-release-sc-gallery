# `backend/internal/integrations/`

> **Overview:** External integration adapters: Google OAuth 2.0 client, optional SMTP email mailer, optional webhook notifier, and optional CDN cache purger.

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`cloudflare_purge.go`](./cloudflare_purge.go) | Go source (83 lines). Key exported types/functions: `CloudflarePurger`, `NewCloudflarePurger`, `Configured`, `PurgeURLs`. |
| [`google_oauth.go`](./google_oauth.go) | Go source (164 lines). Key exported types/functions: `GoogleOAuthClient`, `GoogleUserInfo`, `NewGoogleOAuthClient`, `BuildAuthURL`, `ExchangeAndVerify`. |
| [`mailer.go`](./mailer.go) | Go source (441 lines). Key exported types/functions: `EmailButton`, `EmailField`, `EmailMessage`, `SMTPMailer`, `NewSMTPMailer`, `Enabled`, `Enqueue`, `SendSync`, `Close`. |
| [`webhook_notifier.go`](./webhook_notifier.go) | Go source (66 lines). Key exported types/functions: `WebhookNotifier`, `NewWebhookNotifier`, `NotifyTakedownAsync`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
