// ─────────────────────────────────────────────────────────────────────────────
// mcp/connection.ts
// Handles connecting to the AL PMT MCP Server via StdioClientTransport.
// Isolated here so the agent and main file stay clean.
// ─────────────────────────────────────────────────────────────────────────────

import { Client }               from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import path                     from "path";
import { fileURLToPath }        from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface McpConnection {
  client: Client;
  tools:  any[];
}

export async function connectToMcpServer(): Promise<McpConnection> {
  const serverPath =
    process.env.MCP_SERVER_PATH ??
    path.resolve(
      __dirname,
      "../../..",
      "al-pmt-mcp-server",
      "dist",
      "index.js"
    );

  console.log(`🔌 Connecting to MCP Server: ${serverPath}`);

  const transport = new StdioClientTransport({
    command: "node",
    args:    [serverPath],
    env: {
      ...process.env,
      AL_PMT_URL:      process.env.AL_PMT_URL!,
      AL_PMT_USERNAME: process.env.AL_PMT_USERNAME!,
      AL_PMT_PASSWORD: process.env.AL_PMT_PASSWORD!,
    },
  });

  const client = new Client(
    { name: "al-pmt-local-llm-client", version: "1.0.0" },
    { capabilities: {} }
  );

  await client.connect(transport);

  const { tools } = await client.listTools();

  console.log(`✅ MCP Server connected — ${tools.length} tools available:`);
  tools.forEach((t) => console.log(`   • ${t.name}`));

  return { client, tools };
}