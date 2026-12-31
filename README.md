# HB Go

![Current Version: v1.2.4](https://img.shields.io/badge/Current_Version-v1.2.4-blue)
[![Live App](https://img.shields.io/badge/Live_PWA-GitHub_Pages-emerald)](https://lawrancekoh.github.io/hb-go/)

The Intelligent, Offline-First Companion for **HomeBank**.

👉 **Try it live:** [https://lawrancekoh.github.io/hb-go/](https://lawrancekoh.github.io/hb-go/)

## Key Features

*   **Offline-First PWA:** Service Worker + unified **IndexedDB v2** storage with receipt compression and lightweight thumbnails.
*   **HomeBank `.xhb` Sync:** Imports hierarchical Categories, Payees (with default Category/Mode), Tags, and active payment modes.
*   **Payment Modes & CSV Export:** HomeBank 5.8+ modes (`0–12`, incl. **Mobile Phone**) with `.xhb` prioritization and reordering, signed Expense/Income amounts, export-time `[HH:MM]` memo prefixing, and Native Share Sheet support.
*   **Taxonomy-Aware BYOK AI:** Supports **Gemini** (free tier), **OpenAI**, or **Custom OpenAI-compatible** APIs with structured JSON output; sends only the compressed receipt and category/tag names (never payees).
*   **Offline PaddleOCR & Fallback:** Lazy-loaded **PP-OCRv5** (ONNX WebGPU/WASM) with row-aware total detection, ~12 MB offline caching, and Tesseract.js failover.
*   **Fast Mobile Capture:** **Share-to-HB Go**, **Take Photo** / **Upload File**, zoom/rotate cropping, **Object Mode**, searchable comboboxes, local **Payee Memory**, **Save & Add Another**, and custom currency symbol.
*   **Streamlined Inbox:** Single-line search & status filter dropdown, `[Share] [Save] [Clear ▾]` action row, compact grouped exported rows, and one-tap **Undo** toasts.
*   **Storage & Cache Controls:** Accurate decoded disk usage with `% of quota` badge, labeled composition breakdown bar, **Purge Exported Images**, **Clear OCR & Runtime Cache**, and **Persistent Storage** protection.
*   **Tabbed Help & Pro Tips:** Smart-defaulting Help page with Setup Checklist, Pro Tips, BYOK AI guide, and collapsible FAQ.

## Usage Guide

1.  **Install:** Open [HB Go](https://lawrancekoh.github.io/hb-go/) and add to Home Screen (Safari) or Install App (Chrome).
2.  **Import `.xhb`:** Sync categories, payee defaults, payment modes, and tags in **Settings** (file discarded after import).
3.  **Pick Scanner:** Add a Gemini/OpenAI key in **Settings**, or use local **PaddleOCR** (optionally pre-download ~12 MB models for offline use).
4.  **Capture:** Tap **+** to snap, upload, or share a receipt/PDF; crop if needed and save (or **Save & Add Another**).
5.  **Export:** Tap **Share** or **Save** on the Inbox, import the CSV in HomeBank (`File → Import`), then tap **Clear → Clear Exported**.

## Privacy

*   **100% Local:** No backend, accounts, or analytics. Transactions, compressed images, payee memory, settings, and API keys stay in IndexedDB.
*   **Zero `.xhb` Retention:** `.xhb` files are parsed in memory and immediately discarded; only categories, payees/defaults, tags, and used payment mode IDs are cached—never accounts, balances, or transaction history.
*   **On-Device OCR:** PaddleOCR downloads public ONNX weights once; receipts never leave your device.
*   **BYOK AI:** Calls go directly from your device to your provider with only the compressed receipt and category/tag names—never payees.

## Tech Stack

*   **React 19 + Vite + Vite PWA (`injectManifest`):** Fast offline-capable progressive web app.
*   **Tailwind CSS & Lucide Icons:** Responsive light/dark mobile-first UI.
*   **IndexedDB (`idb`):** Unified local persistence for transactions, compressed receipt images, settings, `.xhb` cache, and payee memory.
*   **React Image Crop:** Free-form receipt cropping with rotation and zoom.
*   **PaddleOCR (`ppu-paddle-ocr/web` + `onnxruntime-web`), Tesseract.js & PDF.js (Lazy-Loaded):** On-demand local neural OCR with WebGPU/WASM acceleration, lightweight Tesseract fallback, and PDF-to-image conversion without bloating initial load.
*   **Vitest & ESLint:** Automated unit test suite and lint checks wired into GitHub Actions deployment.

## Development

1.  **Install Dependencies:**
    ```bash
    npm install
    ```

2.  **Run Development Server:**
    ```bash
    npm run dev
    ```

3.  **Run Unit Tests & Linter:**
    ```bash
    npm test
    npm run lint
    ```

4.  **Build for Production:**
    ```bash
    npm run build
    ```

## 👨‍💻 Why I Built This
I started my personal finance journey with **HomeBank** in March 2025. I loved the privacy and power of the desktop software, but the "gap" between buying a coffee and sitting at my computer was where my data often got lost.

As an **AI enthusiast**, I realized I could solve this friction. I built **HB Go** to be the missing link—combining the privacy of offline-first software with the intelligence of modern Vision LLMs. I wanted a tool that didn't just take pictures, but actually *understood* the context of my spending.

Connect with me on [LinkedIn](https://www.linkedin.com/in/lawrancekoh)!

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
