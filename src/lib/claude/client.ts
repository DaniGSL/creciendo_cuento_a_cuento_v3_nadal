import Anthropic from "@anthropic-ai/sdk";

let client: Anthropic | null = null;

/** Devuelve el singleton del cliente Anthropic. Lanza error si falta la API key. */
export function getAnthropicClient(): Anthropic {
  if (!client) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error("ANTHROPIC_API_KEY is not set");
    }
    client = new Anthropic({ apiKey, maxRetries: 5 });
  }
  return client;
}

export const STORY_MODEL = "claude-sonnet-4-6";
// Margen amplio: un cuento de ~1.250 palabras en árabe, urdu o ruso puede
// pasar de 4.000 tokens y quedaría cortado.
export const STORY_MAX_TOKENS = 8000;
