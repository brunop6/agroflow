/**
 * trainedForecast.ts -- Fase 2 (modelo treinado) da previsão de curto prazo
 * de umidade do solo. Ver agroflow_AIUmidade/src/train.py pelo treino e
 * agroflow_AIUmidade/DATASETS.md pela origem/licença do dataset usado.
 *
 * Projeto da rede: janela das últimas WINDOW leituras reais, normalizada
 * pelo PRÓPRIO min/max da janela (valores em [0,1] relativos -- não em
 * unidade absoluta). Isso é o que permite treinar com um dataset externo
 * (sensor capacitivo em escala arbitrária 0-7937) e aplicar sobre os dados
 * do AgroFlow (0-100%): o modelo aprende a FORMA da curva de secagem
 * (aceleração/desaceleração ao longo do tempo), não o valor absoluto.
 * O horizonte de previsão é simétrico: preve o valor normalizado após uma
 * duração igual à que a própria janela de entrada cobre -- assim funciona
 * com sensores de cadências diferentes do dataset de treino (10 min) sem
 * reescalar nada.
 *
 * Sempre tem fallback pra Fase 1 (computeMoistureForecast): poucas
 * amostras, janela degenerada (quase sem variação) ou qualquer erro de
 * inferência -- nunca deixa o card/chat sem resposta por causa do modelo.
 */
import * as fs from "fs";
import * as path from "path";
import type * as Ort from "onnxruntime-node";
import { MoistureSample, MoistureForecast, buildForecastFromRate } from "./forecast";

// trainedForecast.ts compila para lib/assistant/trainedForecast.js -- dois
// níveis acima chega em functions/, onde assets/ é irmão de lib/ (igual
// hidrometer.ts, que só precisa de um nível por estar direto em lib/).
const ASSETS = path.join(__dirname, "..", "..", "assets", "soil_forecast");
const META = JSON.parse(fs.readFileSync(path.join(ASSETS, "meta.json"), "utf8"));

const WINDOW: number = META.window ?? 6;
// min_range do treino está em unidade do sensor do dataset (capacitivo,
// 0-7937) -- não serve aqui. Pro % do AgroFlow (0-100), 1.5pp já é sinal
// suficiente pra tentar a Fase 2; abaixo disso a janela é só ruído de
// leitura e cai pra Fase 1 (que já trata isso como "estável").
const MIN_RANGE_PERCENT = 1.5;

let _ort: typeof Ort | null = null;
function ort(): typeof Ort {
    if (!_ort) _ort = require("onnxruntime-node");
    return _ort as typeof Ort;
}

let _sessionP: Promise<Ort.InferenceSession> | null = null;
function getSession(): Promise<Ort.InferenceSession> {
    if (!_sessionP) {
        _sessionP = ort().InferenceSession.create(path.join(ASSETS, "soil_forecast.onnx"), {
            executionProviders: ["cpu"],
        });
    }
    return _sessionP;
}

/**
 * Tenta a previsão da Fase 2; devolve null se não houver amostras/sinal
 * suficiente (chamador deve cair pra Fase 1 nesse caso).
 */
export async function computeTrainedForecast(
    samples: MoistureSample[],
    minMoisture: number
): Promise<MoistureForecast | null> {
    const clean = samples
        .filter((s) => Number.isFinite(s.value) && s.at instanceof Date && !Number.isNaN(s.at.getTime()))
        .sort((a, b) => a.at.getTime() - b.at.getTime());

    if (clean.length < WINDOW) return null;

    const windowSamples = clean.slice(-WINDOW);
    const values = windowSamples.map((s) => s.value);
    const wmin = Math.min(...values);
    const wmax = Math.max(...values);
    const range = wmax - wmin;
    if (range < MIN_RANGE_PERCENT) return null;

    const first = windowSamples[0];
    const last = windowSamples[windowSamples.length - 1];
    const elapsedHours = (last.at.getTime() - first.at.getTime()) / 3_600_000;
    if (elapsedHours <= 0) return null;

    const normWindow = values.map((v) => (v - wmin) / range);
    const hourFrac = last.at.getHours() + last.at.getMinutes() / 60;
    const hourSin = Math.sin((2 * Math.PI * hourFrac) / 24);
    const hourCos = Math.cos((2 * Math.PI * hourFrac) / 24);

    const input = new (ort().Tensor)("float32", Float32Array.from([...normWindow, hourSin, hourCos]), [
        1,
        WINDOW + 2,
    ]);

    try {
        const session = await getSession();
        const feeds: Record<string, Ort.Tensor> = { [session.inputNames[0]]: input };
        const results = await session.run(feeds);
        const outputName = session.outputNames[0];
        const targetNorm = Number(results[outputName].data[0]);
        if (!Number.isFinite(targetNorm)) return null;

        const predictedValue = wmin + targetNorm * range;
        const ratePerHour = (predictedValue - last.value) / elapsedHours;

        return buildForecastFromRate(last, clean.length, ratePerHour, minMoisture, "fase2_treinado");
    } catch (err) {
        console.error("Falha na inferência da Fase 2 (previsão de umidade), caindo pra Fase 1:", err);
        return null;
    }
}
