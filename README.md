<div align="center">
  <img src="./public/translays-bot.png" alt="TranSlay Mascot" width="96" />
  <h1>TranSlay</h1>
  <p><strong>A lightweight, zero-cost, floating desktop sidebar translation assistant built with Electron, React, and Vite.</strong></p>
</div>

---

## Overview

**TranSlay** stays docked cleanly on the edge of your screen as a compact robot mascot tab and smoothly slides open into a minimalist dark monochrome chat-style translation sidebar whenever you need it—without interrupting your workflow in editors, browsers, or documents.

## Key Features

- **Connected Floating Side-Dock & Mascot Tab**
  - Docks flush to the right (or left) screen edge (`alwaysOnTop` at `screen-saver` level) with the **TranSlay** robot mascot.
  - **Interactive Hover & Click Reactions:** Hovering slides the tab outward with a warm amber glow and a subtle bounce/tilt animation; clicking the mascot directly opens or collapses the translation sidebar.
  - **Edge Peek / Hide Mode:** Click the edge chevron, double-click, or right-click the collapsed tab to tuck it neatly onto the screen edge so it never blocks desktop content.
  - **Vertical Dragging:** Drag the mascot tab along the `Y`-axis to position it at any height on your screen edge.
  - **Desktop Click-Through:** Uses Electron `setIgnoreMouseEvents(true, { forward: true })` on transparent areas when collapsed so clicks pass straight through to underlying windows.
- **Minimalist Monochrome Chat UI**
  - High-contrast dark charcoal palette (`#141414`, `#1C1C1E`, `#2C2C2E`, `#F5F5F7`) with a `380 × 540` slide-out sidebar card.
  - Scrollable translation history feed with soft user source bubbles and structured translated outputs.
  - Full bidirectional **Arabic (RTL) & English (LTR)** rendering (`dir="auto"` and `unicode-bidi: plaintext`).
  - One-click **Copy** and **Text-to-Speech (Listen)** on every translated message.
- **Zero-Cost Translation Engines**
  - **Google Translate (Default):** Free, keyless web endpoint out of the box.
  - **Google Apps Script:** Connect your own custom Apps Script deployment URL.
  - **Gemini API:** Optional bring-your-own free-tier Gemini API key.
- **Clipboard Auto-Capture & System Tray**
  - Global hotkey toggle (`Alt+Space` with automatic `Ctrl+Shift+Space` fallback, customizable in Settings) that can pre-fill or auto-translate selected/copied clipboard text.
  - System tray menu for quick Expand/Collapse, Show/Hide, Dock Side toggle (Right ↔ Left), and Quit.

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Alt + Space` / `Ctrl + Shift + Space` | Global expand / collapse toggle |
| `Enter` | Translate message |
| `Shift + Enter` | Insert new line |
| `Esc` | Close active modal/dropdown or collapse sidebar |
| `Ctrl + K` | Open quick command actions |
| `Ctrl + ,` | Open Settings |

## Getting Started

### Prerequisites

- **Node.js** `22+` (or `24+` / `26+`) and **npm**

### Installation

```bash
git clone https://github.com/manafkemo/TranSlay.git
cd TranSlay
npm install
```

### Run in Development

```bash
npm run dev
```

This starts the Vite dev server on `http://localhost:5173` and launches the Electron floating widget.

### Lint & Production Build

```bash
npm run lint
npm run build
```

### Package Standalone App

```bash
npm run package
```

Outputs the packaged build into `dist/`.

## Tech Stack

- **Desktop Shell:** Electron
- **Frontend:** React 19, Vite, Lucide Icons
- **Translation Providers:** Free Google Translate web endpoint, Google Apps Script, Google Gemini API

## License

MIT License
