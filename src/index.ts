import "dotenv/config";
import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Request, Response } from "express";
import "dotenv/config";
import { startKernel, loadUtilityTools } from "./wolframKernel.js";
import { createServer } from "./wlMCP.js"

// Initialize API
const app = express();
app.use(express.json());
// Initialize kernel
startKernel();
// Load utilities for the session
loadUtilityTools();

// http protocol part
app.post("/mcp", async (req: Request, res: Response) => {
    try {
        // Stateless: brand new server + transport per request
        const server = createServer();
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined, // <-- disables session tracking
        });

        res.on("close", () => {
            transport.close();
            server.close();
        });

        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    } catch (err) {
        console.error("MCP POST error:", err);
        if (!res.headersSent) {
            res.status(500).json({
                jsonrpc: "2.0",
                error: { code: -32603, message: "Internal server error" },
                id: null,
            });
        }
    }
});

// Stateless mode: GET/DELETE aren't meaningful without sessions
app.get("/mcp", (_req: Request, res: Response) => {
    res.status(405).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Method Not Allowed (stateless server)" },
        id: null,
    });
});

app.delete("/mcp", (_req: Request, res: Response) => {
    res.status(405).json({
        jsonrpc: "2.0",
        error: { code: -32000, message: "Method Not Allowed (stateless server)" },
        id: null,
    });
});

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
app.listen(PORT, () => {
    console.log(`MCP server (stateless) listening on http://localhost:${PORT}/mcp`);
});