<div align="center">

<img src="extension/icons/icon128.png" width="80" height="80" alt="Canvax Logo" />

# Canvax

**Instant AI answers without switching tabs, losing focus, or leaving your page.**

Canvax streams direct answers and step-by-step explanations into a discrete in-page overlay the moment you highlight text.

[**Download for Chromium** (Chrome, Edge, Brave, Opera, Arc)](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-chrome.zip) &nbsp;&bull;&nbsp; [**Download for Firefox**](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-firefox.zip)

[![CI](https://github.com/zynthoz/canvaxV2/actions/workflows/ci.yml/badge.svg)](https://github.com/zynthoz/canvaxV2/actions/workflows/ci.yml)
[![Release](https://github.com/zynthoz/canvaxV2/actions/workflows/release.yml/badge.svg)](https://github.com/zynthoz/canvaxV2/actions/workflows/release.yml)

</div>

---

## Why It Matters

Most AI assistants make you copy text, switch windows, prompt a chatbot, and switch back. On proctored exams, quizzes, or timed readings, that triggers tab-switch warnings and breaks your workflow.

| Traditional AI Tools | Canvax |
| :--- | :--- |
| Triggers window blur and tab-switch alerts | **Zero tab switches** — lives inside the current page |
| Steals cursor focus when clicked | **Zero focus loss** — keeps your page cursor undisturbed |
| Generates generic essay-style responses | **Verbatim option matching** — picks the exact correct choice |
| Sends requests from the active webpage | **Background routing** — invisible to host network logs |

---

## What It Does

- **Highlight to Answer:** Select any question on the screen. Canvax reads the question, identifies multiple-choice choices or form inputs, and streams the answer instantly.
- **Multi-Model & Provider Support:** Bring your own API key for **Google Gemini**, **OpenAI**, **Anthropic Claude**, or **Groq**. Canvax auto-detects the provider from your key format or lets you choose specific models in Settings.
- **Brief or In-Depth:** Get the concise answer right away. Need the proof? Click **Expound** for a full step-by-step breakdown without consuming extra API quota.
- **Follow-Up Prompting:** Type clarifying questions or solve quick math in the built-in prompt bar. Keep it linked to the current question or detach to search freely.
- **Screen Mode (Vision):** For questions locked inside canvas graphics, images, or protected text, scan the visible screen directly with vision AI.
- **Always Available:** Press `Alt + Q` to show or hide the overlay anytime. Drag to reposition, resize to fit your view.

---

## Supported AI Providers & Models

Canvax automatically detects your provider from the key format, or you can select your preferred provider and model directly in **Settings (⚙)**:

| Provider | Supported Models | Key Format | Where to Get |
| :--- | :--- | :--- | :--- |
| **Google Gemini** *(Default)* | Gemini 3 Flash, Gemini 3.1 Flash Lite, Gemini 3.5 Flash Lite | `AIzaSy...` | [Google AI Studio](https://aistudio.google.com/app/apikey) |
| **OpenAI** | GPT-4o Mini, GPT-4o, ChatGPT-4o Latest | `sk-...` / `sk-proj-...` | [OpenAI Platform](https://platform.openai.com/api-keys) |
| **Anthropic** | Claude 3.5 Haiku, Claude 3.5 Sonnet | `sk-ant-...` | [Anthropic Console](https://console.anthropic.com/settings/keys) |
| **Groq** | Llama 3.3 70B Versatile, Llama 3.1 8B Instant | `gsk_...` | [Groq Console](https://console.groq.com/keys) |

*Intelligent fallback & hedging (Default Gemini config):* When using Google Gemini, Canvax automatically maintains cooldowns and parallel hedging across the Gemini models to fail over instantly without wasting time if a model is rate-limited or busy. For other providers, queries directly target your chosen model with standard retry handling.

---

## How It Stays Discrete

Built for total privacy and zero-footprint operation:

- **No Alt+Tab:** Operates inside your existing tab so you never leave the window.
- **Focus-Safe:** Interacting with the overlay will not fire browser `blur` or `focusout` events on the host page.
- **Isolated Sandbox:** Encapsulated in a closed Shadow DOM. Webpage scripts cannot inspect, read, or detect the overlay.
- **Clean Network Log:** API requests run through background workers, keeping the webpage's network inspection panel completely clean.
- **Zero Prototype Changes:** Never tampers with native browser JavaScript objects, leaving no fingerprint for anti-cheat scripts.
- **Select Anything:** Automatically bypasses `user-select: none` restrictions so you can highlight text on locked pages.

---

## Quick Setup

| Browser | Package | Install Steps |
| :--- | :--- | :--- |
| **Chrome, Edge, Brave, Opera, Arc, Vivaldi** | [`canvax-chrome.zip`](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-chrome.zip) | Unzip → open `chrome://extensions` (or `edge://extensions` / `brave://extensions`) → enable **Developer mode** → **Load unpacked** → select the unzipped folder |
| **Firefox** | [`canvax-firefox.zip`](https://github.com/zynthoz/canvaxV2/releases/latest/download/canvax-firefox.zip) | Open `about:debugging#/runtime/this-firefox` → **Load Temporary Add-on** → select `canvax-firefox.zip` |

After installing, press **Alt + Q** on any page, paste your API key (Google Gemini, OpenAI, Anthropic, or Groq), and click **Connect**.

### Building from Source (Local Unpacked)

Run the cross-browser build script (`./scripts/build.sh` on macOS/Linux, or `python scripts/build.py` on Windows/macOS/Linux) to generate unpacked folders and `.zip` archives for each browser:

```bash
./scripts/build.sh
# or cross-platform:
python scripts/build.py
```

| Target | Unpacked Directory | Packaged Archive |
| :--- | :--- | :--- |
| **Chromium** | `build/chrome/` | `dist/canvax-chrome.zip` |
| **Firefox** | `build/firefox/` | `dist/canvax-firefox.zip` |

> **Note:** On Chromium, load `build/chrome/` via **Load unpacked**. On Firefox, select `build/firefox/manifest.json` (do not load `extension/` directly, as Firefox uses `manifest.firefox.json`).

### Automated CI/CD

- **CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs on every push and pull request to `main` — validates JavaScript, JSON manifests, and Python scripts, then builds and verifies both `chrome` and `firefox` packages as downloadable workflow artifacts.
- **Release ([`.github/workflows/release.yml`](.github/workflows/release.yml)):** Runs on pushes to `main` touching `extension/**` or `scripts/build.*` — automatically builds and publishes `canvax-chrome.zip` and `canvax-firefox.zip` to the latest GitHub Release (and optionally signs `canvax-firefox.xpi` if `AMO_JWT_ISSUER` / `AMO_JWT_SECRET` secrets are configured).

---

## Shortcuts & Controls

- `Alt + Q` — Toggle overlay visibility
- `Enter` — Send question or follow-up prompt
- `Expound / Brief` — Switch between in-depth explanations and verbatim answers
- `Settings (⚙)` — Select AI Provider & Model, switch between Highlight and Screen modes, choose themes (Dark / Light / Auto), or update your key

---

## License

MIT License.


