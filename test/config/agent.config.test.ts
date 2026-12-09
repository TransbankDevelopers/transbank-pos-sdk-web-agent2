import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import fs from "node:fs";
import path from "node:path";

const { userDataDir, logger } = await vi.hoisted(async () => {
  const nodeFs = await import("node:fs");
  const nodeOs = await import("node:os");
  const nodePath = await import("node:path");
  return {
    userDataDir: nodeFs.mkdtempSync(nodePath.join(nodeOs.tmpdir(), "agent-config-")) as string,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
  };
});

vi.mock("electron", () => ({ app: { getPath: () => userDataDir } }));
vi.mock("../../src/logger/logger", () => ({ default: logger }));

import { configFilePath, ensureConfigFile, readAllowedOrigins } from "../../src/config/agent.config";

describe("agent config", () => {
  beforeEach(() => {
    fs.rmSync(configFilePath, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  afterAll(() => {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  });

  it("stores config.json in the userData folder", () => {
    expect(configFilePath).toBe(path.join(userDataDir, "config.json"));
  });

  it("returns an empty list without logging when the file does not exist", () => {
    expect(readAllowedOrigins()).toEqual([]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("returns normalized origins and warns about invalid entries", () => {
    fs.writeFileSync(configFilePath, JSON.stringify({ allowedOrigins: ["https://Caja.cl/", "nope"] }));
    expect(readAllowedOrigins()).toEqual(["https://caja.cl"]);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("nope"));
  });

  it("reads the file again on every call", () => {
    fs.writeFileSync(configFilePath, JSON.stringify({ allowedOrigins: ["https://a.cl"] }));
    expect(readAllowedOrigins()).toEqual(["https://a.cl"]);
    fs.writeFileSync(configFilePath, JSON.stringify({ allowedOrigins: ["https://b.cl"] }));
    expect(readAllowedOrigins()).toEqual(["https://b.cl"]);
  });

  it("returns an empty list and logs an error when the JSON is invalid", () => {
    fs.writeFileSync(configFilePath, "{not json");
    expect(readAllowedOrigins()).toEqual([]);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("no es un JSON válido"));
  });

  it.each(["null", "[]", "\"text\"", "{}"])("returns an empty list for %s", (content) => {
    fs.writeFileSync(configFilePath, content);
    expect(readAllowedOrigins()).toEqual([]);
  });

  it("returns an empty list and logs an error when the file cannot be read", () => {
    fs.mkdirSync(configFilePath);
    expect(readAllowedOrigins()).toEqual([]);
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining("No se pudo leer"));
  });

  it("creates the file with an empty list", () => {
    ensureConfigFile();
    expect(JSON.parse(fs.readFileSync(configFilePath, "utf8"))).toEqual({ allowedOrigins: [] });
  });

  it("does not overwrite an existing file", () => {
    fs.writeFileSync(configFilePath, JSON.stringify({ allowedOrigins: ["https://a.cl"] }));
    ensureConfigFile();
    expect(readAllowedOrigins()).toEqual(["https://a.cl"]);
  });

  it("rethrows unexpected write errors", () => {
    const spy = vi.spyOn(fs, "writeFileSync").mockImplementationOnce(() => {
      throw Object.assign(new Error("denied"), { code: "EACCES" });
    });
    expect(() => ensureConfigFile()).toThrow("denied");
    spy.mockRestore();
  });
});
