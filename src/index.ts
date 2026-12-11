import path from "path";
import url from "url";
import { app, BrowserWindow, nativeImage, Tray, Menu, protocol, net, ipcMain } from "electron";
import WindowsManager from "./windows.manager";
import { createMainWindow, createErrorWindow } from "./windows/app.windows";
import PosServer from "./server/pos.server";
import logger from "./logger/logger";
import { setAppMenu } from "./menu/main.menu";
import { setupAutoLaunch } from "./auto-launch/auto.launch";
import started from "electron-squirrel-startup";

const DEFAULT_ERROR_TITLE = "Error en la aplicación";
const DEFAULT_ERROR_MESSAGE = "Ha ocurrido un error al iniciar el agente";

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (started) {
  app.quit();
}

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
}

const originalConsoleLog = console.log;

console.log = (...args) => {
  originalConsoleLog(...args);

  logger.info([...args]);

  const windowsManager = WindowsManager.getMainWindow();

  if (windowsManager !== null) {
    windowsManager.webContents.send("log", [...args]);
  }
};

ipcMain.on("close-app", () => {
  app.quit();
});

const createWindow = (): void => {
  const mainWindow = createMainWindow(getAppIcon());

  mainWindow.removeMenu();

  WindowsManager.setMainWindow(mainWindow);

  let tray = null;

  mainWindow.on("minimize", () => {
    mainWindow.hide();
    tray = createTray(mainWindow);
  });

  mainWindow.on("restore", () => {
    mainWindow.show();
    tray.destroy();
  });

  // Open the DevTools.
  // mainWindow.webContents.openDevTools();
};

protocol.registerSchemesAsPrivileged([{ scheme: "media-loader", privileges: { bypassCSP: true } }]);

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.on("ready", async () => {
  if (process.platform == "darwin") {
    app.dock.setIcon(getAssetPath("icon.png"));
  }

  protocol.handle("media-loader", (request) => {
    const filePath = request.url.slice("media-loader://".length);
    const fullPath = path.join(__dirname, filePath);
    const urlPath = url.pathToFileURL(fullPath).toString();

    return net.fetch(urlPath);
  });

  setupAutoLaunch();
  setAppMenu();

  const posServer = new PosServer();
  posServer.start();

  posServer.io.httpServer.on("error", (err: NodeJS.ErrnoException) => {
    const isPortError = err.code === "EADDRINUSE";
    createErrorWindow(getAppIcon(), {
      errorTitle: isPortError ? "Error iniciando el servidor" : DEFAULT_ERROR_TITLE,
      errorMessage: isPortError
        ? "El puerto 8090 se encuentra en uso, no es posible iniciar el servidor"
        : DEFAULT_ERROR_MESSAGE
    });
  });

  posServer.io.httpServer.on("listening", () => {
    createWindow();
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on("window-all-closed", () => {
  app.quit();
});

app.on("activate", () => {
  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and import them here.

function getAssetPath(icon = ""): string {
  const iconPath = path.join(__dirname, `/assets/icons/${icon}`);

  return iconPath;
}

function getAppIcon(): string {
  switch (process.platform) {
    case "win32":
      return getAssetPath("icon.ico");
    case "darwin":
      return getAssetPath("icon.icns");
    default:
      return getAssetPath("icon.png");
  }
}

const createTray = (window: BrowserWindow) => {
  const tray = new Tray(createNativeImage());

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "Mostrar",
      click: function () {
        window.show();
      }
    },
    {
      label: "Salir",
      click: function () {
        app.quit();
      }
    }
  ]);

  tray.on("double-click", function () {
    window.show();
  });

  tray.setContextMenu(contextMenu);

  return tray;
};

const createNativeImage = () => {
  const icon: string = process.platform === "win32" ? "winTrayIcon.png" : "trayIcon.png";
  const appIcon: string = path.join(__dirname, `/assets/icons/trayIcons/${icon}`);

  const image = nativeImage.createFromPath(appIcon);

  image.setTemplateImage(true);

  return image;
};
