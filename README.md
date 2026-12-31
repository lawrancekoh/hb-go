# HB Go

![Current Version: v1.2.3](https://img.shields.io/badge/Current_Version-v1.2.3-blue)
[![Live App](https://img.shields.io/badge/Live_PWA-GitHub_Pages-emerald)](https://lawrancekoh.github.io/hb-go/)

The Intelligent, Offline-First Companion for **HomeBank**.

👉 **Try it live:** [https://lawrancekoh.github.io/hb-go/](https://lawrancekoh.github.io/hb-go/)

## Key Features

*   **Offline-First PWA:** Works without internet using a Service Worker and unified **IndexedDB v2** storage (with automatic receipt compression and lightweight Inbox thumbnails).
*   **HomeBank `.xhb` Integration:** Import your `.xhb` file to sync hierarchical Categories, Payees (including **default Category & Payment Mode** metadata), and your Tag whitelist.
*   **HomeBank Payment Modes & Accurate CSV Export:** Full support for HomeBank 5.8+ payment modes (`0–12`, including **Mobile Phone**), `.xhb`-detected mode prioritization with Settings show/hide/reorder controls, signed Expense/Income export, automatic `[HH:MM]` chronological memo prefixing at export time, and Native Share Sheet support.
*   **Taxonomy-Aware BYOK AI Scanning:** Bring your own **Google Gemini** (free tier available), **OpenAI**, or **Custom OpenAI-compatible** API key. Sends only the compressed receipt and your category/tag names (never your payees) using native structured JSON output.
*   **Offline PaddleOCR (ONNX) & Tesseract Fallback:** Runs **PP-OCRv5** locally in the browser via ONNX Runtime Web (WebGPU/WASM) with row-aware receipt total detection and on-demand offline model caching (~12 MB), plus automatic failover and a lightweight Tesseract.js toggle in Settings.
*   **Share-to-HB Go & Smart Cropping:** Share PDFs or screenshots straight from Photos/Email/WhatsApp into the installed PWA, with zoom/rotation cropping and **Object Mode** for non-receipt items.
*   **Fast Mobile Capture UX:** Explicit **Take Photo** vs. **Upload File** actions, searchable Category & Payee comboboxes, local **Payee Memory** auto-fill, **Save & Add Another** batching, and configurable currency symbol.
*   **Safe Inbox Management:** Single-line search & status filter dropdown (`All`, `Pending`, `Needs AI Scan`, `Exported`), single-row summary actions with a unified **Clear** menu (`Clear Exported` / `Clear All`), compact grouped exported rows, and one-tap **Undo** toasts.
*   **Storage & Cache Controls:** Settings displays a segmented storage breakdown (transactions, receipt images, offline OCR models + WASM runtime, PWA shell, and browser quota) with **Purge Exported Images**, **Clear OCR & Runtime Cache**, and **Persistent Storage** protection.
*   **Tabbed Help & Pro Tips:** Smart-defaulting Help page with a live Setup Checklist, scannable Pro Tips, BYOK AI Setup guide, and collapsible HomeBank Troubleshooting FAQ.

## Usage Guide

1.  **Open & Install:** Open [HB Go](https://lawrancekoh.github.io/hb-go/) and install it as a PWA on your phone (Safari → *Add to Home Screen* or Chrome → *Install App*).
2.  **Import `.xhb` (Recommended):** Go to **Settings** and import your HomeBank `.xhb` file to sync categories, payee defaults, active payment modes (including **Mobile Phone**), and tags.
3.  **Choose AI or Local OCR:** Add your own Google Gemini (free tier) or OpenAI API key in **Settings**—or use the built-in **PaddleOCR (ONNX)** local engine (optionally pre-download its ~12 MB offline models on Wi-Fi in Settings).
4.  **Capture:** Tap **+**, take a photo or upload a receipt/PDF (or share directly into HB Go on Android), crop if needed, and save—or tap **Save & Add Another** for a stack of receipts.
5.  **Share / Save CSV:** Tap **Share** (Drive/OneDrive) or **Save** on the Inbox to export pending transactions, import the CSV in HomeBank Desktop (`File → Import`), then tap **Clear → Clear Exported**.

## Privacy

*   **100% Local by Default:** No backend, no account, and no analytics. Transactions, compressed receipt images, payee memory, settings, and API keys stay in your browser's IndexedDB.
*   **Zero `.xhb` Retention:** When you import a HomeBank `.xhb` file, it is parsed in memory on your device and immediately discarded. Only category names, payee names/defaults, tags, and used payment mode IDs are cached—your accounts, balances, and transaction history are never stored or uploaded.
*   **On-Device Local OCR:** PaddleOCR fetches only public read-only ONNX model weights once from CDN and caches them locally; receipt images are processed entirely on your device and never uploaded.
*   **BYOK AI Transparency:** When you run an AI scan, requests go directly from your device to your chosen AI provider with only the compressed receipt image and your category/tag names—never your payee list or an intermediary server.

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
