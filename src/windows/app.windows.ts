import { BrowserWindow } from "electron";

declare const MAIN_WINDOW_WEBPACK_ENTRY: string;
declare const MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY: string;
declare const ERROR_WINDOW_WEBPACK_ENTRY: string;
declare const ERROR_WINDOW_PRELOAD_WEBPACK_ENTRY: string;

export type StartupError = {
  errorTitle: string;
  errorMessage: string;
};

const showWhenReady = (window: BrowserWindow) => {
  window.once("ready-to-show", () => {
    window.show();
  });
};

export const createMainWindow = (icon: string): BrowserWindow => {
  const mainWindow = new BrowserWindow({
    height: 480,
    width: 640,
    icon,
    resizable: false,
    show: false,
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY
    }
  });

  showWhenReady(mainWindow);
  mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

  return mainWindow;
};

export const createErrorWindow = (icon: string, startupError: StartupError): BrowserWindow => {
  const errorWindow = new BrowserWindow({
    width: 450,
    height: 350,
    icon,
    resizable: false,
    show: false,
    title: "Error",
    webPreferences: {
      preload: ERROR_WINDOW_PRELOAD_WEBPACK_ENTRY,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  showWhenReady(errorWindow);

  errorWindow.webContents.once("did-finish-load", () => {
    errorWindow.webContents.send("startup-error", startupError);
  });

  errorWindow.loadURL(ERROR_WINDOW_WEBPACK_ENTRY);

  return errorWindow;
};
