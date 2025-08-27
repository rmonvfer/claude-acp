# Claude ACP Bridge

A bridge between Claude Code SDK and the Agent Client Protocol (ACP), allowing Claude to work as an external agent in Zed and other ACP-compatible editors.

## Prerequisites

- Bun runtime installed
- Anthropic API key set as `ANTHROPIC_API_KEY` environment variable

## Installation

```bash
bun install
```

## Usage in Zed

Add this to your Zed settings:

```json
{
  "agent_servers": {
    "Claude": {
      "command": "bun",
      "args": ["/path/to/claude-acp/src/index.ts"],
      "env": {
        "ANTHROPIC_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

Then use the "New Claude thread" option in the agent panel.

## Development

```bash
# Run type checking
bun run typecheck

# Run in development mode with file watching
bun run dev

# Test basic JSON-RPC communication
./test-basic.sh
```

## Architecture

The bridge translates between:
- **ACP Protocol**: JSON-RPC over stdio for editor communication
- **Claude Code SDK**: TypeScript API for Claude interactions

Key components:
- `jsonrpc.ts` - JSON-RPC server implementation
- `bridge.ts` - Protocol translation and session management  
- `types.ts` - TypeScript type definitions for ACP

## Current Limitations

- No session persistence (doesn't support `session/load`)
- Basic permission handling (auto-accepts)
- No authentication methods required

## Testing

To test the bridge is working:

1. Check initialization:
```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":1}}' | bun run src/index.ts
```

2. For full testing with Zed, configure as shown above and start a new Claude thread.