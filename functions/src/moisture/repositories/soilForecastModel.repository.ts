import type * as Ort from "onnxruntime-node";
import { assetPath, readJsonAsset } from "../../shared/assets";
import { loadOnnxRuntime, loadOnnxSession } from "../../shared/onnx";

const META = readJsonAsset("soil_forecast", "meta.json");
const MODEL_PATH = assetPath("soil_forecast", "soil_forecast.onnx");

export class SoilForecastModelRepository {
    readonly window: number = META.window ?? 6;

    createInput(features: number[]): Ort.Tensor {
        return new (loadOnnxRuntime().Tensor)("float32", Float32Array.from(features), [1, features.length]);
    }

    async predict(input: Ort.Tensor): Promise<number> {
        const session = await loadOnnxSession(MODEL_PATH, { executionProviders: ["cpu"] });
        const results = await session.run({ [session.inputNames[0]]: input });
        return Number(results[session.outputNames[0]].data[0]);
    }
}
