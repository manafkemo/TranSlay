const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electron", {
  isElectron: true,
  getDockState: () => ipcRenderer.invoke("get-dock-state"),
  getAppVersion: () => ipcRenderer.invoke("get-app-version"),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  installUpdate: () => ipcRenderer.send("install-update"),
  loadLocalData: () => ipcRenderer.invoke("load-local-data"),
  saveLocalData: (data) => ipcRenderer.invoke("save-local-data", data),
  getDataPath: () => ipcRenderer.invoke("get-data-path"),
  setExpanded: (expanded) => ipcRenderer.invoke("set-expanded", expanded),
  setDockSide: (side) => ipcRenderer.invoke("set-dock-side", side),
  setCollapseOnBlur: (enabled) => ipcRenderer.invoke("set-collapse-on-blur", enabled),
  setIgnoreMouseEvents: (ignore, options) =>
    ipcRenderer.send("set-ignore-mouse-events", ignore, options),
  pillDragStart: () => ipcRenderer.send("pill-drag-start"),
  pillDragMove: (deltaY) => ipcRenderer.send("pill-drag-move", deltaY),
  pillDragEnd: () => ipcRenderer.send("pill-drag-end"),
  toggleStartup: (enabled) => ipcRenderer.invoke("toggle-startup", enabled),
  getStartupStatus: () => ipcRenderer.invoke("get-startup-status"),
  setGlobalShortcut: (shortcut) => ipcRenderer.invoke("set-global-shortcut", shortcut),
  getGlobalShortcut: () => ipcRenderer.invoke("get-global-shortcut"),
  hideApp: () => ipcRenderer.send("hide-app"),
  closeApp: () => ipcRenderer.send("close-app"),
  confirmCloseApp: () => ipcRenderer.send("confirm-close-app"),
  onDockStateChange: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("dock-state", handler);
    return () => ipcRenderer.removeListener("dock-state", handler);
  },
  onFocusInput: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("focus-input", handler);
    return () => ipcRenderer.removeListener("focus-input", handler);
  },
  onUpdateStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("update-status", handler);
    return () => ipcRenderer.removeListener("update-status", handler);
  }
});
