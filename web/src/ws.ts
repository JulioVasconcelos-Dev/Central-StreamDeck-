/** Central PWA - WebSocket Client with Reconnection */

export interface WSConfig {
  onOpen: () => void;
  onClose: () => void;
  onMessage: (msg: any) => void;
  onError: (err: string) => void;
}

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private config: WSConfig;
  private url: string = "";
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private messageQueue: any[] = [];
  private maxReconnectDelay = 30000; // 30s
  private baseReconnectDelay = 1000; // 1s
  private isIntentionalClose = false;

  constructor(config: WSConfig) {
    this.config = config;
  }

  connect(url: string) {
    this.url = url;
    this.isIntentionalClose = false;
    this.createConnection();
  }

  private createConnection() {
    try {
      this.ws = new WebSocket(this.url);
      this.ws.binaryType = "arraybuffer";

      this.ws.onopen = () => {
        console.log("[WS] Connected");
        this.reconnectAttempt = 0;
        this.startPing();
        this.flushQueue();
        this.config.onOpen();
      };

      this.ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.config.onMessage(msg);
        } catch (e) {
          console.warn("[WS] Invalid message:", event.data);
        }
      };

      this.ws.onclose = (event) => {
        console.log("[WS] Closed:", event.code, event.reason);
        this.stopPing();
        this.config.onClose();
        if (!this.isIntentionalClose) {
          this.scheduleReconnect();
        }
      };

      this.ws.onerror = (event) => {
        console.error("[WS] Error:", event);
        this.config.onError("Erro de conexão");
      };
    } catch (e) {
      console.error("[WS] Failed to create connection:", e);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer) return;

    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempt) +
        Math.random() * 1000,
      this.maxReconnectDelay
    );

    console.log(`[WS] Reconnecting in ${Math.round(delay)}ms (attempt ${this.reconnectAttempt + 1})`);
    this.reconnectAttempt++;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.createConnection();
    }, delay);
  }

  private startPing() {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.send({ type: "ping" });
      }
    }, 25000); // 25s
  }

  private stopPing() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private flushQueue() {
    while (this.messageQueue.length > 0) {
      const msg = this.messageQueue.shift();
      this.send(msg);
    }
  }

  send(msg: any) {
    const data = JSON.stringify(msg);
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    } else {
      // Queue for later
      this.messageQueue.push(msg);
      if (this.messageQueue.length > 100) {
        this.messageQueue.shift(); // Prevent memory leak
      }
    }
  }

  disconnect() {
    this.isIntentionalClose = true;
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, "Client disconnect");
      this.ws = null;
    }
    this.messageQueue = [];
  }

  get readyState(): number {
    return this.ws?.readyState ?? WebSocket.CLOSED;
  }
}