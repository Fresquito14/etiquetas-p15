# Etiquetas P15

A web app for your phone. You ask Claude for kitchen labels in conversation (by text, voice, or a photo of a receipt), check the preview, and print them on a **Pristar / Marklife P15** over Bluetooth, with no computer involved.

## Installing on your phone (Android)
1. Open the page in **Chrome**.
2. Go to menu ⋮ → **Add to home screen** (or "Install app").
3. Open it from the icon. The first time, it asks for the Claude API key (see below).

## Claude API key
- Create it at <https://console.anthropic.com/settings/keys>. API credit is separate from the claude.ai subscription; add credit under *Billing*.
- Set a monthly spending limit under *Limits*.
- The key is stored **only in your phone's browser** (localStorage). It is not in this repository.
- Cost per request: Sonnet 5.5 is about 1–4 cents, Haiku 5.5 much less, Opus 5.5 is the best at design. You can switch model in ⚙.

## Printing
- The printer must be on, and the official Marklife app closed (only one app can be connected at a time).
- Tap **Connect P15** and pick `P15R_…`. You only need to do this once per session.
- Nothing is printed until you tap **Print**.

## Code
Everything runs in the browser:
- `js/printer.js`: L11 protocol over Web Bluetooth.
- `js/render.js`: templates and SVG.
- `js/claude.js`: the conversation with Claude.

The printing protocol comes from the reverse engineering by [tomLadder/thermoprint](https://github.com/tomLadder/thermoprint) and [eigger/hass-marklife](https://github.com/eigger/hass-marklife) (MIT). Fonts: Barlow, Anton, Pacifico and Lobster (SIL OFL), and Mountains of Christmas (Apache 2.0).

To change shelf lives, edit `caducidades.yaml` in the main project and run `scripts/exportar_web.py`. Then bump `VERSION` in `sw.js` and publish.
