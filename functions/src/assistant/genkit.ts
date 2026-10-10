/**
 * genkit.ts -- instância Genkit compartilhada pelo agente do AgroFlow.
 *
 * Usa o plugin @genkit-ai/google-genai (Gemini Developer API / Google AI
 * Studio) — não precisa de faturamento do Google Cloud, só de uma chave
 * gerada em https://aistudio.google.com/apikey.
 *
 * A chave é injetada via secret do Firebase Functions (GEMINI_API_KEY),
 * NUNCA fica hardcoded aqui nem em nenhum arquivo versionado. Configurar:
 *   firebase functions:secrets:set GEMINI_API_KEY
 */
import { genkit } from "genkit";
import { googleAI } from "@genkit-ai/google-genai";
import { defineSecret } from "firebase-functions/params";

export const GEMINI_API_KEY = defineSecret("GEMINI_API_KEY");

// "-latest" evita ter que atualizar o nome do modelo manualmente com o tempo.
export const ASSISTANT_MODEL = googleAI.model("gemini-flash-latest");

export const ai = genkit({
    plugins: [googleAI()],
    model: ASSISTANT_MODEL,
});
