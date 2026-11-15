import type * as Ort from "onnxruntime-node";

// Require sob demanda: carregar o onnxruntime na carga do módulo estoura o timeout do analisador do deploy.
let runtime: typeof Ort | null = null;
const sessions = new Map<string, Promise<Ort.InferenceSession>>();

export function loadOnnxRuntime(): typeof Ort {
    if (!runtime) runtime = require("onnxruntime-node");
    return runtime as typeof Ort;
}

export function loadOnnxSession(
    modelPath: string,
    options: Ort.InferenceSession.SessionOptions
): Promise<Ort.InferenceSession> {
    let session = sessions.get(modelPath);
    if (!session) {
        session = loadOnnxRuntime().InferenceSession.create(modelPath, options);
        sessions.set(modelPath, session);
    }
    return session;
}
