import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Passo a passo para instalar a antena (central) e os sensores de solo (periféricos).
 * As "telas" são desenhos em HTML do portal da central (192.168.4.1) e do formulário
 * de sensor do app -- se um dos dois mudar, atualize o desenho aqui também.
 * Pinagem igual a agroflow_CentralSensor / agroflow_PeripheralSensor.
 */
@Component({
  selector: 'app-install-guide',
  imports: [RouterLink],
  templateUrl: './install-guide.component.html',
  styleUrl: './install-guide.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InstallGuideComponent {
  /** ID fictício só para os desenhos */
  readonly idCentral = '20E7C8AC0BA8';
  readonly idSensor = '004B12534954';

  readonly pinosSensor: ReadonlyArray<[string, string, string]> = [
    ['Cartão SD', 'CS 5 · SCK 18 · MISO 19 · MOSI 23', 'VCC no 5 V'],
    ['Rádio LoRa E32', 'TXD→16 · RXD→17 · M0 25 · M1 26 · AUX 27', 'Fonte forte (picos de 600 mA)'],
    ['Sensor de umidade', 'AOUT → 34', 'VCC no 3,3 V'],
    ['Relé da válvula', '21', ''],
    ['Botão de apagar configuração', '22 (outro lado no GND)', ''],
  ];

  readonly pinosCentral: ReadonlyArray<[string, string, string]> = [
    ['Cartão SD', 'CS 5 · SCK 18 · MISO 19 · MOSI 23', 'VCC no 5 V'],
    ['Rádio LoRa E32', 'TXD→16 · RXD→17 · M0 25 · M1 26 · AUX 27', 'Fonte forte (picos de 600 mA)'],
    ['Luz de internet', '2', ''],
    ['Luz de dados', '4', ''],
    ['Botão de reset de fábrica', '15 (segurar 2 s no GND)', ''],
  ];

  readonly problemas: ReadonlyArray<[string, string]> = [
    ['O sensor não aparece na aba "Sensores" da antena',
      'Espere 15 minutos depois de ligar: o primeiro envio só sai depois de 15 leituras. Confira se a antena do rádio está rosqueada nas duas placas e se o sensor não está longe demais.'],
    ['Cadastrei, mas ele continua em "Não cadastrados"',
      'O ID no app tem que ser exatamente o da aba "Sensores", e a antena escolhida tem que ser esta. A lista só muda no próximo envio do sensor (até 15 min).'],
    ['A umidade aparece 0%',
      'O sensor está fora da terra ou o fio do sinal (pino 34) está solto. Na terra seca o valor fica baixo, mas raramente zero.'],
    ['"Cartão SD não encontrado"',
      'Ligue o módulo do cartão no 5 V, use cartão FAT32 de até 32 GB e desligue e ligue a placa da tomada (apertar o botão de reiniciar não destrava o cartão).'],
    ['A antena não entra na internet',
      'Abra 192.168.4.1 de novo e veja a linha "Internet". Se a rede da fazenda mudou de senha, escolha a rede e salve outra vez.'],
  ];
}
