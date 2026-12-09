
import * as http from "http";
import * as socketIo from "socket.io";
import WindowsManager from "../windows.manager";
import { version } from '../../package.json';
import PosHandler from "./pos.handler";
import pos from "../pos";
import logger from "../logger/logger";
import { readAllowedOrigins } from "../config/agent.config";
import { isAllowedHost, isAllowedOrigin } from "./origin.policy";
import { Command, validateEventName, validateParams } from "./payload.validator";

const PORT = 8090;
const HOST = "127.0.0.1";
const MAX_HTTP_BUFFER_SIZE = 16 * 1024;
const INVALID_REQUEST_EVENT = "invalid_request.response";
const MAX_CONNECTIONS = 50;
const CORS_METHODS = ['GET', 'POST'];

const allowedOriginsByRequest = new WeakMap<http.IncomingMessage, string[]>();

function allowedOriginsFor(req: http.IncomingMessage): string[] {
  let allowedOrigins = allowedOriginsByRequest.get(req);
  if (allowedOrigins === undefined) {
    allowedOrigins = readAllowedOrigins();
    allowedOriginsByRequest.set(req, allowedOrigins);
  }
  return allowedOrigins;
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

function allowRequest(
  req: http.IncomingMessage,
  callback: (err: string | null | undefined, success: boolean) => void
): void {
  const { host, origin } = req.headers;

  if (!isAllowedHost(host)) {
    logger.warn(`Conexión rechazada por Host no permitido. Origin: ${origin}, Host: ${host}`);
    callback("Host no permitido", false);
    return;
  }

  if (!isAllowedOrigin(origin, allowedOriginsFor(req))) {
    logger.warn(`Conexión rechazada por Origin no permitido. Origin: ${origin}, Host: ${host}`);
    callback("Origin no permitido", false);
    return;
  }

  callback(null, true);
}

type CommandHandler = (handler: PosHandler, params: Record<string, unknown>, eventName: string) => void;

const COMMANDS: Record<Command, CommandHandler> = {
  openPort: (h, p, e) => h.openPort(p.port as string, p.baudrate as number, e),
  closePort: (h, _p, e) => h.closePort(e),
  getPortStatus: (h, _p, e) => h.getPortStatus(e),
  listPorts: (h, _p, e) => h.listPorts(e),
  autoconnect: (h, p, e) => h.autoConnect(p.baudrate as number, e),
  poll: (h, _p, e) => h.poll(e),
  loadKeys: (h, _p, e) => h.loadKeys(e),
  closeDay: (h, _p, e) => h.closeDay(e),
  getTotals: (h, _p, e) => h.getTotals(e),
  getLastSale: (h, _p, e) => h.getLastSale(e),
  salesDetail: (h, p, e) => h.salesDetail(p.printOnPos as boolean, e),
  refund: (h, p, e) => h.refund(p.operationId as string, e),
  changeToNormalMode: (h, _p, e) => h.changeToNormalMode(e),
  sale: (h, p, e) => h.sale(p.amount as number, p.ticket as string, e),
  multicodeSale: (h, p, e) =>
    h.multicodeSale(p.amount as number, p.ticket as string, p.commerceCode as string, e)
};

export default class PosServer {
  io: socketIo.Server;
  constructor() {
    const httpServer = http.createServer();
    httpServer.maxConnections = MAX_CONNECTIONS;

    this.io = new socketIo.Server(httpServer, {
      cors,
      allowRequest,
      maxHttpBufferSize: MAX_HTTP_BUFFER_SIZE
    });

    httpServer.listen(PORT, HOST);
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
            socket.emit(INVALID_REQUEST_EVENT, { success: false, message: eventName.message, command });
            return;
          }

          const params = validateParams(command as Command, payload);

          if (params.valid === false) {
            logger.warn(`Solicitud ${command} rechazada: ${params.message}`);
            socket.emit(eventName.value, { success: false, message: params.message });
            return;
          }
          
          try {
            run(posHandler, params.value, eventName.value);
          } catch (e) {
            logger.error(`Error procesando ${command}: ${e}`);
            socket.emit(eventName.value, { success: false, message: String(e) });
          }
        });
      }
    });
  }
}
