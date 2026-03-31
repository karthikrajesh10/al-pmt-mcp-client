# AL PMT MCP Client

A **pluggable, provider-agnostic MCP Client** that connects any LLM to the AL PMT Project Management Tool.

> Swap LLM providers by changing **one environment variable** — zero code changes required.

---

## Architecture

```
User → index.ts → agent/loop.ts → LLMProvider (interface)
                                        │
                    ┌───────────────────┼───────────────────┐
                  MockLLM          OllamaLLM          LangChain / Vercel AI
                                        │
                               mcp/connection.ts
                                        │
                              AL PMT MCP Server
                                        │
                            Django REST API (localhost:8000)
```

---

## Project Structure

```
al-pmt-mcp-client/
├── src/
│   ├── index.ts              ← Entry point (no LLM imports)
│   ├── llm/
│   │   ├── interface.ts      ← LLMProvider contract
│   │   ├── factory.ts        ← Reads LLM_PROVIDER env → returns provider
│   │   ├── mock.ts           ← Dev mode, no LLM needed
│   │   ├── ollama.ts         ← Direct Ollama API
│   │   ├── vercel.ts         ← Vercel AI SDK
│   │   └── langchain.ts      ← LangChain
│   ├── agent/
│   │   └── loop.ts           ← Provider-agnostic agent loop
│   └── mcp/
│       └── connection.ts     ← MCP Server connection
├── .env
├── package.json
└── tsconfig.json
```

---

## Prerequisites

- Node.js v18+
- AL PMT Django backend running (`python manage.py runserver`)
- AL PMT MCP Server built (`npm run build` in `al-pmt-mcp-server/`)
- Ollama (optional — only needed for `LLM_PROVIDER=ollama`)

---

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Create .env
cp .env.example .env
# Edit .env with your credentials

# 3. Build
npm run build

# 4. Run
npm start
```

---

## Configuration

```env
# AL PMT Backend
AL_PMT_URL=http://localhost:8000
AL_PMT_USERNAME=admin
AL_PMT_PASSWORD=your_password

# LLM Provider — options: mock | ollama | vercel | langchain
LLM_PROVIDER=mock

# Ollama (when LLM_PROVIDER=ollama)
OLLAMA_MODEL=qwen2.5
OLLAMA_HOST=http://localhost:11434

# Vercel AI (when LLM_PROVIDER=vercel)
VERCEL_AI_BACKEND=ollama        # ollama | openai
VERCEL_AI_MODEL=llama3.1

# LangChain (when LLM_PROVIDER=langchain)
LANGCHAIN_BACKEND=ollama        # ollama | openai
LANGCHAIN_MODEL=llama3.1

# OpenAI (when using openai backend)
# OPENAI_API_KEY=sk-your-key-here
```

---

## LLM Providers

| Provider | `LLM_PROVIDER=` | Needs Install | Best For |
|----------|----------------|---------------|----------|
| MockLLM | `mock` | Nothing | Dev/testing without LLM |
| OllamaLLM | `ollama` | `ollama serve` | Lightweight local LLM |
| Vercel AI SDK | `vercel` | `npm install ai @ai-sdk/ollama` | TypeScript-native, multi-backend |
| LangChain | `langchain` | `npm install langchain @langchain/ollama` | RAG, large BRDs, pipelines |

### Running each provider

```bash
# Mock (default)
npm start

# Ollama — pull a model first
ollama pull qwen2.5
LLM_PROVIDER=ollama npm start

# Vercel AI
npm install ai @ai-sdk/ollama @ai-sdk/openai
LLM_PROVIDER=vercel npm start

# LangChain
npm install langchain @langchain/ollama @langchain/openai @langchain/core
LLM_PROVIDER=langchain npm start
```

> **Best model for tool calling:** `qwen2.5` — handles structured multi-parameter calls better than llama3.1.

---

## Available MCP Tools

| Tool | Description |
|------|-------------|
| `whoami` | Check logged-in AL PMT user |
| `list_projects` | List all projects |
| `create_project` | Create a new project |
| `list_statuses` | Show status values (1=New … 4=Done) |
| `bulk_create_user_stories` | Parse BRD → create all backlog items |
| `create_tasks_for_story` | Add tasks with estimated hours to a story |
| `create_sprint` | Create a sprint with date range |
| `move_story_to_sprint` | Assign a story to a sprint |
| `create_issue` | Create Bug / Feature / Enhancement |
| `log_time` | Log worked hours to a task |
| `get_task_time_summary` | Hours per user for a task |

---

## Adding a New LLM Provider

Only **2 steps** — no changes to any existing file except `factory.ts`.

**Step 1 — Create `src/llm/myprovider.ts`:**

```typescript
import { LLMProvider, LLMMessage, LLMResponse, ToolDefinition } from "./interface.js";

export class MyProviderLLM implements LLMProvider {
  readonly providerName = "MyProvider";

  async chat(messages: LLMMessage[], tools?: ToolDefinition[]): Promise<LLMResponse> {
    // 1. Convert messages + tools to your provider's format
    // 2. Call your provider's API
    // 3. Return in this shape:
    return {
      message: {
        role: "assistant",
        content: "response text",
        tool_calls: [                        // omit if no tool call
          { function: { name: "tool_name", arguments: {} } }
        ],
      },
    };
  }
}
```

**Step 2 — Add one case in `src/llm/factory.ts`:**

```typescript
import { MyProviderLLM } from "./myprovider.js";

case "myprovider":
  return new MyProviderLLM();
```

Set `LLM_PROVIDER=myprovider` in `.env`, rebuild, and run. The agent loop never changes.

---

## Built-in Commands

| Command | Action |
|---------|--------|
| `help` | Show available tools and example prompts |
| `clear` | Clear conversation history |
| `exit` | Quit the client |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| MCP Server not connecting | Run `npm run build` in `al-pmt-mcp-server/` |
| Ollama connection refused | Run `ollama serve` in a separate terminal |
| LLM not calling tools | Switch to `qwen2.5` — better tool-calling support |
| Package not found | Install framework packages for your chosen provider |
| Django 401 error | Check `AL_PMT_USERNAME` and `AL_PMT_PASSWORD` in `.env` |
| TypeScript import error | Use `.js` extension on all imports (required by Node16 module) |

---

## Scripts

```bash
npm run build          # Compile TypeScript
npm start              # Run with provider from .env
npm run start:mock     # Force MockLLM
npm run start:ollama   # Force Ollama
npm run dev            # ts-node dev mode (no build needed)
```

---

*AL PMT MCP Client — v1.0 | March 2026*