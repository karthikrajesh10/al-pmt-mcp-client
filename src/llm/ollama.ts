// ─────────────────────────────────────────────────────────────────────────────
// llm/ollama.ts
// OllamaLLM — wraps the Ollama API and conforms to LLMProvider.
// The agent loop never imports from 'ollama' directly — only this file does.
// ─────────────────────────────────────────────────────────────────────────────

import {
  LLMProvider,
  LLMMessage,
  LLMResponse,
  ToolDefinition,
} from "./interface.js";

// Dynamically imported so the agent doesn't crash if ollama isn't installed
let ollamaModule: any = null;

async function getOllama() {
  if (!ollamaModule) {
    try {
      ollamaModule = await import("ollama");
    } catch {
      throw new Error(
        "Ollama package is not installed. Run: npm install ollama\n" +
        "Also make sure Ollama is running: ollama serve"
      );
    }
  }
  return ollamaModule.default ?? ollamaModule;
}

export class OllamaLLM implements LLMProvider {
  readonly providerName: string;
  private model: string;
  private host: string;

  constructor(config?: { model?: string; host?: string }) {
    this.model = config?.model ?? process.env.OLLAMA_MODEL ?? "llama3.1";
    this.host  = config?.host  ?? process.env.OLLAMA_HOST  ?? "http://localhost:11434";
    this.providerName = `OllamaLLM(${this.model})`;
  }

  async chat(
    messages: LLMMessage[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {
    const ollama = await getOllama();

    // Map our internal message format → Ollama's format
    const ollamaMessages = messages.map((m) => ({
      role:       m.role,
      content:    m.content ?? "",
      tool_calls: m.tool_calls,
    }));

    const requestPayload: any = {
      model:    this.model,
      messages: ollamaMessages,
    };

    // Only pass tools if provided
    if (tools && tools.length > 0) {
      requestPayload.tools = tools;
    }

    let response: any;
    try {
      response = await ollama.chat(requestPayload);
    } catch (err: any) {
      if (err.code === "ECONNREFUSED") {
        throw new Error(
          `Cannot connect to Ollama at ${this.host}.\n` +
          "Make sure Ollama is running: ollama serve"
        );
      }
      throw err;
    }

    // Map Ollama response → our internal LLMResponse format
    const raw = response.message;

    return {
      message: {
        role:       raw.role as LLMMessage["role"],
        content:    raw.content ?? "",
        tool_calls: raw.tool_calls?.map((tc: any) => ({
          function: {
            name:      tc.function.name,
            arguments:
              typeof tc.function.arguments === "string"
                ? JSON.parse(tc.function.arguments)
                : tc.function.arguments ?? {},
          },
        })),
      },
    };
  }
}