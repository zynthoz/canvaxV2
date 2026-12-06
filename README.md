<div align="center">

<img src="extension/icons/icon128.png" width="80" height="80" alt="Canvax Logo" />

# Canvax

**Instant AI answers right on your page — without switching tabs, losing focus, or breaking your flow.**

Highlight any question, paste a full set of questions, or scan your screen to get fast, direct answers and step-by-step explanations in a discrete floating window.

[**Download for Chrome, Edge, Brave & Chromium**](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-chrome.zip) &nbsp;&bull;&nbsp; [**Download for Firefox**](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-firefox.zip)

</div>

---

## Why Use Canvax?

Most AI tools make you copy text, switch tabs or windows, paste into a chatbot, and jump back. Canvax lives quietly inside the page you are already viewing so you never lose your place.

| Typical AI Chatbots | Canvax |
| :--- | :--- |
| Requires switching tabs or windows | **Stays on your page** — no tab switching or window hopping |
| Takes cursor focus away from what you're typing | **Keeps your cursor in place** — interact without losing focus |
| Writes long, wordy paragraphs | **Direct answers first** — exact choices immediately, explanations on demand |
| Struggles with locked or image-based text | **Works everywhere** — unlocks restricted text and reads visuals in Screen Mode |

---

## How It Works

1. **Highlight to Answer** — Drag your mouse over any question on the page. Canvax reads the question and its choices automatically and streams the exact answer in under a second.
2. **Paste a Full Set of Questions** — Paste multiple questions at once into the prompt bar and press `Enter`. Canvax answers every question in order, one per line.
3. **Screen Mode (Visual Scan)** — Dealing with diagrams, images, PDFs, or locked canvas graphics? Switch to **Screen** in the top bar and Canvax reads what is visible on your screen.
4. **Brief or Step-by-Step (`Expound`)** — Get the short, exact answer first. Click **Expound** whenever you want the full reasoning and breakdown, then toggle back to **Brief** anytime.
5. **Ask Follow-Ups** — Type any follow-up question in the prompt bar, or click `×` on the linked chip to ask something completely new.
6. **Minimize to a Corner Dot (`−`)** — Click **`−`** beside `×` to tuck Canvax away into a tiny, subtle gray dot in the far bottom-right corner. Click the dot whenever you want it back.

---

## Key Features

- **Instant Highlight Detection:** Simply highlight text on any webpage—no copying or pasting required.
- **Discrete Corner Dot:** Collapse the window into a nearly invisible gray dot in the bottom-right corner, or toggle visibility anytime with `Alt + Q`.
- **Works on Locked Pages:** Lets you highlight text even on pages that disable text selection.
- **Bring Your Own AI Key:** Supports **Google Gemini**, **OpenAI**, **Anthropic Claude**, and **Groq**—just paste your key and Canvax automatically detects your provider and available models.
- **Smart Auto-Failover (Gemini):** Automatically prioritizes fast, high-quota Gemini Flash Lite models and seamlessly switches backups if a model is busy or rate-limited.
- **Adaptive Themes:** Choose **Auto** (matches the page you're on), **Light**, or **Dark** mode, and drag or resize the window to fit your screen.

---

## Quick Setup (2 Minutes)

### Chrome, Edge, Brave, Opera, Arc & Vivaldi
1. Download [**canvax-chrome.zip**](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-chrome.zip) and unzip it.
2. Open `chrome://extensions` *(or `edge://extensions` / `brave://extensions`)* and turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the unzipped folder.
4. Open any webpage, paste your API key into Canvax, and click **Connect**.

### Firefox
1. Download [**canvax-firefox.zip**](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-firefox.zip).
2. Open `about:debugging#/runtime/this-firefox` and click **Load Temporary Add-on...**
3. Select `canvax-firefox.zip`, open any webpage, paste your API key, and click **Connect**.

---

## Getting a Free API Key

Canvax works directly with your own API key (stored locally in your browser):

| Provider | Recommended Models | Key Prefix | Get a Key |
| :--- | :--- | :--- | :--- |
| **Google Gemini** *(Default)* | Gemini 3.5 Flash Lite, Gemini 3.1 Flash Lite, Gemini 3 Flash | `AIzaSy...` | [Google AI Studio](https://aistudio.google.com/app/apikey) *(Free tier available)* |
| **OpenAI** | GPT-4o Mini, GPT-4o | `sk-...` / `sk-proj-...` | [OpenAI Platform](https://platform.openai.com/api-keys) |
| **Anthropic Claude** | Claude 3.5 Haiku, Claude 3.5 Sonnet | `sk-ant-...` | [Anthropic Console](https://console.anthropic.com/settings/keys) |
| **Groq** | Llama 3.3 70B, Llama 3.1 8B | `gsk_...` | [Groq Console](https://console.groq.com/keys) *(Free tier available)* |

> **Tip:** With Google Gemini on **Auto**, Canvax starts with **Gemini 3.5 Flash Lite** and **Gemini 3.1 Flash Lite** for fast responses and generous daily limits.

---

## Everyday Controls

| Control | What It Does |
| :--- | :--- |
| **Highlight text** | Automatically answers the highlighted question |
| **`Highlight` / `Screen`** | Switch between text-highlight mode and full-screen visual scan |
| **`−` (Minimize)** | Collapses Canvax into a tiny gray dot in the bottom-right corner *(click dot to restore)* |
| **`×` (Close)** | Hides Canvax completely *(press `Alt + Q` or click the extension icon to reopen)* |
| **`Alt + Q`** | Show or hide Canvax from anywhere on the page |
| **`Enter`** | Send a typed question, follow-up, or pasted set of questions |
| **`Expound` / `Brief`** | Switch between detailed step-by-step explanations and concise answers |
| **`⚙` (Settings)** | Switch AI provider/model, change theme (`Auto` / `Light` / `Dark`), or update your API key |

---

<details>
<summary><strong>For Developers: Building from Source & CI/CD</strong></summary>

<br>

Build unpacked browser folders and release `.zip` archives locally:

```bash
./scripts/build.sh
# or cross-platform (Windows / macOS / Linux):
python scripts/build.py
```

| Target | Unpacked Directory | Packaged Archive |
| :--- | :--- | :--- |
| **Chromium** | `build/chrome/` | `dist/canvax-chrome.zip` |
| **Firefox** | `build/firefox/` | `dist/canvax-firefox.zip` |

- **CI:** [`.github/workflows/ci.yml`](.github/workflows/ci.yml) validates syntax and builds both browser packages on every push and pull request.
- **Release:** [`.github/workflows/release.yml`](.github/workflows/release.yml) automatically publishes updated `canvax-chrome.zip` and `canvax-firefox.zip` packages to GitHub Releases on pushes to `main`.

[![CI](https://github.com/zynthoz/canvaxV2/actions/workflows/ci.yml/badge.svg)](https://github.com/zynthoz/canvaxV2/actions/workflows/ci.yml)
[![Release](https://github.com/zynthoz/canvaxV2/actions/workflows/release.yml/badge.svg)](https://github.com/zynthoz/canvaxV2/actions/workflows/release.yml)

</details>

---

## License

MIT License.
