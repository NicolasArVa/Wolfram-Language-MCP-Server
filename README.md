# wolframLanguageMCP

An [MCP](https://modelcontextprotocol.io/) server that wraps a persistent `wolframscript` kernel session and exposes it to MCP-compatible clients over HTTP.

The server keeps a single long-lived Wolfram kernel process alive, serializes incoming evaluation requests through an internal queue, and exposes the results as MCP tools via a stateless `POST /mcp` endpoint (using the SDK's `StreamableHTTPServerTransport`).

## How it works

- On startup, the server spawns `wolframscript` as a child process and talks to it over stdin/stdout.
- Each tool call is wrapped in a small Wolfram `Module[...]` that evaluates the requested code and writes the result to stdout, followed by a unique sentinel string (`__EVAL_DONE_<uuid>__`).
- The kernel manager watches stdout for that sentinel to know when an evaluation has finished and what output belongs to it. This lets many concurrent tool calls share one kernel process safely, since only one evaluation is ever in flight at a time — the rest wait in a queue.
- A per-call timeout guards against a stuck evaluation wedging the queue.
- On top of this, `wlMCP.ts` registers the actual MCP tools (thin wrappers that build a Wolfram Language expression string and call `executeWolframCode`).
- The MCP layer itself is HTTP, not stdio: `index.ts` spins up an Express app and creates a fresh `McpServer` + transport per request (stateless mode — no session tracking). Only `wolframscript` uses stdio; that's an internal implementation detail of the kernel manager, unrelated to how MCP clients talk to this server.

## Prerequisites

- Node.js 18+ (developed against the versions in `package.json`; adjust if you're pinned to an older Node/TS toolchain)
- `wolframscript` installed and available on `PATH`, with a valid Wolfram Engine/Mathematica license activated on the machine
- [pm2](https://pmpm2.keymetrics.io/) installed globally if you want to run it the way it's run in production: `npm install -g pm2`
- A Wolfram paclet (or equivalent resource) whose directory path you'll provide via environment variable

## Install

```bash
npm install
```

## Configure

Create a `.env` file in the project root:

```bash
# Port the HTTP server listens on (optional, defaults to 3000)
PORT=3000
```

## Build

```bash
npm run build
```

This runs `tsc` (compiling `src/` to `build/`) and marks `build/index.js` executable.

## Run

The project is run under pm2, configured via `ecosystem.config.cjs`, which defines two processes sharing the same build but different ports — a production instance and a test instance:

```bash
pm2 start ecosystem.config.cjs
```

This starts both apps at once:

| App name              | Port |
|------------------------|------|
| `wl-mcp-server`       | 3000 |
| `test-wl-mcp-server`  | 3001 |

To start just one of them:

```bash
pm2 start ecosystem.config.cjs --only wl-mcp-server
pm2 start ecosystem.config.cjs --only test-wl-mcp-server
```

Useful pm2 commands while developing/operating this:

```bash
pm2 logs wl-mcp-server         # tail stdout/stderr for one app
pm2 restart wl-mcp-server      # reload after a rebuild
pm2 stop wl-mcp-server
pm2 delete wl-mcp-server
```

To run it without pm2 (e.g. for local debugging):

```bash
npm run build
PORT=3000 node build/index.js
```

There is no separate `dev` script currently; iterate with `npm run build && node build/index.js`, or add a `dev` script (e.g. via `tsx watch src/index.ts`) if you want hot-reload.

## Using it from an MCP client

Once running, the server listens for MCP requests at:

```
POST http://localhost:3000/mcp
```

This is a stateless HTTP MCP server (`sessionIdGenerator: undefined`) — every request creates a fresh server + transport pair, and `GET`/`DELETE` on `/mcp` return `405` since there's no session to query or tear down. Point your MCP client at that URL rather than launching this project as a subprocess over stdio.

## Available tools

The server currently registers tools for querying and evaluating against the loaded Wolfram knowledge base, for example:

- `getUSAPopulation` — example tool showing a direct `Entity[...]` query
- a handful of tools for listing and inspecting concepts loaded from the paclet (states, events, actions, their rules, definitions, relations, frame elements, and lexical units)

Each tool builds a Wolfram Language expression string server-side and evaluates it via the shared kernel queue, then returns the trimmed stdout as text content.

## Project structure

```text
.
├── src/
│   ├── index.ts          # Express app, HTTP MCP transport, startup sequence
│   ├── wlMCP.ts         # MCP tool definitions (McpServer factory)
│   └── wolframKernel.ts  # Persistent wolframscript process, eval queue, sentinel parsing
├── build/                # Compiled output (tsc)
├── package.json
├── tsconfig.json
└── README.md
```

## Notes / known limitations

- Only one Wolfram evaluation runs at a time (by design — a single kernel session is shared across all requests). Under load, calls simply queue up rather than run in parallel.
- If the kernel process exits unexpectedly, any in-flight or queued evaluations are rejected; the process is not currently auto-restarted internally (pm2 will restart the whole Node process, but that means the kernel and paclet reload from scratch).
- The Wolfram authentication prompt (`Verification code:`) is handled by auto-sending Enter; this assumes the machine's license is already set up such that this is sufficient.

## License

Add a license file to define how this project may be used and distributed.