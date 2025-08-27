export type ProtocolVersion = number;

export interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number;
  method: string;
  params?: any;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number;
  result?: any;
  error?: JsonRpcError;
}

export interface JsonRpcNotification {
  jsonrpc: "2.0";
  method: string;
  params?: any;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: any;
}

export interface ClientCapabilities {
  fs?: {
    readTextFile?: boolean;
    writeTextFile?: boolean;
  };
}

export interface AgentCapabilities {
  loadSession?: boolean;
  promptCapabilities?: {
    audio?: boolean;
    embeddedContext?: boolean;
    image?: boolean;
  };
}

export interface AuthMethod {
  id: string;
  name: string;
  description?: string;
}

export interface InitializeRequest {
  protocolVersion: ProtocolVersion;
  clientCapabilities?: ClientCapabilities;
}

export interface InitializeResponse {
  protocolVersion: ProtocolVersion;
  agentCapabilities?: AgentCapabilities;
  authMethods?: AuthMethod[];
}

export interface McpServer {
  name: string;
  command: string;
  args: string[];
  env: Array<{ name: string; value: string }>;
}

export interface NewSessionRequest {
  cwd: string;
  mcpServers: McpServer[];
}

export interface NewSessionResponse {
  sessionId: string;
}

export interface PromptRequest {
  sessionId: string;
  prompt: ContentBlock[];
}

export interface PromptResponse {
  stopReason: StopReason;
}

export type StopReason = "end_turn" | "max_tokens" | "max_turn_requests" | "refusal" | "cancelled";

export type ContentBlock = 
  | { type: "text"; text: string; annotations?: any }
  | { type: "image"; data: string; mimeType: string; uri?: string; annotations?: any }
  | { type: "audio"; data: string; mimeType: string; annotations?: any }
  | { type: "resource_link"; uri: string; name: string; description?: string; mimeType?: string; title?: string; size?: number; annotations?: any }
  | { type: "resource"; resource: any; annotations?: any };

export type SessionUpdate = 
  | { sessionUpdate: "user_message_chunk"; content: ContentBlock }
  | { sessionUpdate: "agent_message_chunk"; content: ContentBlock }
  | { sessionUpdate: "agent_thought_chunk"; content: ContentBlock }
  | { sessionUpdate: "tool_call"; toolCallId: string; title: string; kind?: ToolKind; status?: ToolCallStatus; content?: ToolCallContent[]; locations?: ToolCallLocation[]; rawInput?: any; rawOutput?: any }
  | { sessionUpdate: "tool_call_update"; toolCallId: string; title?: string; kind?: ToolKind; status?: ToolCallStatus; content?: ToolCallContent[]; locations?: ToolCallLocation[]; rawInput?: any; rawOutput?: any }
  | { sessionUpdate: "plan"; entries: PlanEntry[] };

export type ToolKind = "read" | "edit" | "delete" | "move" | "search" | "execute" | "think" | "fetch" | "other";
export type ToolCallStatus = "pending" | "in_progress" | "completed" | "failed";

export interface ToolCallContent {
  type: "content" | "diff";
  content?: ContentBlock;
  path?: string;
  oldText?: string | null;
  newText?: string;
}

export interface ToolCallLocation {
  path: string;
  line?: number;
}

export interface PlanEntry {
  content: string;
  priority: "high" | "medium" | "low";
  status: "pending" | "in_progress" | "completed";
}

export interface RequestPermissionRequest {
  sessionId: string;
  toolCall: any;
  options: Array<{
    optionId: string;
    name: string;
    kind: "allow_once" | "allow_always" | "reject_once" | "reject_always";
  }>;
}

export interface RequestPermissionResponse {
  outcome: 
    | { outcome: "cancelled" }
    | { outcome: "selected"; optionId: string };
}