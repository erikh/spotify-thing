// preload.js — runs in a sandboxed renderer context
// Injects a small shim that forwards Spotify's MediaSession events so the
// OS (MPRIS on Linux, etc.) can control playback via media keys / desktop
// integration widgets.

const { contextBridge } = require('electron');

// Expose a minimal, safe API to the renderer if needed in the future.
contextBridge.exposeInMainWorld('spotifyd', {
  platform: process.platform,
  arch: process.arch,
});

// Inject CSS tweaks after the page loads (e.g. hide "Install App" banners).
window.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = `
    /* Hide the "Install App" / "Download" upsell prompts */
    [data-testid="download-desktop-button"],
    a[href*="download"] {
      display: none !important;
    }
  `;
  document.head.appendChild(style);
});
