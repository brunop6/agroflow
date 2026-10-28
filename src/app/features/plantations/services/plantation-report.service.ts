import { Injectable, inject } from '@angular/core';
import { Functions, httpsCallable } from '@angular/fire/functions';

/**
 * Relatório em PDF de uma lavoura (Cloud Function `generatePlantationReport`).
 * Usado na visão geral da lavoura e no Histórico.
 */
@Injectable({ providedIn: 'root' })
export class PlantationReportService {
  private readonly functions = inject(Functions);
  private readonly callGenerateReport = httpsCallable<
    { plantationId: string },
    { fileName: string; pdfBase64: string }
  >(this.functions, 'generatePlantationReport');

  /** Gera e baixa o PDF. Em caso de erro, lança com uma mensagem amigável. */
  async download(plantationId: string): Promise<void> {
    try {
      const res = await this.callGenerateReport({ plantationId });
      const { fileName, pdfBase64 } = res.data;
      const bytes = Uint8Array.from(atob(pdfBase64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      // Firefox só dispara o download se o link estiver no documento, e
      // revogar a URL na hora cancela o download em alguns navegadores.
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (error: any) {
      console.error('Erro ao gerar relatório PDF:', error);
      const code = String(error?.code ?? '');
      throw new Error(
        code.includes('unauthenticated')
          ? 'Faça login novamente para baixar o relatório.'
          : code.includes('not-found')
            ? 'Lavoura não encontrada.'
            : 'Não foi possível gerar o relatório em PDF agora.'
      );
    }
  }
}
