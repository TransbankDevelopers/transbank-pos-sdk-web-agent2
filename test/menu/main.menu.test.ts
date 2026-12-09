import { describe, it, expect, vi, beforeEach } from "vitest";
import type { MenuItemConstructorOptions } from "electron";

const { electron, logger, config } = vi.hoisted(() => ({
  electron: {
    Menu: { buildFromTemplate: vi.fn((template) => template), setApplicationMenu: vi.fn() },
    shell: { openPath: vi.fn() },
    app: { name: "Agente" }
  },
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  config: { configFilePath: "/user/data/config.json", ensureConfigFile: vi.fn() }
}));

vi.mock("electron", () => electron);
vi.mock("../../src/logger/logger", () => ({ default: logger, logDirectory: "/logs" }));
vi.mock("../../src/config/agent.config", () => config);
vi.mock("../../src/auto-launch/auto.launch", () => ({
  isAutoLaunchEnabled: vi.fn().mockResolvedValue(false),
  toggleAutoLaunch: vi.fn()
}));

import { setAppMenu } from "../../src/menu/main.menu";

const findItem = (items: MenuItemConstructorOptions[], label: string): MenuItemConstructorOptions | undefined => {
  for (const item of items) {
    if (item.label === label) {
      return item;
    }
    if (Array.isArray(item.submenu)) {
      const found = findItem(item.submenu, label);
      if (found) {
        return found;
      }
    }
  }
  return undefined;
};

const clickMenuItem = async (label: string): Promise<void> => {
  await setAppMenu();
  const template = electron.Menu.setApplicationMenu.mock.calls.at(-1)[0];
  const item = findItem(template, label);
  expect(item).toBeDefined();
  await (item.click as unknown as () => Promise<void>)();
};

describe("main menu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("adds the allowed origins option to the File menu", async () => {
    await setAppMenu();
    const template = electron.Menu.setApplicationMenu.mock.calls[0][0];
    const fileMenu = template.find((item) => item.label === "Archivo");
    expect(fileMenu.submenu.map((item) => item.label)).toContain("Configurar orígenes permitidos");
  });

  it("creates and opens config.json", async () => {
    electron.shell.openPath.mockResolvedValue("");
    await clickMenuItem("Configurar orígenes permitidos");
    expect(config.ensureConfigFile).toHaveBeenCalled();
    expect(electron.shell.openPath).toHaveBeenCalledWith("/user/data/config.json");
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("logs when the file cannot be opened", async () => {
    electron.shell.openPath.mockResolvedValue("no editor");
    await clickMenuItem("Configurar orígenes permitidos");
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("no editor"));
  });

  it("logs and does not open the file when it cannot be created", async () => {
    config.ensureConfigFile.mockImplementationOnce(() => {
      throw new Error("denied");
    });
    await clickMenuItem("Configurar orígenes permitidos");
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("denied"));
    expect(electron.shell.openPath).not.toHaveBeenCalled();
  });

  it("opens the logs folder", async () => {
    electron.shell.openPath.mockResolvedValue("");
    await clickMenuItem("Abrir Carpeta de Logs");
    expect(electron.shell.openPath).toHaveBeenCalledWith("/logs");
  });
});
