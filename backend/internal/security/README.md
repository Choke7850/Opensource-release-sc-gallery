# `backend/internal/security/`

> **Overview:** Cryptographic and constant-time security utilities (`SecureEqual`, signed tokens, CSRF validation, sharded relative path traversal protection).

## Files & Detailed Responsibilities

| File | Detailed Description & Key Symbols |
| :--- | :--- |
| [`compare.go`](./compare.go) | Go source (72 lines). Key exported types/functions: `SecureEqual`, `SecureEqualFold`, `SecureEqualBytes`, `SecureContainsFold`, `HasSecureDomainSuffix`. |
| [`compare_test.go`](./compare_test.go) | Go source (59 lines). Key exported types/functions: `TestSecureEqualAndContains`, `TestSafeJoinPreventsTraversal`. |
| [`content_filter.go`](./content_filter.go) | Go source (213 lines). Key exported types/functions: `ContentValidationResult`, `ValidateTextFast`, `ValidateShortField`. |
| [`pathguard.go`](./pathguard.go) | Go source (71 lines). Key exported types/functions: `GenerateShortCode`, `SafeJoin`, `ValidateShardedRelPath`. |
| [`token.go`](./token.go) | Go source (51 lines). Key exported types/functions: `RandomToken`, `HashToken`, `PKCEChallengeS256`. |

---

**Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) — ToolsCenter**  
**License:** PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)  
**Repository:** https://github.com/Choke7850/Opensource-release-sc-gallery  
**Commercial Licensing / Contact:** `choke16614@gmail.com` | `toolscenter.co@gmail.com` | [toolscenter.co](https://www.toolscenter.co) | [IG @choke7850](https://www.instagram.com/choke7850)
