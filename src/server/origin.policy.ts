const ALLOWED_HOSTS = new Set(["127.0.0.1:8090", "localhost:8090"]);

export interface NormalizedOrigins {
  origins: string[];
  invalid: unknown[];
}

export function isAllowedHost(host: string | undefined): boolean {
  return typeof host === "string" && ALLOWED_HOSTS.has(host.toLowerCase());
}

function toOrigin(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function normalizeOrigins(entries: unknown): NormalizedOrigins {
  const result: NormalizedOrigins = { origins: [], invalid: [] };

  if (!Array.isArray(entries)) {
    return result;
  }

  for (const entry of entries) {
    const origin = toOrigin(entry);

    if (origin === null) {
      result.invalid.push(entry);
    } else if (!result.origins.includes(origin)) {
      result.origins.push(origin);
    }
  }

  return result;
}

export function isAllowedOrigin(
  origin: string | undefined,
  allowedOrigins: string[]
): boolean {
  if (origin === undefined) {
    return true;
  }

  const normalized = toOrigin(origin);

  return normalized !== null && allowedOrigins.includes(normalized);
}
