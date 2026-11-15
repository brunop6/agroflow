import { genkit } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";

// O plugin lê a chave da env GEMINI_API_KEY, injetada pelo secret declarado no index.ts.
export const ASSISTANT_MODEL = googleAI.model("gemini-flash-latest");

// Reservas, em ordem, para 503/429 do principal (gemini-2.5-flash foi descontinuado e devolve 404).
export const FALLBACK_MODELS = [
    googleAI.model("gemini-3.8-flash"),
    googleAI.model("gemini-flash-lite-latest"),
];

export const ai = genkit({
    plugins: [googleAI()],
    model: ASSISTANT_MODEL,
});

export type GenkitInstance = typeof ai;
