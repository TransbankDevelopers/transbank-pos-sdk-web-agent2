import { app } from "electron";
import fs from "node:fs";
import path from "node:path";
import logger from "../logger/logger";
import { normalizeOrigins } from "../server/origin.policy";

export const DEFAULT_MAX_CONNECTIONS = 1;

export type AgentConfig = {
  allowedOrigins: string[];
  maxConnections: number;
};

const DEFAULT_CONFIG: AgentConfig = {
  allowedOrigins: [],
  maxConnections: DEFAULT_MAX_CONNECTIONS
};

export const configFilePath = path.join(app.getPath("userData"), "config.json");

function readConfigObject(): Record<string, unknown> {
  let content: string;

  try {
    content = fs.readFileSync(configFilePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      logger.error(`No se pudo leer ${configFilePath}: ${error}`);
    }

    return {};
  }

  let config: unknown;

  try {
    config = JSON.parse(content);
  } catch (error) {
    logger.error(`El archivo ${configFilePath} no es un JSON válido: ${error}`);

    return {};
  }

  return typeof config === "object" && config !== null && !Array.isArray(config)
    ? (config as Record<string, unknown>)
    : {};
}

function parseAllowedOrigins(value: unknown): string[] {
  const { origins, invalid } = normalizeOrigins(value);

  if (invalid.length > 0) {
    logger.warn(
      `Orígenes inválidos ignorados en ${configFilePath}: ${JSON.stringify(invalid)}`
    );
  }

  return origins;
}

function parseMaxConnections(value: unknown): number {
  if (value === undefined) {
    return DEFAULT_MAX_CONNECTIONS;
  }

  if (typeof value === "number" && Number.isInteger(value) && value >= 1) {
    return value;
  }

  logger.warn(
    `Valor inválido de maxConnections en ${configFilePath}: ${JSON.stringify(value)}. Se usa ${DEFAULT_MAX_CONNECTIONS}`
  );

  return DEFAULT_MAX_CONNECTIONS;
}

export function readAgentConfig(): AgentConfig {
  const config = readConfigObject();

  return {
    allowedOrigins: parseAllowedOrigins(config.allowedOrigins),
    maxConnections: parseMaxConnections(config.maxConnections)
  };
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
