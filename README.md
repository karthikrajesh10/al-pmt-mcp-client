# AL PMT MCP Client

A **pluggable, provider-agnostic MCP Client** that connects any LLM (local or cloud) to the AL PMT Project Management Tool via the Model Context Protocol (MCP).

> **Key Design Principle:** The LLM is a replaceable component, not a dependency. Swap providers by changing a single environment variable — zero code changes required.

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Project Structure](#3-project-structure)
4. [Prerequisites](#4-prerequisites)
5. [Installation](#5-installation)
6. [Configuration](#6-configuration)
7. [Running the Client](#7-running-the-client)
8. [Available LLM Providers](#8-available-llm-providers)
   - [MockLLM](#81-mockllm-default)
   - [OllamaLLM](#82-ollamallm)
   - [Vercel AI SDK](#83-vercel-ai-sdk-recommended)
   - [LangChain](#84-langchain)
9. [Features](#9-features)
10. [Example Conversations](#10-example-conversations)
11. [Adding a New LLM Provider](#11-adding-a-new-llm-provider)
12. [How the Agent Loop Works](#12-how-the-agent-loop-works)
13. [Available MCP Tools](#13-available-mcp-tools)
14. [Troubleshooting](#14-troubleshooting)
15. [Comparison of Providers](#15-comparison-of-providers)

---

## 1. Overview

The AL PMT MCP Client is a **terminal-based AI chat interface** that:

- Connects to the **AL PMT MCP Server** (your Django backend wrapper)
- Routes all user messages through a **pluggable LLM provider**
- Executes **real AL PMT actions** (create projects, sprints, tasks, etc.) via MCP tools
- Supports **multiple LLM backends** without changing any core logic

### What You Can Do With It

```
You: List all my AL PMT projects
→ LLM decides to call list_projects tool
→ MCP Server calls Django API
→ Returns real data from your database

You: Read this BRD and create all user stories in project "ecommerce-apparel-website"
→ LLM reads the BRD text
→ Calls bulk_create_user_stories with extracted requirements
→ All stories appear in your AL PMT backlog instantly
```

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        User (Terminal)                          │
└──────────────────────────────┬──────────────────────────────────┘
                               │ types a message
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    AL PMT MCP Client                            │
│                                                                 │
│  ┌─────────────┐    ┌──────────────────────────────────────┐   │
│  │  index.ts   │───▶│         agent/loop.ts                │   │
│  │ (entry pt)  │    │   Provider-agnostic agent loop       │   │
│  └─────────────┘    │   No LLM-specific code here          │   │
│                     └──────────────┬─────────────────┬─────┘   │
│                                    │                 │         │
│                    ┌───────────────▼──┐   ┌──────────▼──────┐  │
│                    │  LLMProvider     │   │  MCP Client     │  │
│                    │  (interface.ts)  │   │  (connection.ts)│  │
│                    └───────┬──────────┘   └──────────┬──────┘  │
│                            │                         │         │
│              ┌─────────────▼──────────────┐          │         │
│              │       factory.ts           │          │         │
│              │  Reads LLM_PROVIDER env    │          │         │
│              └──┬──────┬──────┬──────┬───┘          │         │
│                 │      │      │      │               │         │
│            ┌───▼─┐ ┌───▼─┐ ┌─▼────┐ ┌▼───────┐     │         │
│            │Mock │ │Olla-│ │Verc- │ │Lang-   │     │         │
│            │ LLM │ │ ma  │ │el AI │ │Chain   │     │         │
│            └─────┘ └─────┘ └──────┘ └────────┘     │         │
└─────────────────────────────────────────────────────┼─────────┘
                                                      │
                               ┌──────────────────────▼──────────┐
                               │      AL PMT MCP Server           │
                               │   (al-pmt-mcp-server/dist/)      │
                               └──────────────────────┬───────────┘
                                                      │ HTTP REST
                               ┌──────────────────────▼───────────┐
                               │    AL PMT Django Backend          │
                               │    http://localhost:8000          │
                               └──────────────────────────────────┘
```

### Key Design Decisions

| Decision | Reason |
|----------|--------|
| `LLMProvider` interface as the ONLY contract | Agent loop never imports from ollama/langchain directly |
| `factory.ts` handles provider selection | Adding a provider = 1 new file + 1 new switch case |
| `ollama` in `optionalDependencies` | Client doesn't crash if Ollama isn't installed |
| Dynamic imports in provider files | Packages load only when their provider is selected |
| `MAX_ITERATIONS` in agent loop | Prevents runaway tool-call loops |

---

## 3. Project Structure

```
al-pmt-mcp-client/
├── src/
│   ├── index.ts                  ← Entry point — wires everything together
│   │                               No LLM imports here
│   │
│   ├── llm/                      ← LLM abstraction layer
│   │   ├── interface.ts          ← LLMProvider contract (the ONLY API)
│   │   ├── factory.ts            ← Reads LLM_PROVIDER env → returns provider
│   │   ├── mock.ts               ← MockLLM (dev, no LLM needed)
│   │   ├── ollama.ts             ← OllamaLLM (direct Ollama API)
│   │   ├── vercel.ts             ← Vercel AI SDK (Ollama / OpenAI)
│   │   └── langchain.ts          ← LangChain (Ollama / OpenAI)
│   │
│   ├── agent/
│   │   └── loop.ts               ← Core agent loop (zero LLM-specific code)
│   │                               Handles: send → tool calls → feed back → repeat
│   │
│   └── mcp/
│       └── connection.ts         ← MCP Server connection management
│
├── dist/                         ← Compiled JS output (auto-generated)
├── .env                          ← Your credentials and provider choice
├── .env.example                  ← Template — copy this to .env
├── package.json
└── tsconfig.json
```

---

## 4. Prerequisites

| Tool | Version | Purpose | Check |
|------|---------|---------|-------|
| Node.js | v18+ | Runtime | `node --version` |
| npm | v8+ | Package manager | `npm --version` |
| AL PMT Backend | Running | Django REST API | `python manage.py runserver` |
| AL PMT MCP Server | Built | MCP tool server | `npm run build` in mcp-server folder |
| Ollama | Latest (optional) | Local LLM runtime | `ollama --version` |
| Claude Desktop | Latest (optional) | Alternative MCP client | claude.ai/download |

> The client works **without Ollama** using `LLM_PROVIDER=mock`. Install Ollama only when you're ready to use a real local LLM.

---

## 5. Installation

### Step 1 — Create the folder and copy files

```bash
mkdir D:\Taiga_Customized\al-pmt-mcp-client
cd D:\Taiga_Customized\al-pmt-mcp-client
```

Copy all source files into this folder maintaining the structure shown in [Section 3](#3-project-structure).

### Step 2 — Install dependencies

```bash
npm install
```

This installs everything defined in `package.json`:
- `@modelcontextprotocol/sdk` — MCP client SDK
- `dotenv` — loads `.env` file
- `ollama` — optional, only used when `LLM_PROVIDER=ollama`

### Step 3 — Create your `.env` file

```bash
# Windows
copy .env.example .env

# Mac/Linux
cp .env.example .env
```

Then edit `.env` with your real values (see [Section 6](#6-configuration)).

### Step 4 — Build TypeScript

```bash
npm run build
```

Expected output: no errors, `dist/` folder created.

### Step 5 — Make sure the MCP Server is built

```bash
cd D:\Taiga_Customized\al-pmt-mcp-server
npm run build
cd D:\Taiga_Customized\al-pmt-mcp-client
```

### Step 6 — Make sure Django is running

```bash
# In your backend folder (separate terminal)
cd D:\Taiga_Customized\backend
python manage.py runserver
```

---

## 6. Configuration

All configuration is done via the `.env` file. Here is the full reference:

```env
# ─────────────────────────────────────────────────────────────────
# AL PMT Backend Credentials
# ─────────────────────────────────────────────────────────────────
AL_PMT_URL=http://localhost:8000
AL_PMT_USERNAME=admin
AL_PMT_PASSWORD=your_password_here

# ─────────────────────────────────────────────────────────────────
# MCP Server Path
# Default: auto-detected as ../al-pmt-mcp-server/dist/index.js
# Override if your folder structure is different
# ─────────────────────────────────────────────────────────────────
# MCP_SERVER_PATH=D:\Taiga_Customized\al-pmt-mcp-server\dist\index.js

# ─────────────────────────────────────────────────────────────────
# LLM Provider Selection
# Options: mock | ollama | vercel | langchain
# ─────────────────────────────────────────────────────────────────
LLM_PROVIDER=mock

# ─────────────────────────────────────────────────────────────────
# Ollama Configuration (LLM_PROVIDER=ollama)
# Best models for tool calling: llama3.1, qwen2.5, mistral
# ─────────────────────────────────────────────────────────────────
OLLAMA_MODEL=llama3.1
OLLAMA_HOST=http://localhost:11434

# ─────────────────────────────────────────────────────────────────
# Vercel AI SDK Configuration (LLM_PROVIDER=vercel)
# VERCEL_AI_BACKEND options: ollama | openai
# ─────────────────────────────────────────────────────────────────
VERCEL_AI_BACKEND=ollama
VERCEL_AI_MODEL=llama3.1

# ─────────────────────────────────────────────────────────────────
# LangChain Configuration (LLM_PROVIDER=langchain)
# LANGCHAIN_BACKEND options: ollama | openai
# ─────────────────────────────────────────────────────────────────
LANGCHAIN_BACKEND=ollama
LANGCHAIN_MODEL=llama3.1

# ─────────────────────────────────────────────────────────────────
# OpenAI API Key (needed when using openai backend in vercel/langchain)
# ─────────────────────────────────────────────────────────────────
# OPENAI_API_KEY=sk-your-key-here
```

---

## 7. Running the Client

### Start with MockLLM (recommended first run)

```bash
npm start
# or explicitly:
LLM_PROVIDER=mock npm start
```

### Start with Ollama

```bash
# First make sure Ollama is running
ollama serve

# Pull a model that supports tool calling
ollama pull llama3.1   # recommended
ollama pull qwen2.5    # best tool-calling accuracy
ollama pull mistral    # lightweight alternative

# Then start
LLM_PROVIDER=ollama npm start
```

### Start with Vercel AI SDK

```bash
# Install Vercel AI packages first
npm install ai @ai-sdk/ollama @ai-sdk/openai

LLM_PROVIDER=vercel npm start
```

### Start with LangChain

```bash
# Install LangChain packages first
npm install langchain @langchain/ollama @langchain/openai @langchain/core

LLM_PROVIDER=langchain npm start
```

### NPM Script Shortcuts

```bash
npm run start:mock      # always uses MockLLM
npm run start:ollama    # always uses OllamaLLM
npm run dev             # ts-node dev mode (no build needed)
```

### Expected Startup Output

```
╔══════════════════════════════════════════════╗
║         AL PMT MCP Client                    ║
║         Local LLM + MCP Integration          ║
╚══════════════════════════════════════════════╝

🔌 Connecting to MCP Server: D:\...\al-pmt-mcp-server\dist\index.js
✅ MCP Server connected — 10 tools available:
   • whoami
   • list_projects
   • create_project
   • list_statuses
   • bulk_create_user_stories
   • create_tasks_for_story
   • create_sprint
   • move_story_to_sprint
   • create_issue
   • log_time
   • get_task_time_summary

🧪 LLM Provider: MockLLM (development mode)

✅ Ready — using MockLLM
──────────────────────────────────────────────────
💬 Chat with AL PMT (type 'help', 'clear', or 'exit')
──────────────────────────────────────────────────

You:
```

### Built-in Commands

| Command | Action |
|---------|--------|
| `help` | Show available commands and example prompts |
| `clear` | Clear conversation history and start fresh |
| `exit` | Quit the client |

---

## 8. Available LLM Providers

### 8.1 MockLLM (Default)

**Use when:** You want to test the MCP connection without any LLM installed.

**How it works:** Keyword matching on your input — returns scripted tool calls.

**Supported keywords:**

| You say... | Tool called |
|------------|-------------|
| "whoami" / "who am I" / "logged in" | `whoami` |
| "list projects" / "show projects" | `list_projects` |
| "list statuses" | `list_statuses` |
| "create project" | `create_project` |
| "create sprint" | `create_sprint` |
| "create task" / "add task" | `create_tasks_for_story` |

**Setup:** No setup needed — works out of the box.

```env
LLM_PROVIDER=mock
```

---

### 8.2 OllamaLLM

**Use when:** You want a direct, lightweight connection to a locally running Ollama model.

**How it works:** Calls Ollama's REST API directly with no extra framework overhead.

**Setup:**

```bash
# 1. Download and install Ollama from https://ollama.com
# 2. Pull a model
ollama pull llama3.1    # general purpose, good tool calling
ollama pull qwen2.5     # best tool-calling accuracy for local models
ollama pull mistral     # lighter and faster

# 3. Start Ollama (runs in background)
ollama serve
```

```env
LLM_PROVIDER=ollama
OLLAMA_MODEL=qwen2.5
OLLAMA_HOST=http://localhost:11434
```

**Best model for AL PMT:** `qwen2.5` — handles structured tool calls with multiple parameters better than llama3.1.

---

### 8.3 Vercel AI SDK (Recommended)

<!-- **Use when:** You want the cleanest TypeScript-native experience with support for multiple backends (Ollama and OpenAI) through one unified SDK.

**Why Vercel AI SDK:**
- Built specifically for TypeScript
- Unified API for Ollama, OpenAI, Anthropic, and more
- Clean tool-calling interface
- Actively maintained with frequent updates -->

**Setup:**

```bash
npm install ai @ai-sdk/ollama @ai-sdk/openai
```

**With Ollama backend:**
```env
LLM_PROVIDER=vercel
VERCEL_AI_BACKEND=ollama
VERCEL_AI_MODEL=llama3.1
OLLAMA_HOST=http://localhost:11434
```

**With OpenAI backend:**
```env
LLM_PROVIDER=vercel
VERCEL_AI_BACKEND=openai
VERCEL_AI_MODEL=gpt-4o
OPENAI_API_KEY=sk-your-key-here
```

---

### 8.4 LangChain

<!-- **Use when:** You need advanced features like document chains, RAG pipelines for BRD processing, memory, or complex multi-step agent workflows.

**Why LangChain:**
- Largest ecosystem of integrations
- Built-in document loaders (PDF, DOCX, etc.)
- Retrieval-Augmented Generation (RAG) for large BRDs
- Agent frameworks and memory management -->

**Setup:**

```bash
npm install langchain @langchain/ollama @langchain/openai @langchain/core
```

**With Ollama backend:**
```env
LLM_PROVIDER=langchain
LANGCHAIN_BACKEND=ollama
LANGCHAIN_MODEL=llama3.1
```

**With OpenAI backend:**
```env
LLM_PROVIDER=langchain
LANGCHAIN_BACKEND=openai
LANGCHAIN_MODEL=gpt-4o
OPENAI_API_KEY=sk-your-key-here
```

---

## 9. Features

### ✅ Pluggable LLM Architecture
Swap any LLM provider by changing one line in `.env`. No code changes ever needed in the agent, MCP integration, or entry point.

### ✅ Provider-Agnostic Agent Loop
The agent loop in `agent/loop.ts` only ever talks to the `LLMProvider` interface. It has no knowledge of Ollama, LangChain, Vercel AI, or any specific LLM.

### ✅ Agentic Tool Calling
The agent loop supports **multi-step tool calls** — if the LLM decides it needs to call multiple tools in sequence (e.g., create project → create stories → create sprint), it will keep looping until the task is fully complete.

```
User: Create a project called "Blog Platform" and add 3 user stories
  Step 1 → LLM calls create_project
  Step 2 → LLM calls bulk_create_user_stories with 3 stories
  Step 3 → LLM gives final summary to user
```

### ✅ Automatic Token Refresh
The MCP Server handles Django JWT token refresh automatically. If the access token expires mid-conversation, it silently refreshes without interrupting the user.

### ✅ Conversation History
Full conversation history is maintained across turns within a session. The LLM remembers what was discussed earlier in the same session.

### ✅ Safety Limit
The agent loop has a `MAX_ITERATIONS = 10` guard to prevent infinite tool-call loops.

### ✅ Zero Crash on Missing Packages
Provider packages (Ollama, LangChain, Vercel AI) are loaded dynamically at runtime. If a package isn't installed, the client gives a clear error message instead of crashing.

### ✅ Development Mode
`MockLLM` lets you test the full MCP → Django pipeline without any real LLM, perfect for CI/CD or development environments without GPU access.

---

## 10. Example Conversations

### Test authentication
```
You: who am I logged in as?
🔧 Tool: whoami
Assistant: You are logged in as admin (admin@gmail.com). You have superuser access.
```

### List projects
```
You: show me all my AL PMT projects
🔧 Tool: list_projects
Assistant: You have 2 projects:
  • [ID:1] Backend System (slug: backend-system)
  • [ID:7] Ecommerce Apparel Website (slug: ecommerce-apparel-website)
```

### Create a project
```
You: create a new public project called "Blog Platform" with slug "blog-platform"
🔧 Tool: create_project
Assistant: ✅ Project "Blog Platform" created successfully! (ID: 8, Slug: blog-platform)
```

### BRD to backlog
```
You: Here is our BRD: [paste BRD text]
     Extract all features as user stories and create them in project "blog-platform"

🔧 Tool: bulk_create_user_stories
   Args: { project_slug: "blog-platform", stories: [...12 stories...] }
Assistant: ✅ Created 12 user stories in "blog-platform":
  [ID:41] User Authentication
  [ID:42] Blog Post Creation
  ... and 10 more
```

### Create a sprint
```
You: create Sprint 1 for blog-platform starting April 1st to April 14th 2026
🔧 Tool: create_sprint
Assistant: ✅ Sprint 1 created (ID: 8) for blog-platform [2026-04-01 → 2026-04-14]
```

### Create tasks
```
You: add tasks to user story 41 (User Authentication):
     1. Design login UI (2hrs)
     2. Implement JWT endpoint (3hrs)
     3. Write unit tests (2hrs)

🔧 Tool: create_tasks_for_story
Assistant: ✅ Created 3 tasks under story #41:
  [ID:25] Design login UI (2hrs)
  [ID:26] Implement JWT endpoint (3hrs)
  [ID:27] Write unit tests (2hrs)
```

### Log time
```
You: log 3 hours for task 25, project 8, sprint 8 on 2026-04-01 
     comment: "Completed login UI design"

🔧 Tool: log_time
Assistant: ✅ Logged 3hrs on 2026-04-01: "Completed login UI design"
```

---

## 11. Adding a New LLM Provider

This is the key extensibility feature. Adding a new provider requires **exactly 2 changes** and **zero modifications** to any existing file except `factory.ts`.

### Step 1 — Create the provider file

Create `src/llm/yourprovider.ts`:

```typescript
// src/llm/yourprovider.ts
import {
  LLMProvider,
  LLMMessage,
  LLMResponse,
  ToolDefinition,
} from "./interface.js";

export class YourProviderLLM implements LLMProvider {
  // Required: human-readable name for logging
  readonly providerName = "YourProvider";

  async chat(
    messages: LLMMessage[],
    tools?: ToolDefinition[]
  ): Promise<LLMResponse> {
    // 1. Convert messages to your provider's format
    // 2. Convert tools to your provider's format
    // 3. Call your provider's API
    // 4. Map response back to LLMResponse format
    // 5. Return { message: { role, content, tool_calls? } }

    return {
      message: {
        role: "assistant",
        content: "Response from YourProvider",
        tool_calls: [], // populate if LLM wants to call tools
      },
    };
  }
}
```

### Step 2 — Register in factory.ts

Add ONE case to the switch statement in `src/llm/factory.ts`:

```typescript
import { YourProviderLLM } from "./yourprovider.js"; // add this import

// add this case inside the switch:
case "yourprovider":
  console.log("🔌 LLM Provider: YourProvider");
  return new YourProviderLLM();
```

### Step 3 — Set in .env and run

```env
LLM_PROVIDER=yourprovider
```

```bash
npm run build
npm start
```

### That's it — checklist

- [x] Created one new file `src/llm/yourprovider.ts`
- [x] Added one import and one case in `factory.ts`
- [x] Zero changes to `interface.ts`
- [x] Zero changes to `mock.ts`, `ollama.ts`, `vercel.ts`, `langchain.ts`
- [x] Zero changes to `agent/loop.ts`
- [x] Zero changes to `mcp/connection.ts`
- [x] Zero changes to `index.ts`

### LLMResponse format reference

Your provider must always return this shape:

```typescript
// When LLM wants to call a tool:
{
  message: {
    role: "assistant",
    content: "",                    // usually empty when tool_calls present
    tool_calls: [
      {
        function: {
          name: "list_projects",    // must match an MCP tool name exactly
          arguments: {}             // tool parameters as key-value object
        }
      }
    ]
  }
}

// When LLM gives a final text answer:
{
  message: {
    role: "assistant",
    content: "Here are your projects...",
    tool_calls: undefined           // or empty array
  }
}
```

---

## 12. How the Agent Loop Works

The agent loop in `src/agent/loop.ts` is the core of the system. Here is exactly what happens on every user message:

```
User sends message
       │
       ▼
Add to conversation history
       │
       ▼
┌──────────────────────────────────────┐
│         AGENTIC LOOP                 │
│                                      │
│  1. Call llmProvider.chat()          │
│     (with full history + tools)      │
│            │                         │
│            ▼                         │
│  2. LLM returns response             │
│            │                         │
│     ┌──────┴────────┐                │
│     │               │                │
│  tool_calls?     no tool_calls       │
│     │               │                │
│     ▼               ▼                │
│  Execute each    Return final        │
│  MCP tool        response to user   │
│     │                                │
│     ▼                                │
│  Add tool result                     │
│  to history                          │
│     │                                │
│     └──── loop again ────────────────┘
│
└──────────────────────────────────────┘
       │
       ▼
Print final response to user
```

### Key properties of the loop

- **Provider-agnostic:** Only calls `llmProvider.chat()` — never touches Ollama, LangChain, etc.
- **Multi-step:** Loops until the LLM stops returning tool calls
- **Safe:** `MAX_ITERATIONS = 10` prevents infinite loops
- **Stateful:** Full conversation history passed on every iteration
- **Error-tolerant:** Tool errors are caught, formatted, and fed back to the LLM

---

## 13. Available MCP Tools

These are all the tools your LLM can call. They map directly to your Django REST API via the MCP Server.

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `whoami` | Check logged-in user | — |
| `list_projects` | List all projects | — |
| `list_statuses` | List task statuses | — |
| `create_project` | Create a new project | `name`, `slug`, `description`, `is_private` |
| `bulk_create_user_stories` | Create stories from BRD | `project_slug`, `stories[]` |
| `create_tasks_for_story` | Add tasks to a story | `user_story_id`, `tasks[]` with `estimated_hours` |
| `create_sprint` | Create a sprint | `project_slug`, `name`, `start_date`, `end_date` |
| `move_story_to_sprint` | Assign story to sprint | `story_id`, `sprint_id` |
| `create_issue` | Create bug/feature | `task_id`, `type`, `title`, `description` |
| `log_time` | Log worked hours | `task_id`, `date`, `worked_hours`, `comment` |
| `get_task_time_summary` | Hours per user for task | `task_id` |

All tasks are created with `status: 1` (New) automatically.

---

## 14. Troubleshooting

### MCP Server connection failed

```
Error: Cannot connect to MCP Server
```

**Fix:**
```bash
# Ensure the MCP server is built
cd D:\Taiga_Customized\al-pmt-mcp-server
npm run build

# Verify the dist/index.js file exists
ls dist/index.js
```

### Ollama connection refused

```
Error: Cannot connect to Ollama at http://localhost:11434
```

**Fix:**
```bash
ollama serve   # start Ollama in a separate terminal
ollama list    # verify models are downloaded
```

### Model doesn't support tool calling

**Symptom:** LLM responds in plain text instead of calling tools.

**Fix:** Switch to a model with better tool-calling support:
```bash
ollama pull qwen2.5    # best for tool calling
ollama pull llama3.1   # good alternative
```

Update `.env`:
```env
OLLAMA_MODEL=qwen2.5
```

### Package not found (LangChain or Vercel AI)

```
Error: Cannot find package '@langchain/ollama'
```

**Fix:** Install the framework packages for your chosen provider:
```bash
# For LangChain
npm install langchain @langchain/ollama @langchain/openai @langchain/core

# For Vercel AI SDK
npm install ai @ai-sdk/ollama @ai-sdk/openai
```

### Django 401 Unauthorized

```
AL PMT API [401]
```

**Fix:** Check credentials in `.env`:
```env
AL_PMT_USERNAME=your_correct_username
AL_PMT_PASSWORD=your_correct_password
```

### Build errors — Cannot find 'process'

```
error TS2591: Cannot find name 'process'
```

**Fix:** Add `"types": ["node"]` to `tsconfig.json` compilerOptions.

### TypeScript import errors

```
Error: Cannot find module './alPmtClient'
```

**Fix:** All imports must use `.js` extension (required by `"module": "Node16"`):
```typescript
// ✅ Correct
import { AlPmtClient } from "./alPmtClient.js";

// ❌ Wrong
import { AlPmtClient } from "./alPmtClient";
```

---

## 15. Comparison of Providers

| Feature | MockLLM | OllamaLLM | Vercel AI SDK | LangChain |
|---------|---------|-----------|---------------|-----------|
| Setup difficulty | None | Easy | Easy | Moderate |
| Needs Ollama | No | Yes | Optional | Optional |
| Needs internet | No | No | Optional | Optional |
| Tool calling | Scripted | Real | Real | Real |
| BRD understanding | No | Yes | Yes | Yes |
| TypeScript support | Native | Native | Native | Good |
| RAG / doc pipelines | No | No | No | Yes |
| Model support | — | Ollama only | Ollama + OpenAI+ | Ollama + OpenAI+ |
| Best for | Dev/testing | Direct local | Production local | Advanced pipelines |
| Install size | 0 MB | ~5 MB | ~8 MB | ~50 MB |

### Decision Guide

```
Just testing the MCP connection?           → MockLLM
Want simplest local LLM setup?             → OllamaLLM
Want best TypeScript + multi-backend?      → Vercel AI SDK  ✅ Recommended
Need RAG for very large BRD documents?     → LangChain
Want cloud LLM (OpenAI/Anthropic)?         → Vercel AI SDK or LangChain
```

---

## Scripts Reference

| Command | Description |
|---------|-------------|
| `npm install` | Install all dependencies |
| `npm run build` | Compile TypeScript → `dist/` |
| `npm start` | Run with provider from `.env` |
| `npm run start:mock` | Force MockLLM provider |
| `npm run start:ollama` | Force Ollama provider |
| `npm run dev` | Run with ts-node (no build step) |

---

## Related Repositories

| Repo | Purpose |
|------|---------|
| `al-pmt-mcp-server` | MCP Server — exposes Django APIs as tools |
| `backend` | Django REST API |
| `taiga-ui` | React Frontend |

---

*AL PMT MCP Client — Built By Karthik R S*
*Version 1.0 | March 2026*