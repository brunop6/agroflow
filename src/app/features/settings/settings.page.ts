import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AssistantService } from '../../shared/components/assistant-widget/assistant.service';
import { TAMANHOS_TEXTO, TemaEscolha, ThemeService } from '../../core/ui/theme.service';
import { InstallGuideComponent } from './install-guide/install-guide.component';

/** Ajuda e ajustes: aparência, tamanho do texto, instalação dos aparelhos e o que significa cada palavra. */
@Component({
  selector: 'app-settings-page',
  imports: [RouterLink, InstallGuideComponent],
  templateUrl: './settings.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  readonly tema = inject(ThemeService);
  private readonly assistant = inject(AssistantService);

  readonly temas: ReadonlyArray<[TemaEscolha, string, string, string]> = [
    ['claro', 'light_mode', 'Claro', 'Fundo claro, bom para usar de dia.'],
    ['escuro', 'dark_mode', 'Escuro', 'Fundo escuro, cansa menos a vista à noite.'],
    ['auto', 'brightness_auto', 'Automático', 'Segue o que está configurado no aparelho.'],
  ];
  readonly tamanhos = TAMANHOS_TEXTO;

  readonly termos: ReadonlyArray<[string, string, string]> = [
    ['water_drop', 'Milímetro (mm) de água', '1 mm é 1 litro de água em cada metro quadrado. Em 1 hectare, 1 mm = 10 mil litros.'],
    ['sunny', 'Evaporação do dia (ETo)', 'Quanto de água o sol, o calor e o vento tiram da terra e da planta num dia.'],
    ['grass', 'Fator da cultura (Kc)', 'Quanto a planta "bebe" comparada à grama. Café ≈ 1,05; milho ≈ 1,2; feijão ≈ 1,15.'],
    ['rainy', 'Chuva aproveitada', 'A parte da chuva que realmente fica na terra e ajuda a planta.'],
    ['shower', 'Vazão do sistema', 'Quantos litros de água o sistema de irrigação joga por hora.'],
    ['cell_tower', 'Antena (central)', 'Aparelho que recebe os dados dos sensores de solo e manda para a internet.'],
    ['sensors', 'Sensor de solo (periférico)', 'Fica enterrado na lavoura e mede a umidade da terra.'],
    ['photo_camera', 'Medidor de água (leitor)', 'Câmera presa no relógio de água (hidrômetro) que lê o número sozinha.'],
    ['visibility', 'Leitura duvidosa', 'Quando a câmera não tem certeza dos números. Vale conferir o relógio no local.'],
    ['delete', 'Lixeira', 'O que você exclui vai para lá e pode ser restaurado por até 30 dias. Depois disso (ou se você esvaziar), some de vez.'],
  ];

  descTexto(v: number): string {
    return v === 1 ? 'Tamanho padrão' : v < 1 ? 'Cabe mais coisa na tela' : 'Mais fácil de ler';
  }

  abrirAssistente(): void {
    this.assistant.open();
  }
}
