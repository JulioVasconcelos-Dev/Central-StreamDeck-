/** Tests for WebSocket Client */

import { WebSocketClient } from "./ws";

// Mock WebSocket
class MockWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;
  url: string;
  binaryType = "";
  onopen: (() => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  sentMessages: string[] = [];

  constructor(url: string) {
    this.url = url;
    // Simulate async connection
    setTimeout(() => {
      if (this.readyState === MockWebSocket.CONNECTING) {
        this.readyState = MockWebSocket.OPEN;
        this.onopen?.();
      }
    }, 0);
  }

  send(data: string) {
    if (this.readyState !== MockWebSocket.OPEN) {
      throw new Error("WebSocket not open");
    }
    this.sentMessages.push(data);
  }

  close(code = 1000, reason = "") {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.(new CloseEvent("close", { code, reason }));
  }

  // Test helpers
  simulateMessage(data: any) {
    this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(data) }));
  }

  simulateError() {
    this.onerror?.(new Event("error"));
  }

  simulateClose(code = 1000, reason = "") {
    this.close(code, reason);
  }
}

// Replace global WebSocket
const originalWS = global.WebSocket;
beforeEach(() => {
  global.WebSocket = MockWebSocket as any;
  jest.useFakeTimers();
});

afterEach(() => {
  global.WebSocket = originalWS;
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe("WebSocketClient", () => {
  let client: WebSocketClient;
  let callbacks: {
    onOpen: jest.Mock;
    onClose: jest.Mock;
    onMessage: jest.Mock;
    onError: jest.Mock;
  };

  beforeEach(() => {
    callbacks = {
      onOpen: jest.fn(),
      onClose: jest.fn(),
      onMessage: jest.fn(),
      onError: jest.fn(),
    };
    client = new WebSocketClient(callbacks);
  });

  it("connects and calls onOpen", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    expect(callbacks.onOpen).toHaveBeenCalledTimes(1);
    expect(client.readyState).toBe(MockWebSocket.OPEN);
  });

  it("sends messages when connected", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    client.send({ type: "test", value: 123 });
    jest.runAllTimers();

    // Access the mock WS instance
    const ws = (client as any).ws as MockWebSocket;
    expect(ws.sentMessages).toContainEqual(JSON.stringify({ type: "test", value: 123 }));
  });

  it("queues messages when disconnected", () => {
    client.send({ type: "queued" });
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    expect(ws.sentMessages).toContainEqual(JSON.stringify({ type: "queued" }));
  });

  it("receives messages", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    ws.simulateMessage({ type: "server:msg", data: "hello" });

    expect(callbacks.onMessage).toHaveBeenCalledWith({ type: "server:msg", data: "hello" });
  });

  it("handles invalid JSON gracefully", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    ws.onmessage?.(new MessageEvent("message", { data: "not json" }));

    expect(callbacks.onMessage).not.toHaveBeenCalled();
  });

  it("calls onClose on disconnect", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    ws.simulateClose(1000, "normal");

    expect(callbacks.onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onError on error", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    ws.simulateError();

    expect(callbacks.onError).toHaveBeenCalledWith("Erro de conexão");
  });

  it("sends ping periodically", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    ws.sentMessages.length = 0; // Clear initial

    // Advance past ping interval (25s)
    jest.advanceTimersByTime(26000);

    expect(ws.sentMessages.some((m) => JSON.parse(m).type === "ping")).toBe(true);
  });

  it("reconnects on unexpected close", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws1 = (client as any).ws as MockWebSocket;
    ws1.simulateClose(1006, "abnormal"); // Not intentional

    // Should schedule reconnect
    jest.advanceTimersByTime(2000); // Past reconnect delay

    // New connection should be created
    expect((client as any).ws).not.toBe(ws1);
  });

  it("does not reconnect on intentional disconnect", () => {
    client.connect("wss://test.com");
    jest.runAllTimers();

    client.disconnect();

    const ws = (client as any).ws;
    expect(ws).toBeNull();
    expect(callbacks.onClose).toHaveBeenCalledTimes(1);

    // Advance time - should not reconnect
    jest.advanceTimersByTime(10000);
    expect((client as any).ws).toBeNull();
  });

  it("limits message queue size", () => {
    // Send 150 messages while disconnected
    for (let i = 0; i < 150; i++) {
      client.send({ type: "msg", i });
    }

    client.connect("wss://test.com");
    jest.runAllTimers();

    const ws = (client as any).ws as MockWebSocket;
    // Queue should be capped at 100
    expect(ws.sentMessages.length).toBeLessThanOrEqual(100);
  });
});