import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import logger from "../logger/logger";
import { normalizeOrigins } from "../server/origin.policy";

const DEFAULT_CONFIG = { allowedOrigins: [] as string[] };

export const configFilePath = path.join(app.getPath("userData"), "config.json");

export function readAllowedOrigins(): string[] {
  let content: string;
  try {
    content = fs.readFileSync(configFilePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.error(`No se pudo leer ${configFilePath}: ${error}`);
    }
    return [];
  }

  let config: unknown;
  try {
    config = JSON.parse(content);
  } catch (error) {
    logger.error(`El archivo ${configFilePath} no es un JSON válido: ${error}`);
    return [];
  }

  const allowedOrigins =
    typeof config === "object" && config !== null
      ? (config as Record<string, unknown>).allowedOrigins
      : undefined;
  const { origins, invalid } = normalizeOrigins(allowedOrigins);
  if (invalid.length > 0) {
    logger.warn(
      `Orígenes inválidos ignorados en ${configFilePath}: ${JSON.stringify(invalid)}`
    );
  }
  return origins;
}

export function ensureConfigFile(): void {
  fs.mkdirSync(path.dirname(configFilePath), { recursive: true });
  try {
    fs.writeFileSync(configFilePath, JSON.stringify(DEFAULT_CONFIG, null, 2), {
      flag: "wx"
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw error;
    }
  }
}
