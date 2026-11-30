import jpeg from "jpeg-js";
import { AiResult, DigitModelInfo } from "../models/hidrometer.models";
import { DigitModelRepository } from "../repositories/digitModel.repository";

export class DigitRecognitionService {
    constructor(
        private readonly digitModelRepository: DigitModelRepository,
        private readonly enhance: boolean
    ) {}

    modelInfo(): DigitModelInfo {
        return {
            model: this.digitModelRepository.modelFile,
            digits: this.digitModelRepository.layout.digits.length,
            inputSize: this.digitModelRepository.inputSize,
        };
    }

    async runModel(jpegBuf: Buffer): Promise<AiResult> {
        const { batch, n } = this.preprocess(jpegBuf);
        const logits = await this.digitModelRepository.infer(batch, n);
        const nc = logits.length / n;

        const digitos: number[] = [];
        const confiancas: number[] = [];
        for (let i = 0; i < n; i++) {
            const { idx, conf } = this.softmaxArgmax(logits.subarray(i * nc, i * nc + nc) as Float32Array);
            digitos.push(idx);
            confiancas.push(Math.round(conf * 1e4) / 1e4);
        }
        return {
            leitura: this.assembleReading(digitos),
            digitos,
            confiancas,
            confiancaMin: confiancas.length ? Math.min(...confiancas) : 0,
        };
    }

    private decodeGray(buf: Buffer): { gray: Uint8ClampedArray; width: number; height: number } {
        const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true });
        const { data, width, height } = img;
        const gray = new Uint8ClampedArray(width * height);
        for (let i = 0, j = 0; j < gray.length; i += 4, j++) {
            // luminância com a mesma fórmula do PIL "L"
            gray[j] = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) | 0;
        }
        return { gray, width, height };
    }

    // Recorte redimensionado para SxS com interpolação bilinear no estilo do PIL.
    private cropResize(
        gray: Uint8ClampedArray, W: number, H: number,
        left: number, top: number, cw: number, ch: number
    ): Float32Array {
        const S = this.digitModelRepository.inputSize;
        const out = new Float32Array(S * S);
        for (let oy = 0; oy < S; oy++) {
            let fy = top + (oy + 0.5) * (ch / S) - 0.5;
            let y0 = Math.floor(fy);
            const wy = fy - y0;
            y0 = Math.max(0, Math.min(y0, H - 1));
            const y1 = Math.max(0, Math.min(y0 + 1, H - 1));
            for (let ox = 0; ox < S; ox++) {
                let fx = left + (ox + 0.5) * (cw / S) - 0.5;
                let x0 = Math.floor(fx);
                const wx = fx - x0;
                x0 = Math.max(0, Math.min(x0, W - 1));
                const x1 = Math.max(0, Math.min(x0 + 1, W - 1));
                const a = gray[y0 * W + x0], b = gray[y0 * W + x1];
                const c = gray[y1 * W + x0], d = gray[y1 * W + x1];
                const t = a + (b - a) * wx;
                const u = c + (d - c) * wx;
                out[oy * S + ox] = t + (u - t) * wy;
            }
        }
        if (this.enhance) {
            let mn = 255, mx = 0;
            for (const v of out) { if (v < mn) mn = v; if (v > mx) mx = v; }
            const span = mx - mn || 1;
            for (let i = 0; i < out.length; i++) out[i] = ((out[i] - mn) * 255) / span;
        }
        return out;
    }

    private preprocess(jpegBuf: Buffer): { batch: Float32Array; n: number } {
        const { layout, inputSize: S, normMean, normStd } = this.digitModelRepository;
        const { gray, width: W, height: H } = this.decodeGray(jpegBuf);
        const [refW, refH] = layout.image_size;
        const sx = W / refW, sy = H / refH;
        const digits = layout.digits;
        const n = digits.length;
        const batch = new Float32Array(n * S * S);

        for (let i = 0; i < n; i++) {
            const d = digits[i];
            let left = Math.round(d.x * sx);
            let top = Math.round(d.y * sy);
            let cw = Math.round(d.w * sx);
            let ch = Math.round(d.h * sy);
            left = Math.max(0, Math.min(left, W - 1));
            top = Math.max(0, Math.min(top, H - 1));
            cw = Math.max(1, Math.min(cw, W - left));
            ch = Math.max(1, Math.min(ch, H - top));
            const win = this.cropResize(gray, W, H, left, top, cw, ch);
            for (let p = 0; p < S * S; p++) {
                batch[i * S * S + p] = (win[p] / 255 - normMean) / normStd;
            }
        }
        return { batch, n };
    }

    private softmaxArgmax(row: Float32Array): { idx: number; conf: number } {
        let mx = -Infinity;
        for (const v of row) if (v > mx) mx = v;
        let sum = 0;
        const ex = new Float32Array(row.length);
        for (let k = 0; k < row.length; k++) { ex[k] = Math.exp(row[k] - mx); sum += ex[k]; }
        let bi = 0;
        for (let k = 1; k < ex.length; k++) if (ex[k] > ex[bi]) bi = k;
        return { idx: bi, conf: ex[bi] / sum };
    }

    private assembleReading(digits: number[]): string {
        const ints: string[] = [];
        const decs: string[] = [];
        this.digitModelRepository.layout.digits.forEach((d, i) => {
            (d.decimal ? decs : ints).push(String(digits[i] ?? 0));
        });
        return ints.join("") + (decs.length ? "," + decs.join("") : "");
    }
}
