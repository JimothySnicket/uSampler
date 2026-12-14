---
layout: default
title: Privacy Policy — uSampler
---

# uSampler Privacy Policy

**Last Updated:** December 2026

## Overview

uSampler is committed to protecting your privacy. This Privacy Policy explains how we handle data when you use the uSampler Chrome extension.

## Data Collection and Storage

### Audio Data
- **What we collect:** Audio recordings captured from browser tabs at your request
- **How we use it:** Audio data is processed locally on your device for sampling, editing, and export functionality
- **Storage:** Audio clips are auto-saved locally in your browser using IndexedDB so they persist when you close and reopen the Side Panel
- **Transmission:** Audio data is never transmitted to external servers. All processing occurs entirely on your device.

### Settings and Preferences
- **What we collect:** Local preferences such as your chosen export format (WAV/MP3)
- **How we use it:** To remember your preferred format between uses
- **Storage:** Stored locally in your browser using Chrome's `storage.local` API
- **Transmission:** Settings are never transmitted to external servers

### Extension Usage
- **What we collect:** No usage analytics or telemetry data is collected
- **Transmission:** No data of any kind is sent to external servers

## Permissions

uSampler requires the following permissions:

- **sidePanel:** Required to display uSampler docked inside Chrome's Side Panel
- **tabCapture:** Required to capture lossless audio from browser tabs
- **activeTab:** Required to connect to the current browser tab when you click the extension icon
- **downloads:** Required to save exported WAV, MP3, and ZIP files to your device
- **storage:** Required to save your export format preferences locally

## Data Security

- All audio processing occurs locally on your device
- No data is transmitted to external servers
- Data is stored using browser-provided local storage APIs
- We do not have access to your audio recordings or settings

## Third-Party Services

uSampler does not use any third-party analytics, advertising, or tracking services. All functionality is self-contained within the extension.

## Third-Party Libraries

uSampler uses open-source libraries for local audio processing. See [Third-Party Licenses](third-party-licenses) for full details. Notable:
- **LAME** (via lamejs) for MP3 encoding — LGPL-3.0 license
- All libraries run locally; none transmit data externally

## Data Deletion

You can delete your data at any time by:
- Deleting individual clips inside uSampler
- Clearing extension data through Chrome's extension management page
- Uninstalling the extension (this removes all locally stored data)

## Children's Privacy

uSampler is not intended for users under the age of 13. We do not knowingly collect personal information from children.

## Changes to This Policy

We may update this Privacy Policy from time to time. We will notify you of any changes by posting the new Privacy Policy and updating the "Last Updated" date.

## Contact

If you have questions about this Privacy Policy:
- Open an issue at [GitHub Issues](https://github.com/JimothySnicket/uSampler/issues)
- Or contact us through the Chrome Web Store listing

## Compliance

This extension complies with:
- Chrome Web Store Program Policies
- General Data Protection Regulation (GDPR)
- California Consumer Privacy Act (CCPA)
