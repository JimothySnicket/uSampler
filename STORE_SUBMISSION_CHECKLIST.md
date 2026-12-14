# Chrome Web Store Submission Checklist (v2.0.0)

## Completed

### Code, Security & Build
- [x] Manifest V3 compliant (`public/manifest.json` v2.0.0)
- [x] Docked Side Panel (`sidePanel` API, no floating popup window)
- [x] Strict CSP (`script-src 'self'; object-src 'self'`)
- [x] Production build clean (`npm run build` + `npm run verify:manifest`)
- [x] TypeScript type-check passes
- [x] Minimal runtime dependencies (4 packages: `react`, `react-dom`, `lucide-react`, `jszip`)
- [x] `npm audit` — 0 vulnerabilities
- [x] GitHub Actions CI + Dependabot configured

### Permissions (all minimal and justified)
- [x] `sidePanel` — display uSampler docked inside Chrome's Side Panel
- [x] `tabCapture` — capture lossless audio from browser tabs
- [x] `activeTab` — connect to the active tab when clicking the toolbar icon
- [x] `downloads` — save exported WAV, MP3, and ZIP files
- [x] `storage` — persist export format preferences locally

### Documentation & Compliance
- [x] Privacy Policy updated ([PRIVACY_POLICY.md](./PRIVACY_POLICY.md) & [docs/privacy-policy.md](./docs/privacy-policy.md))
- [x] Store Description updated ([STORE_DESCRIPTION.md](./STORE_DESCRIPTION.md))
- [x] Third-party license attribution ([THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)) — LAME LGPL-3.0 included
- [x] README updated ([README.md](./README.md))
- [x] 100% local processing, zero analytics/telemetry

## Remaining (Manual on Chrome Web Store Dashboard)

1. Upload `uSampler-v2.0.0.zip` in the Chrome Web Store Developer Dashboard
2. Update the listing description from `STORE_DESCRIPTION.md` and refresh screenshots to show the new Side Panel UI
3. Confirm the single-purpose & permission justifications (`sidePanel` added, `windows` removed)
4. Submit for review
