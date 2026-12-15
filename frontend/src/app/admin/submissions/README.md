# `frontend/src/app/admin/submissions`

Admin & Super Admin portal for **External Contributor Upload Links & Council Moderation Queue**.

## Files
- `page.tsx`: Two-tab workspace restricted strictly to `admin` and `super_admin` roles:
  - **Moderation Queue**: Reviews isolated external photo submissions with auto-blurred AI NSFW/Warning shields, AI suggested school-life categories, contributor credit & Instagram disclosure flags, single/bulk approval (manual album selection or AI auto-categorized album creation), rejection with immediate file deletion, and on-demand AI rescanning.
  - **Upload Link Manager**: Creates, edits, toggles, and deletes shareable external upload links with custom English slugs (with AI slug helper) or 16-character cryptographically random tokens, optional total/per-uploader quotas, active time windows, public vs. organizational login gates, NSFW mode toggles, and printable PNG QR Code generation (`UploadLinkQrModal`).
