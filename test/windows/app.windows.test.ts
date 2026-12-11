import { describe, it, expect, vi, beforeEach } from "vitest";

type Listener = (...args: unknown[]) => void;

const { FakeBrowserWindow, created } = vi.hoisted(() => {
  const created: InstanceType<typeof FakeBrowserWindow>[] = [];

  class FakeEmitter {
    onceListeners = new Map<string, Listener[]>();

    onListeners = new Map<string, Listener[]>();

    once = vi.fn((event: string, listener: Listener) => {
      this.onceListeners.set(event, [...(this.onceListeners.get(event) ?? []), listener]);
    });

    on = vi.fn((event: string, listener: Listener) => {
      this.onListeners.set(event, [...(this.onListeners.get(event) ?? []), listener]);
    });

    emit(event: string, ...args: unknown[]) {
      const onceListeners = this.onceListeners.get(event) ?? [];
      this.onceListeners.delete(event);

      [...onceListeners, ...(this.onListeners.get(event) ?? [])].forEach((listener) =>
        listener(...args)
      );
    }
  }

  class FakeBrowserWindow extends FakeEmitter {
    options: Record<string, unknown>;

    webContents = Object.assign(new FakeEmitter(), { send: vi.fn() });

    loadURL = vi.fn();

    show = vi.fn();

    constructor(options: Record<string, unknown>) {
      super();
      this.options = options;
      created.push(this);
    }
  }

  return { FakeBrowserWindow, created };
});

vi.mock("electron", () => ({ BrowserWindow: FakeBrowserWindow }));

vi.stubGlobal("MAIN_WINDOW_WEBPACK_ENTRY", "http://localhost/main_window");
vi.stubGlobal("MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY", "/preload/main.js");
vi.stubGlobal("ERROR_WINDOW_WEBPACK_ENTRY", "http://localhost/error_window");
vi.stubGlobal("ERROR_WINDOW_PRELOAD_WEBPACK_ENTRY", "/preload/error.js");

import { createMainWindow, createErrorWindow } from "../../src/windows/app.windows";

const lastWindow = () => created[created.length - 1];

describe("createMainWindow", () => {
  beforeEach(() => {
    created.length = 0;
  });

  it("creates a hidden window that loads the main entry", () => {
    createMainWindow("/icons/icon.png");

    const window = lastWindow();
    expect(window.options).toMatchObject({ show: false, icon: "/icons/icon.png" });
    expect(window.loadURL).toHaveBeenCalledWith("http://localhost/main_window");
  });

  it("stays hidden until the first render is ready", () => {
    createMainWindow("/icons/icon.png");

    const window = lastWindow();
    window.webContents.emit("did-finish-load");
    expect(window.show).not.toHaveBeenCalled();

    window.emit("ready-to-show");
    expect(window.show).toHaveBeenCalledTimes(1);
  });

  it("does not show the window again on later renders", () => {
    createMainWindow("/icons/icon.png");

    const window = lastWindow();
    window.emit("ready-to-show");
    window.emit("ready-to-show");
    window.webContents.emit("did-finish-load");

    expect(window.show).toHaveBeenCalledTimes(1);
  });
});

describe("createErrorWindow", () => {
  const startupError = { errorTitle: "Error iniciando", errorMessage: "Puerto en uso" };

  beforeEach(() => {
    created.length = 0;
  });

  it("creates a hidden window that loads the error entry", () => {
    createErrorWindow("/icons/icon.png", startupError);

    const window = lastWindow();
    expect(window.options).toMatchObject({ show: false, icon: "/icons/icon.png" });
    expect(window.loadURL).toHaveBeenCalledWith("http://localhost/error_window");
  });

  it("stays hidden until the first render is ready", () => {
    createErrorWindow("/icons/icon.png", startupError);

    const window = lastWindow();
    expect(window.show).not.toHaveBeenCalled();

    window.emit("ready-to-show");
    expect(window.show).toHaveBeenCalledTimes(1);
  });

  it("sends the startup error once the page has loaded", () => {
    createErrorWindow("/icons/icon.png", startupError);

    const window = lastWindow();
    expect(window.webContents.send).not.toHaveBeenCalled();

    window.webContents.emit("did-finish-load");
    window.webContents.emit("did-finish-load");

    expect(window.webContents.send).toHaveBeenCalledTimes(1);
    expect(window.webContents.send).toHaveBeenCalledWith("startup-error", startupError);
  });
});
