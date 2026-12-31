# Changelog

## [Unreleased]

## [1.2.4] - 2026-12-31

### ✨ UX
*   **Streamlined Inbox Layout:** Consolidated summary actions into a single-line `[Share] [Save] [Clear ▾]` row (`Clear Exported` / `Clear All` menu), merged search and status filter into one row (hiding empty `Needs AI Scan`), and collapsed exported transactions into slim per-date grouped rows with Undo-safe deletion.
*   **Clearer Storage & Cache Card (Settings):** Replaced conflicting dual MB numbers with HB Go's accurate total, a color-coded `% of quota` badge, a labeled `Breakdown of HB Go storage` bar with per-row `%` shares, and a conditional domain-overhead note.

### 🐛 Bug Fixes
*   **Accurate Cache Size Measurement:** Measure decoded/stored response body sizes (`blob.size`) instead of compressed `Content-Length` headers so cached ONNX WASM (~29.5 MB) and PWA shell sizes match actual disk usage.

### 🔒 Privacy & Documentation
*   **Zero `.xhb` Retention Messaging:** Documented across Settings, Onboarding, Help (FAQ & Privacy Summary), and README that `.xhb` files are parsed locally in memory and immediately discarded after extracting metadata (never storing accounts, balances, or transaction history).

### 🧹 Maintenance & CI
*   **Automated GitHub Releases:** Added `.github/workflows/release.yml` to publish GitHub Releases from matching `CHANGELOG.md` sections on `v*` tags.

## [1.2.1] - 2026-12-24

### 🚀 Features
*   **HomeBank 5.8+ Payment Modes (`Mobile Phone`):** Added `12 = Mobile Phone` (`pm-mobphone`) across Editor, Settings, CSV export, `.xhb` parsing, and AI/OCR keyword mapping (Apple Pay, Google Pay, PayNow, PayLah, GrabPay, NFC, QR).
*   **`.xhb`-Synced & Customizable Payment Modes:** Auto-prioritizes payment modes detected in `.xhb` (`<ope>`, `<pay>`, `<asg>`, `<fav>`) with a Settings **Customize Modes** manager to show/hide and reorder modes.
*   **PaddleOCR (ONNX) Local OCR:** Defaulted local OCR to lazy-loaded **PP-OCRv5** (`ppu-paddle-ocr/web` + `onnxruntime-web`) with row-aware total parsing, WebGPU/WASM acceleration, on-demand offline caching, Settings cache controls, and Tesseract.js failover.
*   **Storage & Cache Breakdown (Settings):** Added a segmented usage card covering app data, receipt images, OCR models + ONNX runtime, PWA shell, and browser quota estimate.
*   **Targeted Cleanup Actions:** Added **Purge Exported Images** (keeps text records) and **Clear OCR & Runtime Cache** (clears models and WASM runtime together).
*   **Persistent Storage Protection:** Shows `navigator.storage.persisted()` status with one-tap **Enable Protection**.

## [1.1.0] - 2026-12-24

### 🚀 Features
*   **HomeBank Payment Modes:** Added full HomeBank `mode` support (0–11) in the Editor, Settings default, Inbox badges, AI auto-mapping, and CSV export.
*   **Smart Payee Auto-Fill:** `.xhb` import now parses Payee default categories & payment modes, paired with local payee memory for automatic fills.
*   **Taxonomy-Aware AI Scanning:** Sends imported Categories & Tags (never Payees) with native JSON output mode, `x-goog-api-key` header auth, and updated fast vision model priorities (`gemini-2.5-flash-lite`, `gemini-2.5-flash`, `gpt-4o-mini`).
*   **Offline-First AI Queue:** Failed or offline captures keep the compressed receipt image with a `Needs AI Scan` badge, optional Local OCR fallback, and one-tap Scan/Re-scan actions.
*   **Image Compression & Split Storage:** Receipts are compressed (~1600px JPEG) into a dedicated IndexedDB `images` store while Inbox rows render lightweight thumbnails.
*   **Inbox & Editor UX:** Added searchable Category/Payee comboboxes, explicit Take Photo vs. Upload File buttons, Save & Add Another, configurable Currency Symbol, Inbox search & status filter chips, safe `Exported` state with Clear Exported, and in-app confirmation modals + Undo toasts.
*   **Help & Pro Tips Redesign:** New tabbed Help page (`Quick Start`, `Pro Tips`, `AI Setup`, `HomeBank & FAQ`) with smart default tab, live Setup Checklist, deep links to Settings, collapsible Troubleshooting FAQ, updated privacy summary, and Replay Onboarding.

### 🐛 Bug Fixes
*   **CSV Export:** Fixed Income transactions being exported as negative expenses, escaped newlines/semicolons, used local date for export filenames, and revoked blob URLs.
*   **Settings & Onboarding:** Fixed Settings mount state overwrite bug, wired `DEFAULT_CATEGORIES` into IndexedDB so new users see defaults without `.xhb` import, and fixed the broken Onboarding logo path.
*   **Web Share Target:** Added IndexedDB v2 `onupgradeneeded` initialization in the Service Worker and fixed stale closures on shared-image AI matching.
*   **Formatting:** Fixed negative currency formatting (`-$42.50` instead of `$-42.50`) and kept Editor memos clean (`[HH:MM]` prepended only at CSV export).

### 🧹 Maintenance & Performance
*   Unified fragmented `localStorage` keys and IndexedDB into **IndexedDB v2** with automatic idempotent migration.
*   Lazy-loaded `tesseract.js` and `pdfjs-dist` to shrink the initial PWA bundle.
*   Removed stray root artifacts and unused `playwright` dependency; fixed `index.html` favicon and `og:image`.
*   Added a Vitest unit test suite and wired `lint` + `test` checks into the GitHub Pages deploy workflow.

## [1.0.2] - 2026-01-04

### 🚀 Features
*   **UI:** Added minimalistic day separators to the transaction timeline.
*   **Editor:** Allow saving transactions with an empty Payee field.

## [1.0.1] - 2025-12-11

### 🚀 Features
*   **Export:** Added Native Share Sheet support (Mobile) for direct save to Drive/OneDrive.
*   **Editor UX:** Added "Clear" buttons to input fields and a "Today" shortcut for the date field.
*   **Settings:** Now displays App Version, imported file date, sync timestamp, and tag counts.
*   **Image Cropper:** Major upgrade with improved zoom, rotation support, and better desktop layout.
*   **Resources:** Added direct links to the official HomeBank website and a new "Support & Feedback" section in Help.

### 🐛 Bug Fixes
*   Fixed transaction list sorting to be strictly reverse chronological.
*   Fixed AI date hallucination (now defaults to current date if uncertain).
*   Fixed duplicate timestamps appearing in CSV export memos.
*   Fixed category matching precedence to correctly prioritize AI suggestions.
*   Fixed Image Cropper height constraints on desktop screens.

### 📝 Documentation
*   Added "How to get an AI Key" guide to the Help page.
*   Added "Why I Built This" origin story.

## [1.0.0] - 2025-12-02

### 🚀 Features
*   Added Manual Theme Switcher (System/Light/Dark).
*   Added Default Category preference for faster entry.
*   Offline-first architecture (PWA).
*   Manual Transaction Entry.
*   HomeBank `.xhb` file import for Categories/Payees.
*   "Bring Your Own Key" (BYOK) AI Scanning (OpenAI/Gemini).
*   System-OCR fallback (Live Text).
*   Smart Receipt Cropping & Rotation.
*   Smart Auto-Complete (Payee/Category matching).
*   CSV Export (HomeBank compatible).
*   **Smart Tagging:** Added 'Suggestion Ribbon' for manual entry and 'Strict Whitelist' logic for AI auto-tagging based on imported HomeBank data.

### ✨ UX
*   Onboarding Wizard for new users.
*   Default Category seeding.
