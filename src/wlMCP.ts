import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { executeWolframCode } from "./wolframKernel.js";
import { z } from "zod";

// Factory so each request gets its own server+tool registrations
export function createServer() {
    const server = new McpServer({
        name: "my-mcp-server",
        version: "1.0.0",
    });

    // Now register tools that use this kernel
    server.registerTool(
        "getUSAPopulation",
        {
            description: "Obtains the population of the USA",
            inputSchema: {},
        },
        async () => {
            const code = `Entity["Country", "USA"]["Population"]`;
            const stdout = await executeWolframCode(code);
            return { content: [{ type: "text", text: stdout.replace(/^>/gm, "").replace(/\s/g, "").trim() }] };
        }
    );

    server.registerTool(
        "quickStats",
        {
            description: "Compute basic summary statistics (mean, median, std dev, min, max) for a list of numbers.",
            inputSchema: {
                numbers: z.array(z.number()).min(1, "Provide at least one number")
            }
        },
        async ({ numbers }) => {
            const list = `{${numbers.join(",")}}`;
            const code = `quickStats[${list}]`;
            const stdout = await executeWolframCode(code);
            return { content: [{ type: "text", text: stdout.trim() }] };
        }
    );

    return server;
}