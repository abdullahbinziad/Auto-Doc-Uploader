const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  selectFolder: () => ipcRenderer.invoke("select-folder"),
  runAutomation: (folderPath) =>
    ipcRenderer.invoke("run-automation", folderPath),
  onLog: (callback) =>
    ipcRenderer.on("automation-log", (event, message) => callback(message)),
});
