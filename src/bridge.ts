import { query } from "@anthropic-ai/claude-code";
import type {
  InitializeRequest,
  InitializeResponse,
  NewSessionRequest,
  NewSessionResponse,
  PromptRequest,
  PromptResponse,
  SessionUpdate,
  ContentBlock,
  StopReason,
} from "./types";
import { JsonRpcServer } from "./jsonrpc";

interface ActiveSession {
  id: string;
  cwd: string;
  mcpServers: any[];
  abortController: AbortController;
  currentIterator?: AsyncIterator<any>;
}

export class ACPBridge {
  private server: JsonRpcServer;
  private sessions = new Map<string, ActiveSession>();
  private protocolVersion = 1;
  private nextSessionId = 1;

  constructor() {
    this.server = new JsonRpcServer();
    this.registerHandlers();
  }

  private registerHandlers() {
    this.server.registerMethod("initialize", this.handleInitialize.bind(this));
    this.server.registerMethod("authenticate", this.handleAuthenticate.bind(this));
    this.server.registerMethod("session/new", this.handleSessionNew.bind(this));
    this.server.registerMethod("session/prompt", this.handleSessionPrompt.bind(this));
    this.server.registerMethod("session/cancel", this.handleSessionCancel.bind(this));
    
    this.server.registerMethod("session/request_permission", this.handleRequestPermission.bind(this));
  }

  private async handleInitialize(params: InitializeRequest): Promise<InitializeResponse> {
    return {
      protocolVersion: Math.min(params.protocolVersion, this.protocolVersion),
      agentCapabilities: {
        loadSession: false,
        promptCapabilities: {
          audio: false,
          embeddedContext: true,
          image: true,
        },
      },
      authMethods: [],
    };
  }

  private async handleAuthenticate(params: any): Promise<any> {
    return {};
  }

  private async handleSessionNew(params: NewSessionRequest): Promise<NewSessionResponse> {
    const sessionId = `session_${this.nextSessionId++}`;
    
    const session: ActiveSession = {
      id: sessionId,
      cwd: params.cwd,
      mcpServers: params.mcpServers,
      abortController: new AbortController(),
    };
    
    this.sessions.set(sessionId, session);
    
    return { sessionId };
  }

  private async handleSessionPrompt(params: PromptRequest): Promise<PromptResponse> {
    const session = this.sessions.get(params.sessionId);
    if (!session) {
      throw new Error(`Session not found: ${params.sessionId}`);
    }

    try {
      const prompt = this.convertContentBlocksToString(params.prompt);
      
      const mcpConfig = this.convertMcpServers(session.mcpServers);
      
      const iterator = query({
        prompt,
        options: {
          cwd: session.cwd,
          abortController: session.abortController,
          mcpServers: mcpConfig,
        },
      });
      
      session.currentIterator = iterator;
      
      let toolCallCounter = 0;
      const toolCallMap = new Map<string, string>();
      
      for await (const message of iterator) {
        if (session.abortController.signal.aborted) {
          return { stopReason: "cancelled" };
        }
        
        if (message.type === "assistant") {
          if (!message.message.content) continue;
          
          for (const content of message.message.content) {
            if (content.type === "text") {
              const update: SessionUpdate = {
                sessionUpdate: "agent_message_chunk",
                content: {
                  type: "text",
                  text: content.text,
                },
              };
              this.server.sendNotification("session/update", {
                sessionId: params.sessionId,
                update,
              });
            } else if (content.type === "tool_use") {
              const toolCallId = `call_${++toolCallCounter}`;
              toolCallMap.set(content.id, toolCallId);
              
              const toolUpdate: SessionUpdate = {
                sessionUpdate: "tool_call",
                toolCallId,
                title: content.name || "Tool execution",
                kind: this.mapToolKind(content.name),
                status: "pending",
                rawInput: content.input,
              };
              
              this.server.sendNotification("session/update", {
                sessionId: params.sessionId,
                update: toolUpdate,
              });
              
              const progressUpdate: SessionUpdate = {
                sessionUpdate: "tool_call_update",
                toolCallId,
                status: "in_progress",
              };
              
              this.server.sendNotification("session/update", {
                sessionId: params.sessionId,
                update: progressUpdate,
              });
            } else if (content.type === "tool_result") {
              const toolCallId = toolCallMap.get(content.tool_use_id || "") || `call_${toolCallCounter}`;
              
              const resultUpdate: SessionUpdate = {
                sessionUpdate: "tool_call_update",
                toolCallId,
                status: content.is_error ? "failed" : "completed",
                content: [
                  {
                    type: "content",
                    content: {
                      type: "text",
                      text: typeof content.content === "string" ? content.content : JSON.stringify(content.content),
                    },
                  },
                ],
              };
              
              this.server.sendNotification("session/update", {
                sessionId: params.sessionId,
                update: resultUpdate,
              });
            }
          }
        } else if (message.type === "result") {
          if (message.subtype === "success") {
            return { stopReason: "end_turn" };
          } else if (message.subtype === "error_max_turns") {
            return { stopReason: "max_turn_requests" };
          } else {
            return { stopReason: "end_turn" };  
          }
        }
      }
      
      return { stopReason: "end_turn" };
    } catch (error) {
      if (session.abortController.signal.aborted) {
        return { stopReason: "cancelled" };
      }
      throw error;
    }
  }

  private async handleSessionCancel(params: { sessionId: string }): Promise<void> {
    const session = this.sessions.get(params.sessionId);
    if (session) {
      session.abortController.abort();
    }
  }

  private async handleRequestPermission(params: any): Promise<any> {
    return {
      outcome: {
        outcome: "selected",
        optionId: params.options?.[0]?.optionId || "allow-once",
      },
    };
  }

  private convertContentBlocksToString(blocks: ContentBlock[]): string {
    return blocks
      .map((block) => {
        if (block.type === "text") {
          return block.text;
        } else if (block.type === "resource_link") {
          return `File: ${block.uri}\n${block.description || ""}`;
        } else if (block.type === "resource" && block.resource?.text) {
          return block.resource.text;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }

  private convertMcpServers(servers: any[]): Record<string, any> {
    const result: Record<string, any> = {};
    
    for (const server of servers) {
      result[server.name] = {
        command: server.command,
        args: server.args,
        env: server.env?.reduce((acc: Record<string, string>, e: any) => {
          acc[e.name] = e.value;
          return acc;
        }, {}),
      };
    }
    
    return result;
  }

  private mapToolKind(toolName?: string): "read" | "edit" | "execute" | "search" | "fetch" | "other" {
    if (!toolName) return "other";
    
    const lower = toolName.toLowerCase();
    if (lower.includes("read") || lower.includes("cat")) return "read";
    if (lower.includes("write") || lower.includes("edit")) return "edit";
    if (lower.includes("run") || lower.includes("exec")) return "execute";
    if (lower.includes("search") || lower.includes("find")) return "search";
    if (lower.includes("fetch") || lower.includes("get")) return "fetch";
    
    return "other";
  }

  private mapStopReason(claudeReason?: string): StopReason {
    switch (claudeReason) {
      case "end_turn":
        return "end_turn";
      case "max_tokens":
        return "max_tokens";
      case "stop_sequence":
        return "end_turn";
      default:
        return "end_turn";
    }
  }

  public start() {
    console.error("Claude ACP Bridge started");
  }
}