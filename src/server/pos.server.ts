import * as http from "node:http";
import * as socketIo from "socket.io";
import WindowsManager from "../windows.manager";
import { version } from "../../package.json";
import PosHandler from "./pos.handler";
import pos from "../pos";
import logger from "../logger/logger";
import { AgentConfig, readAgentConfig } from "../config/agent.config";
import { isAllowedHost, isAllowedOrigin } from "./origin.policy";
import { Command, validateEventName, validateParams } from "./payload.validator";

const PORT = 8090;
const HOST = "127.0.0.1";
const MAX_HTTP_BUFFER_SIZE = 16 * 1024;
const INVALID_REQUEST_EVENT = "invalid_request.response";
const MAX_CONNECTIONS_MESSAGE = "Máximo de conexiones alcanzado";
const CORS_METHODS = ["GET", "POST"];

const configByRequest = new WeakMap<http.IncomingMessage, AgentConfig>();

function configFor(req: http.IncomingMessage): AgentConfig {
  let config = configByRequest.get(req);

  if (config === undefined) {
    config = readAgentConfig();
    configByRequest.set(req, config);
  }

  return config;
}

function allowedOriginsFor(req: http.IncomingMessage): string[] {
  return configFor(req).allowedOrigins;
}

function cors(
  req: http.IncomingMessage,
  callback: (err: Error | null, options: { origin: boolean; methods: string[] }) => void
): void {
  const { origin } = req.headers;
  callback(null, {
    origin: origin !== undefined && isAllowedOrigin(origin, allowedOriginsFor(req)),
    methods: CORS_METHODS
  });
}

function rejectionReason(req: http.IncomingMessage): string | null {
  const { host, origin } = req.headers;

  if (!isAllowedHost(host)) {
    logger.warn(`Conexión rechazada por Host no permitido. Origin: ${origin}, Host: ${host}`);

    return "Host no permitido";
  }

  if (!isAllowedOrigin(origin, allowedOriginsFor(req))) {
    logger.warn(`Conexión rechazada por Origin no permitido. Origin: ${origin}, Host: ${host}`);

    return "Origin no permitido";
  }

  return null;
}

type CommandHandler = (
  handler: PosHandler,
  eventName: string,
  params: Record<string, unknown>
) => void;

const COMMANDS: Record<Command, CommandHandler> = {
  openPort: (h, e, p) => h.openPort(p.port as string, p.baudrate as number | undefined, e),
  closePort: (h, e) => h.closePort(e),
  getPortStatus: (h, e) => h.getPortStatus(e),
  listPorts: (h, e) => h.listPorts(e),
  autoconnect: (h, e, p) => h.autoConnect(p.baudrate as number | undefined, e),
  poll: (h, e) => h.poll(e),
  loadKeys: (h, e) => h.loadKeys(e),
  closeDay: (h, e) => h.closeDay(e),
  getTotals: (h, e) => h.getTotals(e),
  getLastSale: (h, e) => h.getLastSale(e),
  salesDetail: (h, e, p) => h.salesDetail(p.printOnPos as boolean, e),
  refund: (h, e, p) => h.refund(p.operationId as string, e),
  changeToNormalMode: (h, e) => h.changeToNormalMode(e),
  sale: (h, e, p) => h.sale(p.amount as number, p.ticket as string, e),
  multicodeSale: (h, e, p) =>
    h.multicodeSale(p.amount as number, p.ticket as string, p.commerceCode as string, e)
};

export default class PosServer {
  io: socketIo.Server;
  private activeConnections = 0;

  constructor() {
    const httpServer = http.createServer();

    this.io = new socketIo.Server(httpServer, {
      cors,
      allowRequest: (req, callback) => this.allowRequest(req, callback),
      maxHttpBufferSize: MAX_HTTP_BUFFER_SIZE
    });
    this.io.use((socket, next) => this.limitConnections(socket, next));

    httpServer.listen(PORT, HOST);
  }

  private allowRequest(
    req: http.IncomingMessage,
    callback: (err: string | null | undefined, success: boolean) => void
  ): void {
    const reason = rejectionReason(req) ?? (this.isFull(req) ? MAX_CONNECTIONS_MESSAGE : null);

    callback(reason, reason === null);
  }

  private isFull(req: http.IncomingMessage): boolean {
    const { maxConnections } = configFor(req);

    if (this.activeConnections < maxConnections) {
      return false;
    }

    const { origin, host } = req.headers;
    logger.warn(
      `Conexión rechazada por máximo de conexiones alcanzado (${maxConnections}). Origin: ${origin}, Host: ${host}`
    );

    return true;
  }

  private limitConnections(socket: socketIo.Socket, next: (err?: Error) => void): void {
    if (this.isFull(socket.request)) {
      next(new Error(MAX_CONNECTIONS_MESSAGE));

      return;
    }

    this.activeConnections++;

    socket.conn.once("close", () => {
      this.activeConnections--;
    });

    next();
  }

  start(): void {
    let clientsCount = 0;

    function updateClientCount(count) {
      clientsCount = count;
      const windowsManager = WindowsManager.getMainWindow();

      if (windowsManager) {
        windowsManager.webContents.send("count", count);
      }
    }

    function updatePosConnectionStatus(connected: boolean): void {
      const windowsManager = WindowsManager.getMainWindow();

      if (windowsManager) {
        windowsManager.webContents.send("pos_status", connected);
      }
    }

    pos.on("port_opened", (port) => {
      this.io.emit("event.port_opened", port);
      updatePosConnectionStatus(true);
    });

    pos.on("port_closed", () => {
      this.io.emit("event.port_closed");
      updatePosConnectionStatus(false);
    });

    this.io.on("connection", (socket) => {
      updateClientCount(clientsCount + 1);
      const posHandler = new PosHandler(socket, pos);

      socket.on("disconnect", () => {
        updateClientCount(clientsCount - 1);
      });

      socket.on("getVersion", () => {
        socket.emit("getVersion.response", version);
      });

      for (const [command, run] of Object.entries(COMMANDS)) {
        socket.on(command, (payload) => {
          const eventName = validateEventName(payload);

          if (eventName.valid === false) {
            logger.warn(`Solicitud ${command} rechazada: ${eventName.message}`);
            socket.emit(INVALID_REQUEST_EVENT, {
              success: false,
              message: eventName.message,
              command
            });

            return;
          }

          const params = validateParams(command as Command, payload);

          if (params.valid === false) {
            logger.warn(`Solicitud ${command} rechazada: ${params.message}`);
            socket.emit(eventName.value, { success: false, message: params.message });

            return;
          }

          try {
            run(posHandler, eventName.value, params.value);
          } catch (e) {
            logger.error(`Error procesando ${command}: ${e}`);
            socket.emit(eventName.value, { success: false, message: String(e) });
          }
        });
      }
    });
  }
}
