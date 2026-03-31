// ─────────────────────────────────────────────────────────────────────────────
// llm/vercel.ts
// Vercel AI SDK provider — supports Ollama, OpenAI, Anthropic via one SDK
// ─────────────────────────────────────────────────────────────────────────────

import { generateText, tool } from "ai";
import { createOllama }       from "@ai-sdk/ollama";
import { createOpenAI }       from "@ai-sdk/openai";
import {
  LLMProvider,
  LLMMessage,
  LLMResponse,
  ToolDefinition,
} from "./interface.js";

export class VercelAIProvider implements LLMProvider {
  readonly providerName: string;
  private backendType: "ollama" | "openai";
  private model: string;

  constructor(config?: { backend?: "ollama" | "openai"; model?: string }) {
    this.backendType  = config?.backend ?? "ollama";
    this.model        = config?.model   ?? process.env.VERCEL_AI_MODEL ?? "llama3.1";
    this.providerName = `VercelAI(${this.backendType}/${this.model})`;
  }

  private getModel() {
    if (this.backendType === "ollama") {
      const ollama = createOllama({
        baseURL: process.env.OLLAMA_HOST ?? "http://localhost:11434/api",
      });
      return ollama(this.model);
    }

    if (this.backendType === "openai") {
      const openai = createOpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      });
      return openai(this.model);
    }

    throw new Error(`Unknown backend: ${this.backendType}`);
  }

  async chat(
    messages: LLMMessage[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {

    // Convert our ToolDefinition → Vercel AI SDK tool format
    const vercelTools: Record<string, any> = {};
    if (tools) {
      for (const t of tools) {
        vercelTools[t.function.name] = tool({
          description: t.function.description,
          parameters:  t.function.parameters as any,
        });
      }
    }

    const result = await generateText({
      model:    this.getModel(),
      messages: messages.map((m) => ({
        role:    m.role as any,
        content: m.content,
      })),
      tools:       Object.keys(vercelTools).length > 0 ? vercelTools : undefined,
      maxSteps:    1, // Agent loop handles multi-step, not Vercel AI SDK
    });

    // Map tool calls from Vercel format → our LLMResponse format
    const toolCalls = result.toolCalls?.map((tc: any) => ({
      function: {
        name:      tc.toolName,
        arguments: tc.args ?? {},
      },
    }));

    return {
      message: {
        role:       "assistant",
        content:    result.text ?? "",
        tool_calls: toolCalls?.length ? toolCalls : undefined,
      },
    };
  }
}