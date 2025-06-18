const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const { fork } = require("child_process");

function createWindow() {
  const win = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile("index.html");
}

app.whenReady().then(createWindow);

// Folder pickers
ipcMain.handle("select-folder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory"],
  });
  return result.canceled ? null : result.filePaths[0];
});

// ✅ Run automation.js safely inside Electron package
ipcMain.handle("run-automation", async (event, folderPath) => {
  return new Promise((resolve) => {
    const scriptPath = path.join(__dirname, "automation.js");

    const child = fork(scriptPath, [folderPath], {
      stdio: ["pipe", "pipe", "pipe", "ipc"],
    });

    child.stdout.on("data", (data) => {
      event.sender.send("automation-log", data.toString());
    });

    child.stderr.on("data", (data) => {
      event.sender.send("automation-log", "\u274C ERROR: " + data.toString());
    });

    child.on("exit", (code) => {
      event.sender.send(
        "automation-log",
        `\n\u2705 Script finished with exit code ${code}`
      );
      resolve();
    });
  });
});
