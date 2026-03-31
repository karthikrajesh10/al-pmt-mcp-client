// ─────────────────────────────────────────────────────────────────────────────
// llm/mock.ts
// MockLLM — used for development and testing without any real LLM installed.
// Returns predictable, scripted responses based on keyword matching.
// ─────────────────────────────────────────────────────────────────────────────

import {
  LLMProvider,
  LLMMessage,
  LLMResponse,
  ToolDefinition,
  ToolCall,
} from "./interface.js";

export class MockLLM implements LLMProvider {
  readonly providerName = "MockLLM";

  async chat(
    messages: LLMMessage[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {
    const lastUserMessage = [...messages]
      .reverse()
      .find((m) => m.role === "user");

    const userText = lastUserMessage?.content?.toLowerCase() ?? "";
    const availableToolNames = tools?.map((t) => t.function.name) ?? [];

    console.log(
      `[MockLLM] Received message: "${lastUserMessage?.content ?? ""}"`
    );

    // ── Scripted tool call responses based on keywords ────────────────────
    const toolCall = this.resolveToolCall(userText, availableToolNames);

    if (toolCall) {
      console.log(`[MockLLM] Triggering tool call: ${toolCall.function.name}`);
      return {
        message: {
          role: "assistant",
          content: "",
          tool_calls: [toolCall],
        },
      };
    }

    // ── Fallback: plain text response ─────────────────────────────────────
    return {
      message: {
        role: "assistant",
        content: this.resolveTextResponse(userText),
      },
    };
  }

  // ── Keyword → Tool Call mapping ───────────────────────────────────────────
  private resolveToolCall(
    userText: string,
    availableTools: string[]
  ): ToolCall | null {
    const has = (tool: string) => availableTools.includes(tool);

    if (
      (userText.includes("who") && userText.includes("am")) ||
      userText.includes("whoami") ||
      userText.includes("logged in")
    ) {
      if (has("whoami")) {
        return { function: { name: "whoami", arguments: {} } };
      }
    }

    if (
      userText.includes("list project") ||
      userText.includes("show project") ||
      userText.includes("all project")
    ) {
      if (has("list_projects")) {
        return { function: { name: "list_projects", arguments: {} } };
      }
    }

    if (userText.includes("list status") || userText.includes("show status")) {
      if (has("list_statuses")) {
        return { function: { name: "list_statuses", arguments: {} } };
      }
    }

    if (userText.includes("create project")) {
      if (has("create_project")) {
        return {
          function: {
            name: "create_project",
            arguments: {
              name: "Mock Project",
              slug: "mock-project",
              description: "A project created by MockLLM",
              is_private: false,
            },
          },
        };
      }
    }

    if (userText.includes("create sprint")) {
      if (has("create_sprint")) {
        return {
          function: {
            name: "create_sprint",
            arguments: {
              project_slug: "mock-project",
              name: "Sprint 1",
              start_date: "2026-04-01",
              end_date: "2026-04-14",
            },
          },
        };
      }
    }

    if (
      userText.includes("create task") ||
      userText.includes("add task")
    ) {
      if (has("create_tasks_for_story")) {
        return {
          function: {
            name: "create_tasks_for_story",
            arguments: {
              user_story_id: 1,
              tasks: [
                {
                  title: "Mock Task 1",
                  description: "This is a mock task created by MockLLM",
                  estimated_hours: 2,
                },
              ],
            },
          },
        };
      }
    }

    return null;
  }

  // ── Plain text fallback responses ─────────────────────────────────────────
  private resolveTextResponse(userText: string): string {
    if (userText.includes("hello") || userText.includes("hi")) {
      return "Hello! I'm MockLLM, a development placeholder. I can simulate tool calls for AL PMT. Try asking me to 'list projects' or 'show who am I'.";
    }
    if (userText.includes("help")) {
      return (
        "I'm MockLLM running in development mode. I respond to:\n" +
        "• 'whoami' or 'who am I'\n" +
        "• 'list projects' or 'show projects'\n" +
        "• 'list statuses'\n" +
        "• 'create project'\n" +
        "• 'create sprint'\n" +
        "• 'create task' or 'add task'\n\n" +
        "Switch to LLM_PROVIDER=ollama for real language understanding."
      );
    }
    return (
      "[MockLLM] I don't have a scripted response for that. " +
      "In development mode, I only respond to known keywords. " +
      "Set LLM_PROVIDER=ollama to use a real LLM."
    );
  }
}