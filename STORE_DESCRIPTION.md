# Chrome Web Store Listing Content

## Short Description (132 characters max)
Simple, lossless tab audio sampler in Chrome's Side Panel. Record, zoom & crop cleanly, drag to desktop/DAW, or save WAV/MP3.

## Detailed Description

### uSampler — Simple, Lossless Tab Audio Sampler

Capture clean, lossless audio from any browser tab right from Chrome's Side Panel — without floating popup windows covering your video or playback controls. All processing happens 100% locally on your device; your audio never touches a server.

### Key Features

**Docked Side Panel Workflow**
- Opens right beside YouTube, Spotify, or any browser tab so play/pause and scrub controls stay visible
- One-click expand into a full browser tab when you want wider editing space
- Keeps tab audio audible while capturing (with a quick mute toggle)

**Lossless Capture & Precision Cropping**
- Lossless PCM recording via AudioWorklet at native sample rate
- Live input level meter and rolling recording waveform
- Scroll-wheel zoom (1×–20×) with pan slider and slim precision cut handles
- Automatic zero-crossing snap + 3 ms micro-fade on crop to prevent clicks and pops

**Fast Export & Drag-and-Drop**
- Drag clips straight from the waveform, the Drag handle, or the clip list directly to your desktop, folder, or compatible DAW
- Export in WAV (16-bit, 24-bit, 32-bit float) or MP3 (128, 192, 320 kbps) — dragged files match your selected format
- Export all clips together as a single ZIP archive

**Clean Sound Tools (Hidden Until You Need Them)**
- One-click Normalize
- Collapsible Sound drawer with Noise Reduction, 3-Band EQ (with live frequency curve), Time Stretch, and Reverse
- Automatic local clip saving via IndexedDB

### Privacy & Security

- 100% local audio processing — zero external servers or uploads
- No analytics, tracking, or telemetry
- Minimal permissions (`sidePanel`, `tabCapture`, `activeTab`, `downloads`, `storage`)

### Version History

**2.0.0**
- Redesigned around Chrome's docked Side Panel (with optional full-tab view)
- Streamlined, beginner-friendly interface with collapsible Sound tools
- Added drag-to-desktop / DAW export in your chosen WAV or MP3 format
- Added 1×–20× scroll-wheel zoom with pan slider and surgical cut handles
- Added automatic zero-crossing snap and 3 ms de-click fades on crop
- Simplified permissions (removed `windows`)

**1.0.0**
- Initial public release with lossless AudioWorklet capture, waveform editing, EQ, noise gate, time stretch, and WAV/MP3 export
