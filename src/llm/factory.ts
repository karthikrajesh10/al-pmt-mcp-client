import { LLMProvider }       from "./interface.js";
import { MockLLM }           from "./mock.js";
import { OllamaLLM }         from "./ollama.js";
import { VercelAIProvider }  from "./vercel.js";
import { LangChainProvider } from "./langchain.js";

export function createLLMProvider(): LLMProvider {
  const providerEnv = (process.env.LLM_PROVIDER ?? "mock").toLowerCase();

  switch (providerEnv) {
    case "mock":
      console.log("🧪 LLM Provider: MockLLM");
      return new MockLLM();

    case "ollama":
      console.log("🦙 LLM Provider: OllamaLLM");
      return new OllamaLLM();

    case "vercel":
      console.log("▲  LLM Provider: Vercel AI SDK");
      return new VercelAIProvider({
        backend: (process.env.VERCEL_AI_BACKEND ?? "ollama") as any,
        model:    process.env.VERCEL_AI_MODEL,
      });

    case "langchain":
      console.log("🦜 LLM Provider: LangChain");
      return new LangChainProvider({
        backend: (process.env.LANGCHAIN_BACKEND ?? "ollama") as any,
        model:    process.env.LANGCHAIN_MODEL,
      });

    default:
      console.warn(`⚠️  Unknown LLM_PROVIDER="${providerEnv}", falling back to MockLLM`);
      return new MockLLM();
  }
}