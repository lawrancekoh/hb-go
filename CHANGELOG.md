# Changelog

## [Unreleased]

## [1.2.3] - 2026-12-31

### ✨ UX
*   **Single-Line Summary Actions (Inbox):** Consolidated the Summary Card action row into `[Share] [Save] [Clear ▾]` on one line for mobile and desktop. When exported items exist, **Clear** opens a compact menu with **Clear Exported** and **Clear All** (with counts); otherwise it prompts **Clear All** directly.
*   **Combined Single-Line Search & Filter Bar (Inbox):** Merged search input and status filtering into one horizontal row (`[Search transactions...] [All N ▾]`) across all screen sizes, hiding **Needs AI Scan** from the dropdown when its count is `0`.

### 🔒 Privacy & Documentation
*   **Zero `.xhb` Retention Messaging:** Explicitly documented across **Settings → HomeBank Data Import**, **Onboarding Step 2**, **Help (FAQ & Privacy Summary)**, and **README** that imported `.xhb` files are parsed locally in memory and immediately discarded—only categories, payees (with defaults), tags, and used payment modes are cached, never accounts, balances, or transaction history.

## [1.2.2] - 2026-12-31

### ✨ UX
*   **Compact Exported Transaction Rows (Inbox):** Exported transactions now render as slim single-line rows (check icon, payee, muted truncated category, amount, and inline delete action) grouped inside flat bordered containers per date across all views, keeping pending cards prominent while preserving one-tap Editor access and Undo-safe deletion.

### 🧹 Maintenance & CI
*   **Automated GitHub Releases:** Added `.github/workflows/release.yml` to automatically publish GitHub Releases from matching `CHANGELOG.md` sections when `v*` tags are pushed.

## [1.2.1] - 2026-12-24

### 🚀 Features
*   **Storage & Cache Breakdown (Settings):** Added a compact resource usage card with a segmented bar showing exact sizes for **Transactions & App Data**, **Receipt Images** (with exported photo count), **Offline OCR & Runtime Cache** (models + ONNX WASM runtime), **App Shell Cache**, and browser quota estimate.
*   **Targeted Cleanup Actions:** Added **Purge Exported Images** (frees photo storage from already-exported items while preserving text records) and **Clear OCR & Runtime Cache** (clears both PaddleOCR models and the ONNX WASM runtime cache together).
*   **Persistent Storage Protection:** Displays browser `navigator.storage.persisted()` status with a one-tap **Enable Protection** button to reduce auto-eviction of offline PWA data.

## [1.2.0] - 2026-12-24

### 🚀 Features
*   **HomeBank 5.8+ Payment Modes (`Mobile Phone`):** Added `12 = Mobile Phone` (`pm-mobphone`) across Editor, Settings, CSV export, `.xhb` parsing, and AI/OCR payment keyword mapping (Apple Pay, Google Pay, PayNow, PayLah, GrabPay, NFC, QR wallets).
*   **`.xhb`-Synced & Customizable Payment Modes:** `.xhb` import now detects which payment modes you actively use (`<ope>`, `<pay>`, `<asg>`, `<fav>`) to auto-prioritize your dropdown, paired with a Settings **Customize Modes** manager to show/hide and reorder modes.
*   **PaddleOCR (ONNX Runtime Web) Local OCR:** Replaced Tesseract.js as the default local OCR engine with lazy-loaded **PP-OCRv5 English mobile ONNX models** (`ppu-paddle-ocr/web` + `onnxruntime-web`), featuring bounding-box row-aware receipt total parsing, WebGPU/WASM acceleration, on-demand CDN caching for 100% offline reuse, a **Local OCR Engine** Settings card with pre-download/cache management, and automatic failover to Tesseract.js.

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
