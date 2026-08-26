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

    server.registerTool(
        "solveEquation",
        {
            description: "",
            inputSchema: {
                expression: z.string(),
                variable: z.string().regex(
                    /^[a-zA-Z][a-zA-Z0-9]*$/,
                    "Must be a single variable name (alphanumeric, starting with a letter)"
                )
            }
        },
        async ({ expression, variable }) => {
            const code = `Solve[${expression}, ${variable}]`;
            const stdout = await executeWolframCode(code);
            return { content: [{ type: "text", text: stdout.trim() }] };
        }
    )

    server.registerTool(
        "differentiate",
        {
            description: "",
            inputSchema: {
                expression: z.string(),
                variable: z.string().regex(
                    /^[a-zA-Z][a-zA-Z0-9]*$/,
                    "Must be a single variable name (alphanumeric, starting with a letter)",
                ),
                order: z.number()
            }
        },
        async ({ expression, variable, order }) => {
            const code = `D[${expression}, {${variable}, ${order}}]`;
            const stdout = await executeWolframCode(code);
            return { content: [{ type: "text", text: stdout.trim() }] };
        }
    )

    server.registerTool(
        "integrate",
        {
            description: "",
            inputSchema: {
                expression: z.string(),
                variable: z.string().regex(
                    /^[a-zA-Z][a-zA-Z0-9]*$/,
                    "Must be a single variable name (alphanumeric, starting with a letter)",
                ),
                min: z.number().optional(),
                max: z.number().optional()
            }
        },
        async ({ expression, variable, min, max }) => {
            const has_bounds = min !== undefined && max !== undefined;
            const code = has_bounds 
            ? `Integrate[${expression}, {${variable}, ${min}, ${max}}]`
            : `Integrate[${expression}, ${variable}]`
            const stdout = await executeWolframCode(code);
            return { content: [{ type: "text", text: stdout.trim() }] };
        }
    )

    return server;
}