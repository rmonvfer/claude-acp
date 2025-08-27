import type {
  JsonRpcRequest,
  JsonRpcResponse,
  JsonRpcNotification,
  JsonRpcError,
} from "./types";

export class JsonRpcServer {
  private methods = new Map<string, (params: any) => Promise<any>>();
  private buffer = "";

  constructor() {
    this.setupStdioHandlers();
  }

  private setupStdioHandlers() {
    process.stdin.setEncoding("utf8");
    
    process.stdin.on("data", (chunk: string) => {
      this.buffer += chunk;
      this.processBuffer();
    });

    process.stdin.on("end", () => {
      process.exit(0);
    });
  }

  private processBuffer() {
    const lines = this.buffer.split("\n");
    
    for (let i = 0; i < lines.length - 1; i++) {
      const line = lines[i]?.trim();
      if (line) {
        try {
          const message = JSON.parse(line);
          this.handleMessage(message);
        } catch (error) {
          this.sendError(null, -32700, "Parse error");
        }
      }
    }
    
    this.buffer = lines[lines.length - 1] || "";
  }

  private async handleMessage(message: JsonRpcRequest | JsonRpcNotification) {
    if ("id" in message) {
      await this.handleRequest(message as JsonRpcRequest);
    } else {
      await this.handleNotification(message as JsonRpcNotification);
    }
  }

  private async handleRequest(request: JsonRpcRequest) {
    const handler = this.methods.get(request.method);
    
    if (!handler) {
      if (request.id !== undefined) {
        this.sendError(request.id, -32601, `Method not found: ${request.method}`);
      }
      return;
    }

    try {
      const result = await handler(request.params);
      if (request.id !== undefined) {
        this.sendResponse(request.id, result);
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Internal error";
      if (request.id !== undefined) {
        this.sendError(request.id, -32603, errorMessage);
      }
    }
  }

  private async handleNotification(notification: JsonRpcNotification) {
    const handler = this.methods.get(notification.method);
    
    if (handler) {
      try {
        await handler(notification.params);
      } catch (error) {
        console.error(`Error handling notification ${notification.method}:`, error);
      }
    }
  }

  public registerMethod(name: string, handler: (params: any) => Promise<any>) {
    this.methods.set(name, handler);
  }

  public sendResponse(id: string | number, result: any) {
    const response: JsonRpcResponse = {
      jsonrpc: "2.0",
      id,
      result,
    };
    this.send(response);
  }

  public sendError(id: string | number | null, code: number, message: string, data?: any) {
    if (id === null) return;
    
    const response: JsonRpcResponse = {
      jsonrpc: "2.0",
      id,
      error: { code, message, data },
    };
    this.send(response);
  }

  public sendNotification(method: string, params: any) {
    const notification: JsonRpcNotification = {
      jsonrpc: "2.0",
      method,
      params,
    };
    this.send(notification);
  }

  private send(message: JsonRpcResponse | JsonRpcNotification) {
    const json = JSON.stringify(message);
    process.stdout.write(json + "\n");
  }
}