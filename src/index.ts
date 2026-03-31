// ─────────────────────────────────────────────────────────────────────────────
// index.ts — Main entry point
// Wires everything together: MCP connection + LLM provider + agent loop.
// No provider-specific logic here. No Ollama imports. Clean orchestration only.
// ─────────────────────────────────────────────────────────────────────────────

import "dotenv/config";
import * as readline from "readline";

import { connectToMcpServer }  from "./mcp/connection.js";
import { createLLMProvider }   from "./llm/factory.js";
import { runAgentLoop }        from "./agent/loop.js";
import { LLMMessage }          from "./llm/interface.js";

async function main() {
  console.log("\n╔══════════════════════════════════════════════╗");
  console.log("║         AL PMT MCP Client                    ║");
  console.log("║         Local LLM + MCP Integration          ║");
  console.log("╚══════════════════════════════════════════════╝\n");

  // ── 1. Connect to MCP Server ────────────────────────────────────────────
  const { client: mcpClient, tools: mcpTools } = await connectToMcpServer();

  // ── 2. Instantiate LLM Provider (from LLM_PROVIDER env var) ────────────
  const llmProvider = createLLMProvider();

  console.log(`\n✅ Ready — using ${llmProvider.providerName}`);
  console.log("─".repeat(50));
  console.log("💬 Chat with AL PMT (type 'help', 'clear', or 'exit')");
  console.log("─".repeat(50) + "\n");

  // ── 3. Maintain conversation history across turns ───────────────────────
  const conversationHistory: LLMMessage[] = [];

  // ── 4. Start the interactive chat loop ─────────────────────────────────
  const rl = readline.createInterface({
    input:  process.stdin,
    output: process.stdout,
  });

  const askQuestion = () => {
    rl.question("You: ", async (userInput) => {
      const trimmed = userInput.trim();

      // ── Built-in commands ─────────────────────────────────────────────
      if (!trimmed) {
        askQuestion();
        return;
      }

      if (trimmed.toLowerCase() === "exit") {
        console.log("\n👋 Goodbye!\n");
        rl.close();
        process.exit(0);
      }

      if (trimmed.toLowerCase() === "clear") {
        conversationHistory.length = 0;
        console.log("🧹 Conversation history cleared.\n");
        askQuestion();
        return;
      }

      if (trimmed.toLowerCase() === "help") {
        console.log(`
📖 Commands:
  exit   — quit the client
  clear  — clear conversation history

🛠  Current Config:
  LLM Provider : ${llmProvider.providerName}
  MCP Tools    : ${mcpTools.map((t) => t.name).join(", ")}

💡 Example prompts:
  "Who am I logged in as?"
  "List all my AL PMT projects"
  "Create a sprint called Sprint 1 for project ecommerce-apparel-website"
  "Create tasks for user story ID 14"
  "Log 3 hours for task ID 1 on today's date"\n`);
        askQuestion();
        return;
      }

      // ── Run the agent loop ────────────────────────────────────────────
      try {
        const response = await runAgentLoop(
          trimmed,
          conversationHistory,
          llmProvider,
          mcpClient,
          mcpTools
        );
        console.log(`\nAssistant: ${response}\n`);
      } catch (err: any) {
        console.error(`\n❌ Error: ${err.message}\n`);
      }

      askQuestion();
    });
  };

  askQuestion();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});