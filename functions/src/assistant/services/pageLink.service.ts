import { PAGE_MAP, PageLink } from "../models/assistant.models";

export class PageLinkService {
    // Soma o tamanho dos termos que batem: frases longas e específicas pesam mais que palavras genéricas.
    findPage(intencao: string): PageLink | null {
        const alvo = intencao.toLowerCase();
        let melhor: PageLink | null = null;
        let melhorScore = 0;
        for (const entry of Object.values(PAGE_MAP)) {
            const score = entry.palavras
                .filter((p) => alvo.includes(p))
                .reduce((sum, p) => sum + p.length, 0);
            if (score > melhorScore) {
                melhorScore = score;
                melhor = { path: entry.path, label: entry.label };
            }
        }
        return melhor;
    }
}
