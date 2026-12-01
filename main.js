const {
  app,
  BrowserWindow,
  ipcMain,
  globalShortcut,
  Tray,
  Menu,
  nativeImage,
  dialog,
  screen,
  clipboard
} = require("electron");
const path = require("path");
const fs = require("fs");

let win = null;
let tray = null;
let currentShortcut = "Alt+Space";
let isExpanded = true;
let collapseOnBlur = false;
let justExpandedAt = 0;
let windowDragStartY = 0;

// Fixed transparent overlay dimensions hosting:
// 380x540 chat card + connected 52px side tab + 24px shadow margin
const OVERLAY_WIDTH = 456;
const OVERLAY_HEIGHT = 576;

const configPath = path.join(app.getPath("userData"), "dock-state.json");
const dataFilePath = path.join(app.getPath("userData"), "translay-data.json");
let dockState = {
  dockSide: "right",
  overlayY: null
};

function loadDockState() {
  try {
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
      dockState = {
        dockSide: parsed.dockSide === "left" ? "left" : "right",
        overlayY: typeof parsed.overlayY === "number" ? parsed.overlayY : null
      };
    }
  } catch (e) {
    console.error("Failed to load dock state:", e);
  }
}

function saveDockState() {
  try {
    fs.writeFileSync(configPath, JSON.stringify(dockState), "utf8");
  } catch (e) {
    console.error("Failed to save dock state:", e);
  }
}

function getWorkArea() {
  return screen.getPrimaryDisplay().workArea;
}

function getOverlayDimensions() {
  const workArea = getWorkArea();
  return {
    width: Math.min(OVERLAY_WIDTH, workArea.width),
    height: Math.min(OVERLAY_HEIGHT, workArea.height)
  };
}

function clampOverlayY(y, height, workArea) {
  const minY = workArea.y;
  const maxY = Math.max(minY, workArea.y + workArea.height - height);
  return Math.min(maxY, Math.max(minY, Math.round(y)));
}

function getOverlayBounds() {
  const workArea = getWorkArea();
  const { width, height } = getOverlayDimensions();
  const x =
    dockState.dockSide === "left"
      ? workArea.x
      : workArea.x + workArea.width - width;

  const defaultY = workArea.y + (workArea.height - height) / 2;
  const y = clampOverlayY(
    dockState.overlayY !== null ? dockState.overlayY : defaultY,
    height,
    workArea
  );

  return { x, y, width, height };
}

function applyAlwaysOnTop() {
  if (!win || win.isDestroyed()) return;
  try {
    win.setAlwaysOnTop(true, "screen-saver");
    if (typeof win.setVisibleOnAllWorkspaces === "function") {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
  } catch (e) {
    console.error("Failed to apply always-on-top level:", e);
  }
}

function syncMouseIgnore(ignore) {
  if (!win || win.isDestroyed()) return;
  try {
    if (ignore) {
      win.setIgnoreMouseEvents(true, { forward: true });
    } else {
      win.setIgnoreMouseEvents(false);
    }
  } catch (e) {
    console.error("Failed to update ignoreMouseEvents:", e);
  }
}

function readCapturedClipboard() {
  try {
    let text = "";
    if (process.platform === "linux") {
      text = clipboard.readText("selection") || "";
    }
    if (!text.trim()) {
      text = clipboard.readText() || "";
    }
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > 5000) return "";
    return trimmed;
  } catch (e) {
    console.error("Clipboard read failed:", e);
    return "";
  }
}

function sendDockState(extra = {}) {
  if (!win || win.isDestroyed()) return;
  win.webContents.send("dock-state", {
    isExpanded,
    dockSide: dockState.dockSide,
    ...extra
  });
}

function expandWidget({ fromHotkey = false } = {}) {
  if (!win || win.isDestroyed()) return;
  isExpanded = true;
  justExpandedAt = Date.now();

  syncMouseIgnore(false);
  applyAlwaysOnTop();
  if (!win.isVisible()) {
    win.show();
  }
  win.focus();

  const capturedText = fromHotkey ? readCapturedClipboard() : "";
  sendDockState({ capturedText, fromHotkey });
  win.webContents.send("focus-input");
  refreshTrayMenu();
}

function collapseWidget() {
  if (!win || win.isDestroyed()) return;
  isExpanded = false;

  sendDockState();
  syncMouseIgnore(true);
  // Return keyboard focus to the underlying app (Notepad, browser, etc.)
  if (win.isFocused()) {
    win.blur();
  }
  refreshTrayMenu();
}

function toggleDockSide() {
  dockState.dockSide = dockState.dockSide === "right" ? "left" : "right";
  saveDockState();

  if (win && !win.isDestroyed()) {
    win.setBounds(getOverlayBounds(), false);
    applyAlwaysOnTop();
    sendDockState();
  }
  refreshTrayMenu();
}

// Single Instance Lock
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      expandWidget({ fromHotkey: false });
      dialog.showMessageBox(win, {
        type: "info",
        title: "TranSlay",
        message: "TranSlay is already running.",
        detail: "Use your global hotkey or click the floating robot tab / system tray icon."
      });
    }
  });
}

function resolveAppIconPath() {
  const candidates = [
    path.join(__dirname, "build", "icon.png"),
    path.join(__dirname, "dist", "translays-bot.png"),
    path.join(__dirname, "public", "translays-bot.png")
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function createWindow() {
  loadDockState();
  const initialBounds = getOverlayBounds();
  const appIconPath = resolveAppIconPath();

  win = new BrowserWindow({
    title: "TranSlay",
    ...(appIconPath ? { icon: appIconPath } : {}),
    x: initialBounds.x,
    y: initialBounds.y,
    width: initialBounds.width,
    height: initialBounds.height,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    skipTaskbar: false,
    alwaysOnTop: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  applyAlwaysOnTop();

  if (process.env.NODE_ENV === "development" || !app.isPackaged) {
    win.loadURL("http://localhost:5173");
  } else {
    win.loadFile(path.join(__dirname, "dist/index.html"));
  }

  win.once("ready-to-show", () => {
    win.setBounds(getOverlayBounds(), false);
    applyAlwaysOnTop();
    syncMouseIgnore(!isExpanded);
    win.show();
    if (isExpanded) {
      win.focus();
      win.webContents.send("focus-input");
    }
    sendDockState();
  });

  win.on("blur", () => {
    if (!win || win.isDestroyed()) return;
    if (Date.now() - justExpandedAt < 300) return;
    if (collapseOnBlur && isExpanded && !win.webContents.isDevToolsOpened()) {
      collapseWidget();
    }
  });

  // Closing the window collapses back to the edge mascot tab instead of quitting
  win.on("close", (e) => {
    if (!app.isQuiting) {
      e.preventDefault();
      collapseWidget();
      return false;
    }
    return true;
  });

  win.on("show", () => refreshTrayMenu());
  win.on("hide", () => refreshTrayMenu());
}

function refreshTrayMenu() {
  if (!tray) return;
  const visible = win && !win.isDestroyed() ? win.isVisible() : false;
  const sideLabel = dockState.dockSide === "right" ? "Right" : "Left";
  const nextSideLabel = dockState.dockSide === "right" ? "Left" : "Right";

  const contextMenu = Menu.buildFromTemplate([
    {
      label: isExpanded && visible ? "Collapse to Mascot Tab" : "Expand TranSlay Sidebar",
      click: () => {
        if (isExpanded && visible) {
          collapseWidget();
        } else {
          expandWidget({ fromHotkey: false });
        }
      }
    },
    {
      label: visible ? "Hide Widget" : "Show Widget",
      click: () => {
        if (!win || win.isDestroyed()) return;
        if (win.isVisible()) {
          win.hide();
        } else {
          win.show();
          applyAlwaysOnTop();
          syncMouseIgnore(!isExpanded);
        }
      }
    },
    {
      label: `Toggle Dock Side (${sideLabel} -> ${nextSideLabel})`,
      click: () => {
        toggleDockSide();
      }
    },
    { type: "separator" },
    {
      label: "Quit TranSlay",
      click: () => {
        app.isQuiting = true;
        app.quit();
      }
    }
  ]);

  tray.setContextMenu(contextMenu);
}

function createTray() {
  const botIconPath = resolveAppIconPath();
  let icon;
  if (botIconPath) {
    icon = nativeImage.createFromPath(botIconPath).resize({ width: 16, height: 16 });
  } else {
    icon = nativeImage.createFromDataURL(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAQUlEQVR4nGNggIKFC5f9JwUzoAMREbH/pGAGZJtJ1QzDYJdQ3YCvX7/jxbQ3AJthZIfBqAFUMIA+KZHizERpdgYANQPC9D0zXEIAAAAASUVORK5CYII="
    );
  }

  tray = new Tray(icon);
  tray.setToolTip("TranSlay — Floating Translation Assistant");
  refreshTrayMenu();

  tray.on("click", () => {
    if (!win || win.isDestroyed()) return;
    if (win.isVisible() && isExpanded) {
      collapseWidget();
    } else {
      expandWidget({ fromHotkey: false });
    }
  });

  tray.on("double-click", () => {
    expandWidget({ fromHotkey: false });
  });
}

// --- Global Shortcut Helper ---
function registerShortcut(shortcut) {
  try {
    if (currentShortcut) {
      globalShortcut.unregister(currentShortcut);
    }

    currentShortcut = shortcut;
    if (!shortcut) return true;

    const registered = globalShortcut.register(shortcut, () => {
      if (!win || win.isDestroyed()) return;
      if (!win.isVisible() || !isExpanded) {
        expandWidget({ fromHotkey: true });
      } else {
        collapseWidget();
      }
    });

    if (!registered) {
      console.error(`Failed to register shortcut: ${shortcut}`);
      return false;
    }
    console.log(`Successfully registered shortcut: ${shortcut}`);
    return true;
  } catch (err) {
    console.error("Error registering shortcut:", err);
    return false;
  }
}

// --- App Lifecycle ---
app.whenReady().then(() => {
  createWindow();
  createTray();

  if (!registerShortcut(currentShortcut)) {
    // Fallback if OS blocks Alt+Space globally
    registerShortcut("Control+Shift+Space");
  }

  screen.on("display-metrics-changed", () => {
    if (!win || win.isDestroyed()) return;
    win.setBounds(getOverlayBounds(), false);
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    } else {
      expandWidget({ fromHotkey: false });
    }
  });
});

app.on("will-quit", () => {
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

// --- IPC Handlers ---
ipcMain.handle("get-dock-state", () => {
  return {
    isExpanded,
    dockSide: dockState.dockSide
  };
});

ipcMain.handle("load-local-data", () => {
  try {
    if (fs.existsSync(dataFilePath)) {
      const raw = fs.readFileSync(dataFilePath, "utf8");
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error("Failed to load local TranSlay data:", e);
  }
  return null;
});

ipcMain.handle("save-local-data", (_event, payload) => {
  try {
    const dir = path.dirname(dataFilePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${dataFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), "utf8");
    fs.renameSync(tmpPath, dataFilePath);
    return true;
  } catch (e) {
    console.error("Failed to save local TranSlay data:", e);
    return false;
  }
});

ipcMain.handle("get-data-path", () => dataFilePath);

ipcMain.handle("set-expanded", (_event, nextExpanded) => {
  if (!win || win.isDestroyed()) return { isExpanded, dockSide: dockState.dockSide };

  isExpanded = Boolean(nextExpanded);

  if (isExpanded) {
    justExpandedAt = Date.now();
    syncMouseIgnore(false);
    applyAlwaysOnTop();
    if (!win.isVisible()) win.show();
    win.focus();
    win.webContents.send("focus-input");
  } else {
    syncMouseIgnore(true);
    if (win.isFocused()) win.blur();
  }

  refreshTrayMenu();
  return {
    isExpanded,
    dockSide: dockState.dockSide
  };
});

ipcMain.handle("set-dock-side", (_event, side) => {
  const nextSide = side === "left" ? "left" : "right";
  if (dockState.dockSide !== nextSide) {
    dockState.dockSide = nextSide;
    saveDockState();
  }
  if (win && !win.isDestroyed()) {
    win.setBounds(getOverlayBounds(), false);
    applyAlwaysOnTop();
  }
  refreshTrayMenu();
  return {
    isExpanded,
    dockSide: dockState.dockSide
  };
});

ipcMain.handle("set-collapse-on-blur", (_event, value) => {
  collapseOnBlur = Boolean(value);
  return true;
});

ipcMain.on("set-ignore-mouse-events", (_event, ignore, options) => {
  if (!win || win.isDestroyed()) return;
  if (ignore) {
    win.setIgnoreMouseEvents(true, options || { forward: true });
  } else {
    win.setIgnoreMouseEvents(false);
  }
});

ipcMain.on("pill-drag-start", () => {
  if (!win || win.isDestroyed()) return;
  const [, y] = win.getPosition();
  windowDragStartY = y;
});

ipcMain.on("pill-drag-move", (_event, deltaY) => {
  if (!win || win.isDestroyed()) return;
  const workArea = getWorkArea();
  const { height } = getOverlayDimensions();
  const clampedY = clampOverlayY(windowDragStartY + Number(deltaY || 0), height, workArea);
  const { x } = getOverlayBounds();
  dockState.overlayY = clampedY;
  win.setPosition(x, clampedY, false);
});

ipcMain.on("pill-drag-end", () => {
  saveDockState();
});

ipcMain.handle("toggle-startup", (_event, enabled) => {
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: app.getPath("exe")
    });
    return true;
  } catch (err) {
    console.error("Failed to toggle startup status:", err);
    return false;
  }
});

ipcMain.handle("get-startup-status", () => {
  try {
    return app.getLoginItemSettings().openAtLogin;
  } catch (err) {
    console.error("Failed to get startup status:", err);
    return false;
  }
});

const keyMap = {
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  CapsLock: "Capslock",
  Escape: "Escape"
};

ipcMain.handle("set-global-shortcut", (_event, shortcut) => {
  if (!shortcut) return false;

  const parts = shortcut.split("+").map((part) => {
    if (part === "ControlLeft" || part === "ControlRight" || part === "Control") return "Ctrl";
    if (part === "AltLeft" || part === "AltRight" || part === "Alt") return "Alt";
    if (part === "ShiftLeft" || part === "ShiftRight" || part === "Shift") return "Shift";
    if (part === "MetaLeft" || part === "MetaRight" || part === "Meta" || part === "Super") return "Super";

    let cleanPart = part;
    if (cleanPart.startsWith("Key")) {
      cleanPart = cleanPart.substring(3);
    } else if (cleanPart.startsWith("Digit")) {
      cleanPart = cleanPart.substring(5);
    }
    return keyMap[cleanPart] || cleanPart;
  });

  const nativeShortcut = parts.join("+");
  return registerShortcut(nativeShortcut);
});

ipcMain.handle("get-global-shortcut", () => currentShortcut);

ipcMain.on("hide-app", () => {
  if (win && !win.isDestroyed()) {
    win.hide();
    refreshTrayMenu();
  }
});

ipcMain.on("close-app", () => {
  app.isQuiting = true;
  app.quit();
});
