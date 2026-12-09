export type Validation<T> =
  | { valid: true; value: T }
  | { valid: false; message: string };

export type Command =
  | "openPort"
  | "closePort"
  | "getPortStatus"
  | "listPorts"
  | "autoconnect"
  | "poll"
  | "loadKeys"
  | "closeDay"
  | "getTotals"
  | "getLastSale"
  | "salesDetail"
  | "refund"
  | "changeToNormalMode"
  | "sale"
  | "multicodeSale";

type Payload = Record<string, unknown>;

const EVENT_NAME_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;
const RESERVED_EVENT_NAMES = new Set([
  "connect",
  "connect_error",
  "disconnect",
  "disconnecting",
  "error",
  "newListener",
  "removeListener"
]);
const MAX_AMOUNT = 999999999;
const MAX_TICKET_LENGTH = 6;
const MAX_COMMERCE_CODE_LENGTH = 12;
const MAX_OPERATION_ID_LENGTH = 6;
const MAX_PORT_LENGTH = 256;
const TICKET_PATTERN = /^[\x20-\x7B\x7D\x7E]+$/;
const NO_COMMERCE_CODE = "0";

function success<T>(value: T): Validation<T> {
  return { valid: true, value };
}

function failure<T>(message: string): Validation<T> {
  return { valid: false, message };
}

function isPayload(payload: unknown): payload is Payload {
  return typeof payload === "object" && payload !== null && !Array.isArray(payload);
}

function toDigits(value: unknown, maxLength: number): string | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? toDigits(String(value), maxLength) : null;
  }

  if (typeof value === "string" && /^\d+$/.test(value) && value.length <= maxLength) {
    return value;
  }

  return null;
}

function validateAmount(value: unknown): Validation<number> {
  const digits = toDigits(value, String(MAX_AMOUNT).length);
  const amount = digits === null ? 0 : Number(digits);

  if (amount < 1 || amount > MAX_AMOUNT) {
    return failure(`amount debe ser un entero entre 1 y ${MAX_AMOUNT}`);
  }

  return success(amount);
}

function validateTicket(value: unknown): Validation<string> {
  const ticket =
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
      ? String(value)
      : value;

  if (
    typeof ticket !== "string" ||
    ticket.length > MAX_TICKET_LENGTH ||
    !TICKET_PATTERN.test(ticket)
  ) {
    return failure(
      `ticket debe tener entre 1 y ${MAX_TICKET_LENGTH} caracteres ASCII imprimibles, sin '|'`
    );
  }

  return success(ticket);
}

function validateCommerceCode(value: unknown): Validation<string> {
  if (value === undefined || value === null || value === "") {
    return success(NO_COMMERCE_CODE);
  }

  const commerceCode = toDigits(value, MAX_COMMERCE_CODE_LENGTH);

  if (commerceCode === null) {
    return failure(
      `commerceCode debe ser numérico y tener hasta ${MAX_COMMERCE_CODE_LENGTH} dígitos`
    );
  }

  return success(commerceCode);
}

function validateOperationId(value: unknown): Validation<string> {
  const operationId = toDigits(value, MAX_OPERATION_ID_LENGTH);

  if (operationId === null) {
    return failure(
      `operationId debe ser numérico y tener hasta ${MAX_OPERATION_ID_LENGTH} dígitos`
    );
  }

  return success(operationId);
}

function validatePrintOnPos(value: unknown): Validation<boolean> {
  if (value === undefined) {
    return success(false);
  }

  if (typeof value === "boolean") {
    return success(value);
  }

  if (value === "true" || value === "1") {
    return success(true);
  }

  if (value === "false" || value === "0") {
    return success(false);
  }

  return failure("printOnPos debe ser un booleano");
}

function validateBaudrate(value: unknown): Validation<number | undefined> {
  if (value === undefined) {
    return success(undefined);
  }

  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) {
    return failure("baudrate debe ser un entero positivo");
  }

  return success(value);
}

function validatePort(value: unknown): Validation<string> {
  if (typeof value !== "string" || value.length < 1 || value.length > MAX_PORT_LENGTH) {
    return failure(`port debe ser un texto de entre 1 y ${MAX_PORT_LENGTH} caracteres`);
  }

  return success(value);
}

function combine(
  fields: Record<string, Validation<unknown>>
): Validation<Record<string, unknown>> {
  const value: Record<string, unknown> = {};

  for (const [name, result] of Object.entries(fields)) {
    if (result.valid === false) {
      return failure(result.message);
    }

    value[name] = result.value;
  }

  return success(value);
}

export function validateEventName(payload: unknown): Validation<string> {
  if (!isPayload(payload)) {
    return failure("El payload debe ser un objeto");
  }

  const { eventName } = payload;

  if (
    typeof eventName !== "string" ||
    !EVENT_NAME_PATTERN.test(eventName) ||
    RESERVED_EVENT_NAMES.has(eventName)
  ) {
    return failure("eventName inválido");
  }

  return success(eventName);
}

export function validateParams(
  command: Command,
  payload: unknown
): Validation<Record<string, unknown>> {
  if (!isPayload(payload)) {
    return failure("El payload debe ser un objeto");
  }

  switch (command) {
    case "openPort":
      return combine({
        port: validatePort(payload.port),
        baudrate: validateBaudrate(payload.baudrate)
      });
    case "autoconnect":
      return combine({ baudrate: validateBaudrate(payload.baudrate) });
    case "salesDetail":
      return combine({ printOnPos: validatePrintOnPos(payload.printOnPos) });
    case "refund":
      return combine({ operationId: validateOperationId(payload.operationId) });
    case "sale":
      return combine({
        amount: validateAmount(payload.amount),
        ticket: validateTicket(payload.ticket)
      });
    case "multicodeSale":
      return combine({
        amount: validateAmount(payload.amount),
        ticket: validateTicket(payload.ticket),
        commerceCode: validateCommerceCode(payload.commerceCode)
      });
    default:
      return success({});
  }
}
