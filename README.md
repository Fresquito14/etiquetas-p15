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
- Cost per request: Sonnet 5.5 is about 1–4 cents, Haiku 5.5 much less, Opus 5.5 is the best at design. You can switch model in Settings.

## Printing
- The printer must be on, and the official Marklife app closed (only one app can be connected at a time).
- Tap **Connect P15** and pick `P15R_…`. You only need to do this once per session.
- Nothing is printed until you tap **Print**.

## Templates, icons and fonts
- **Fixed formats** in `js/plantillas_base.js`: food container (with icon / with expiry weekday), frozen, pantry jar, shoe box, gift (general, Christmas, birthday), hanger, name label, generic and free text. The same request always gives the same layout and lettering; only the text changes. They are SVGs with slots; the syntax is explained at the top of `js/plantillas.js`.
- **Text** opens a free text editor: type any text (up to several lines), pick one of 16 letterings, size, alignment, frame or black background, and an icon. The other forms can change lettering too.
- The preview shows the vector design; "Ver puntos de impresión" shows the exact dots. The P15 print head is 203 dpi (96 dots across 12 mm), whichever app is used.
- The buttons above the text box open a form for each format. They need no API key and cost nothing.
- Ask Claude for a new template ("make one for spice jars") and it is saved on the phone (you can delete it in Settings).
- The icon is picked from the text ("hake fillets" gets a fish) unless you choose one. You can also search free icon collections through [Iconify](https://iconify.design) or import your own SVG or picture; both are saved on the phone. Search words are translated to English with Haiku if there is an API key.
- Built-in icons are in `data/iconos.json`: [Phosphor Icons](https://phosphoricons.com) (MIT), [Material Design Icons](https://pictogrammers.com/library/mdi/) (Apache 2.0), [Font Awesome Free](https://fontawesome.com) (CC BY 4.0), [Game-icons.net](https://game-icons.net) by Delapouite, Lorc and contributors (CC BY 3.0). Icons from other sets carry their source in the `origen` field; they are recoloured only.

## Conversations
Conversations are saved in the phone's browser (IndexedDB), with their labels and photos, so you can continue or reprint them later (menu → Conversations). You can turn this off in Settings.

## Code
Everything runs in the browser:
- `js/printer.js`: L11 protocol over Web Bluetooth.
- `js/plantillas.js`: template engine.
- `js/render.js`: SVG to 1-bit dots.
- `js/claude.js`: the conversation with Claude. System prompt and tools are frozen per conversation; updates are appended.
- `js/galeria.js`, `js/selector_iconos.js`, `js/iconos_red.js`: template forms, icon picker, icon search and import.
- `js/historial.js`: saved conversations.

The printing protocol comes from the reverse engineering by [tomLadder/thermoprint](https://github.com/tomLadder/thermoprint) and [eigger/hass-marklife](https://github.com/eigger/hass-marklife) (MIT). Fonts: Barlow, Oswald, Bebas Neue, Fredoka, Anton, Pacifico, Lobster, Alfa Slab One, Bangers, Bungee, Kaushan Script, Courier Prime and Creepster (SIL OFL), and Mountains of Christmas and Permanent Marker (Apache 2.0).

To change shelf lives, edit `caducidades.yaml` in the main project and run `scripts/exportar_web.py`. Then bump `VERSION` in `sw.js` and publish.
