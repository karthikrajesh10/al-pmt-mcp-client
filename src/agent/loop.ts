// ─────────────────────────────────────────────────────────────────────────────
// agent/loop.ts
// The core agent loop. 100% provider-agnostic — talks ONLY to LLMProvider.
// No mention of Ollama, OpenAI, or any specific LLM anywhere in this file.
// ─────────────────────────────────────────────────────────────────────────────

import { Client }         from "@modelcontextprotocol/sdk/client/index.js";
import { LLMProvider, LLMMessage, ToolDefinition } from "../llm/interface.js";

const SYSTEM_PROMPT = `You are an AI assistant for AL PMT, a project management tool.
You have access to tools that let you:
- Check who is logged in (whoami)
- List and create projects
- Create user stories and backlog items from BRD documents
- Create and manage sprints
- Create tasks under user stories with estimated hours
- Log time against tasks
- Create bug/feature issues

Always use the available tools to perform actions in AL PMT.
Be concise, confirm every action you take, and show the result clearly.`;

// ── Convert MCP tool list → LLMProvider ToolDefinition format ────────────────
function mcpToolsToToolDefinitions(mcpTools: any[]): ToolDefinition[] {
  return mcpTools.map((tool) => ({
    type: "function" as const,
    function: {
      name:        tool.name,
      description: tool.description ?? "",
      parameters:  tool.inputSchema ?? { type: "object", properties: {} },
    },
  }));
}

// ── Execute a single tool call via MCP client ─────────────────────────────────
async function executeTool(
  mcpClient: Client,
  toolName: string,
  toolArgs: Record<string, unknown>
): Promise<string> {
  console.log(`\n  🔧 Tool: ${toolName}`);
  console.log(`  📥 Args: ${JSON.stringify(toolArgs)}`);

  const result = await mcpClient.callTool({
    name:      toolName,
    arguments: toolArgs,
  });

  const output = (result.content as any[])
    .map((c) => (c.type === "text" ? c.text : JSON.stringify(c)))
    .join("\n");

  console.log(`  📤 Result: ${output}`);
  return output;
}

// ── Main agent loop ───────────────────────────────────────────────────────────
export async function runAgentLoop(
  userInput: string,
  conversationHistory: LLMMessage[],
  llmProvider: LLMProvider,
  mcpClient: Client,
  mcpTools: any[]
): Promise<string> {
  const toolDefinitions = mcpToolsToToolDefinitions(mcpTools);

  // Add system prompt on first message
  if (conversationHistory.length === 0) {
    conversationHistory.push({ role: "system", content: SYSTEM_PROMPT });
  }

  // Add user message
  conversationHistory.push({ role: "user", content: userInput });

  let finalResponse = "";
  const MAX_ITERATIONS = 10; // Safety limit to prevent infinite loops
  let iteration = 0;

  // ── Agentic loop: keep going until no more tool calls ────────────────────
  while (iteration < MAX_ITERATIONS) {
    iteration++;
    console.log(`\n  🤔 [${llmProvider.providerName}] Thinking... (step ${iteration})`);

    const llmResponse = await llmProvider.chat(
      conversationHistory,
      toolDefinitions
    );

    const assistantMessage = llmResponse.message;
    conversationHistory.push(assistantMessage);

    // ── No tool calls → LLM gave a final text answer ─────────────────────
    if (
      !assistantMessage.tool_calls ||
      assistantMessage.tool_calls.length === 0
    ) {
      finalResponse = assistantMessage.content;
      break;
    }

    // ── Process every tool call in this response ──────────────────────────
    for (const toolCall of assistantMessage.tool_calls) {
      const toolName = toolCall.function.name;
      const toolArgs = toolCall.function.arguments ?? {};

      let toolResult: string;
      try {
        toolResult = await executeTool(mcpClient, toolName, toolArgs);
      } catch (err: any) {
        toolResult = `❌ Tool error: ${err.message}`;
        console.error(`  ❌ Tool "${toolName}" failed: ${err.message}`);
      }

      // Feed tool result back into conversation
      conversationHistory.push({
        role:    "tool",
        content: toolResult,
      });
    }
    // Loop continues → LLM processes tool results and decides next action
  }

  if (iteration >= MAX_ITERATIONS) {
    finalResponse = "⚠️ Agent reached max iterations. Please try a simpler request.";
  }

  return finalResponse;
}