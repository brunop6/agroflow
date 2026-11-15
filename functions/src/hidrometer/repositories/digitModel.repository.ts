import { assetPath, readJsonAsset } from "../../shared/assets";
import { loadOnnxRuntime, loadOnnxSession } from "../../shared/onnx";
import { DigitLayout } from "../models/hidrometer.models";

const MODEL_FILE = "digitnet_hidrometro.onnx";
const META = readJsonAsset("meta.json");
const LAYOUT: DigitLayout = readJsonAsset("regions.json");

export class DigitModelRepository {
    readonly modelFile = MODEL_FILE;
    readonly layout = LAYOUT;
    readonly inputSize: number = META.input_size ?? 32;
    readonly normMean: number = META.norm_mean ?? 0.45;
    readonly normStd: number = META.norm_std ?? 0.25;

    async infer(batch: Float32Array, n: number): Promise<Float32Array> {
        const session = await loadOnnxSession(assetPath(MODEL_FILE), {
            executionProviders: ["cpu"],
            graphOptimizationLevel: "all",
        });
        const size = this.inputSize;
        const input = new (loadOnnxRuntime().Tensor)("float32", batch, [n, 1, size, size]);
        const result = await session.run({ [session.inputNames[0]]: input });
        return result[session.outputNames[0]].data as Float32Array;
    }
}
