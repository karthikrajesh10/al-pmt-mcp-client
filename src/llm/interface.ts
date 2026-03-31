// ─────────────────────────────────────────────────────────────────────────────
// llm/interface.ts
// Defines the ONLY contract between the agent and any LLM provider.
// No agent code should ever import from ollama, openai, etc. directly.
// ─────────────────────────────────────────────────────────────────────────────

export interface ToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ToolCall {
  function: {
    name: string;
    arguments: Record<string, unknown>;
  };
}

export interface LLMMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  tool_calls?: ToolCall[];
}

export interface LLMResponse {
  message: LLMMessage;
}

// ── The only interface the agent loop ever talks to ───────────────────────────
export interface LLMProvider {
  /**
   * Send a conversation history (with optional tool definitions) to the LLM.
   * Returns the LLM's response — which may include tool_calls.
   */
  chat(messages: LLMMessage[], tools?: ToolDefinition[]): Promise<LLMResponse>;

  /** Human-readable name for logging */
  readonly providerName: string;
}