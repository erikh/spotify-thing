const { app, BrowserWindow, globalShortcut, Menu, Tray, nativeImage, session } = require('electron');
const path = require('path');

const SPOTIFY_URL = 'https://open.spotify.com';

let mainWindow = null;
let tray = null;

// Spotify requires a standard Chrome user agent to work properly
function getChromeUserAgent() {
  const base = app.userAgentFallback;
  // Strip the Electron/<ver> and app-name tokens so Spotify sees a normal Chrome browser
  return base.replace(/Electron\/\S+ /g, '').replace(/spotifyd\/\S+ /g, '');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Spotify',
    icon: path.join(__dirname, 'icons', 'icon.png'),
    autoHideMenuBar: true,
    backgroundColor: '#121212',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Use a Chrome-like user agent so Spotify doesn't block us
  const userAgent = getChromeUserAgent();
  mainWindow.webContents.setUserAgent(userAgent);

  // Allow DRM (Widevine) content — needed for playback
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
    const allowed = [
      'media',
      'mediaKeySystem',
      'notifications',
      'fullscreen',
    ];
    callback(allowed.includes(permission));
  });

  mainWindow.loadURL(SPOTIFY_URL);

  // Open external links in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith('https://open.spotify.com')) {
      require('electron').shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  // Minimise to tray instead of quitting
  mainWindow.on('close', (event) => {
    if (!app.isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function createTray() {
  // Use a simple 16x16 empty image if no icon file exists; replaced at build time
  let icon;
  try {
    icon = nativeImage.createFromPath(path.join(__dirname, 'icons', 'icon.png'));
    icon = icon.resize({ width: 16, height: 16 });
  } catch {
    icon = nativeImage.createEmpty();
  }

  tray = new Tray(icon);
  tray.setToolTip('Spotify');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Play / Pause',
      click: () => sendMediaCommand('toggle'),
    },
    {
      label: 'Next',
      click: () => sendMediaCommand('next'),
    },
    {
      label: 'Previous',
      click: () => sendMediaCommand('previous'),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);

  tray.on('click', () => {
    if (mainWindow) {
      if (mainWindow.isVisible()) {
        mainWindow.focus();
      } else {
        mainWindow.show();
      }
    }
  });
}

function sendMediaCommand(command) {
  if (!mainWindow) return;

  const scripts = {
    toggle: `document.querySelector('[data-testid="control-button-playpause"]')?.click();`,
    next: `document.querySelector('[data-testid="control-button-skip-forward"]')?.click();`,
    previous: `document.querySelector('[data-testid="control-button-skip-back"]')?.click();`,
  };

  mainWindow.webContents.executeJavaScript(scripts[command]).catch(() => {});
}

function registerMediaKeys() {
  // These work as global shortcuts for keyboards without dedicated media keys.
  // On most Linux DEs the OS-level MPRIS integration (via the preload script)
  // handles real media keys automatically.
  const bindings = {
    'MediaPlayPause': () => sendMediaCommand('toggle'),
    'MediaNextTrack': () => sendMediaCommand('next'),
    'MediaPreviousTrack': () => sendMediaCommand('previous'),
  };

  for (const [key, handler] of Object.entries(bindings)) {
    try {
      globalShortcut.register(key, handler);
    } catch {
      // Not all environments support every media key — that's fine
    }
  }
}

// ── App lifecycle ──────────────────────────────────────────────────────

app.whenReady().then(() => {
  createWindow();
  createTray();
  registerMediaKeys();
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  } else {
    mainWindow.show();
  }
});

app.on('window-all-closed', () => {
  // On Linux, keep running in tray
  if (process.platform !== 'darwin' && app.isQuitting) {
    app.quit();
  }
});

app.on('before-quit', () => {
  app.isQuitting = true;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});
