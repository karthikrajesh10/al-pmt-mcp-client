// ─────────────────────────────────────────────────────────────────────────────
// llm/langchain.ts
// LangChain provider — wraps ChatOllama or ChatOpenAI behind LLMProvider
// ─────────────────────────────────────────────────────────────────────────────

import {
  LLMProvider,
  LLMMessage,
  LLMResponse,
  ToolDefinition,
} from "./interface.js";

export class LangChainProvider implements LLMProvider {
  readonly providerName: string;
  private backendType: "ollama" | "openai";
  private model: string;

  constructor(config?: { backend?: "ollama" | "openai"; model?: string }) {
    this.backendType  = config?.backend ?? "ollama";
    this.model        = config?.model   ?? process.env.LANGCHAIN_MODEL ?? "llama3.1";
    this.providerName = `LangChain(${this.backendType}/${this.model})`;
  }

  private async getLLM() {
    if (this.backendType === "ollama") {
      const { ChatOllama } = await import("@langchain/ollama");
      return new ChatOllama({
        model:   this.model,
        baseUrl: process.env.OLLAMA_HOST ?? "http://localhost:11434",
      });
    }

    if (this.backendType === "openai") {
      const { ChatOpenAI } = await import("@langchain/openai");
      return new ChatOpenAI({
        model:        this.model,
        openAIApiKey: process.env.OPENAI_API_KEY,
      });
    }

    throw new Error(`Unknown backend: ${this.backendType}`);
  }

  async chat(
    messages: LLMMessage[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {
    const llm = await this.getLLM();

    // Convert our messages → LangChain format
    const { HumanMessage, AIMessage, SystemMessage, ToolMessage } = 
      await import("@langchain/core/messages");

    const lcMessages = messages.map((m) => {
      if (m.role === "system")    return new SystemMessage(m.content);
      if (m.role === "user")      return new HumanMessage(m.content);
      if (m.role === "assistant") return new AIMessage(m.content);
      if (m.role === "tool")      return new ToolMessage({ content: m.content, tool_call_id: "tool" });
      return new HumanMessage(m.content);
    });

    // Bind tools if provided
    const llmWithTools = tools?.length
      ? (llm as any).bindTools(
          tools.map((t) => ({
            type:     "function",
            function: t.function,
          }))
        )
      : llm;

    const response = await llmWithTools.invoke(lcMessages);

    // Map LangChain response → our LLMResponse format
    const toolCalls = (response as any).tool_calls?.map((tc: any) => ({
      function: {
        name:      tc.name,
        arguments: tc.args ?? {},
      },
    }));

    return {
      message: {
        role:       "assistant",
        content:    typeof response.content === "string"
                      ? response.content
                      : JSON.stringify(response.content),
        tool_calls: toolCalls?.length ? toolCalls : undefined,
      },
    };
  }
}