# uSampler

Simple, lossless tab audio sampler built for Chrome's Side Panel. Capture audio from any browser tab right beside your video or player, zoom in for clean de-clicked cuts, drag clips straight out to your desktop or DAW, or save as WAV/MP3.

All processing happens 100% locally — your recordings never leave your device.

## Features

- **Docked Side Panel** — sits cleanly alongside YouTube, Spotify, or any tab without blocking playback controls (plus one-click expand to a full browser tab)
- **Lossless tab capture** — AudioWorklet-based PCM recording at native sample rate while keeping your tab audible
- **Precision zoom & de-clicked crop** — 1×–20× scroll-wheel zoom, slim cut handles, and automatic zero-crossing snap + 3 ms micro-fade to eliminate pops
- **Drag straight to desktop or DAW** — grab the waveform, the Drag pill, or any clip row to drag out in your chosen WAV or MP3 format
- **One-click Save & batch ZIP** — WAV (16-bit, 24-bit, 32-bit float) and MP3 (128, 192, 320 kbps), plus Export All (.zip)
- **Sound tools (tucked away until needed)** — Noise Reduction, 3-band EQ with live curve preview, Time Stretch, Reverse, and one-click Normalize
- **Automatic local clip storage** — clips auto-save in IndexedDB so they're still there when you reopen the panel

## Install

### From Chrome Web Store
[Install from Chrome Web Store](https://chromewebstore.google.com/detail/usampler/aloekkflidfdkcojjankhggdldjlbfem)

### From Source
```bash
npm ci
npm run build
```
Then load `dist/` as an unpacked extension at `chrome://extensions/` (Developer mode).

## Commands

```bash
npm run build            # Type-check and build production bundle into dist/
npm run verify:manifest  # Validate dist/manifest.json permissions, CSP, and assets
npm run type-check       # TypeScript checking only
npm run dev              # Vite dev server (UI preview only)
```

## Tech Stack

- React 19, TypeScript, Vite 6, Tailwind CSS v4
- Pure vanilla JS Web Audio core (`src/core/AudioEngine.js`) + AudioWorklet lossless PCM capture
- Bundled LAME (`public/lame.all.js`) for local MP3 encoding
- JSZip for batch ZIP export

## Permissions

| Permission | Why |
|-----------|-----|
| `sidePanel` | Open uSampler docked in Chrome's Side Panel |
| `tabCapture` | Capture lossless audio from browser tabs |
| `activeTab` | Connect to the active tab when you click the uSampler icon |
| `downloads` | Save exported WAV, MP3, and ZIP files to your Downloads folder |
| `storage` | Remember your preferred export format and settings locally |

## Third-Party Licenses

See [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) for full attribution.

MP3 encoding uses **LAME** (via lamejs) under LGPL-3.0. See https://lame.sourceforge.net

## Support

- Issues & feature requests: https://github.com/JimothySnicket/uSampler/issues
- Support development: https://ko-fi.com/W7W51UG11V

## License

All rights reserved.
