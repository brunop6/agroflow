# Irrigation Service

## Overview
O `IrrigationService` é um serviço singleton que fornece funcionalidades para calcular a necessidade de irrigação em culturas agrícolas. Ele implementa métodos baseados em metodologias agronômicas consolidadas (Hargreaves-Samani, FAO-56, etc.).

## Funcionalidades

### Cálculos Agronômicos

#### `calculateETo(Tmax, Tmin, Tmed, Ra): number`
Calcula a evapotranspiração de referência usando o método Hargreaves-Samani.

**Parâmetros:**
- `Tmax` - Temperatura máxima diária (°C)
- `Tmin` - Temperatura mínima diária (°C)
- `Tmed` - Temperatura média diária (°C)
- `Ra` - Radiação extraterrestre (MJ/m²/dia)

**Retorna:** ETo em mm/dia

#### `getAverageEfficiency(irrigationType, rain?): number`
Retorna a eficiência média de um sistema de irrigação.

**Parâmetros:**
- `irrigationType` - Tipo de irrigação (ex: "Gotejamento", "Pivô central", etc.)
- `rain` - Chuva em mm (opcional, padrão: 0)

**Retorna:** Eficiência em percentual (0-100)

#### `calculateAdjustedKc(KcTabulado, u2, URmin, h): number`
Calcula o coeficiente de cultura ajustado.

**Parâmetros:**
- `KcTabulado` - Kc tabelado para a cultura
- `u2` - Velocidade do vento a 2m de altura (m/s)
- `URmin` - Umidade relativa mínima (%)
- `h` - Altura da cultura (m)

**Retorna:** Kc ajustado

#### `calculateIrrigationRequirement(ETo, Kc, efficiency): number`
Calcula a necessidade de irrigação para uma cultura.

**Parâmetros:**
- `ETo` - Evapotranspiração de referência (mm/dia)
- `Kc` - Coeficiente de cultura
- `efficiency` - Eficiência do sistema de irrigação (%)

**Retorna:** Necessidade de irrigação em mm/dia

#### `calculateEffectiveRain(rain, efficiency): number`
Calcula a chuva efetiva baseada na eficiência.

**Parâmetros:**
- `rain` - Chuva (mm)
- `efficiency` - Eficiência do sistema (%)

**Retorna:** Chuva efetiva (mm)

### Gerenciamento de Estado

#### `irrigationState: Signal<IrrigationInterface>`
Signal reativo que contém o estado atual da configuração e dados de irrigação.

#### `updateConfig(config: Partial<IrrigationConfig>): void`
Atualiza a configuração de irrigação e persiste em localStorage.

#### `updateData(data: any[]): void`
Atualiza os dados de irrigação calculados.

#### `clearData(): void`
Limpa todos os dados e configurações.

## Tipos

### `IrrigationConfig`
```typescript
{
  Ef: number;                    // Eficiência do sistema
  Efc: number[];                // Eficiências por fase
  irrigationType: string;        // Tipo de irrigação
  Kc: number;                   // Coeficiente de cultura
  maxHeight: number;            // Altura máxima da cultura
  maxMoisture: number;          // Umidade máxima do solo
  minMoisture: number;          // Umidade mínima do solo
}
```

### `IrrigationData`
```typescript
{
  adjustedKc: number;           // Kc ajustado
  ETo: number;                  // Evapotranspiração
  effectiveRain: number;        // Chuva efetiva
  finalIrrigation: number;      // Irrigação final necessária
  totalIrrigation: number;      // Irrigação total
}
```

### `IrrigationInterface`
```typescript
{
  status: 'empty' | 'ready';    // Status da configuração
  config: IrrigationConfig;     // Configuração atual
  data: IrrigationData[];       // Histórico de dados
}
```

## Uso

### Injeção do Serviço
```typescript
import { Component } from '@angular/core';
import { IrrigationService } from '@app/core/irrigation';

@Component({
  selector: 'app-irrigation-calculator',
  template: `...`
})
export class IrrigationCalculatorComponent {
  constructor(private irrigationService: IrrigationService) {}
}
```

### Lendo Estado
```typescript
// Acessar estado reativo
const state = this.irrigationService.irrigationState();
console.log(state.config.irrigationType);

// Em template com signal
<div>{{ irrigationService.irrigationState().status }}</div>
```

### Atualizar Configuração
```typescript
this.irrigationService.updateConfig({
  irrigationType: 'Gotejamento',
  Ef: 90,
  Kc: 1.2,
});
```

### Realizar Cálculos
```typescript
const ETo = this.irrigationService.calculateETo(
  30,  // Tmax
  20,  // Tmin
  25,  // Tmed
  20   // Ra
);

const efficiency = this.irrigationService.getAverageEfficiency('Pivô central');

const requirement = this.irrigationService.calculateIrrigationRequirement(
  ETo,
  1.2,
  efficiency
);
```

## Persistência
O serviço automaticamente:
- Carrega configurações salvas do localStorage ao inicializar
- Salva novas configurações no localStorage quando atualizadas
- Permite limpar dados com `clearData()`

## Referências
- FAO Irrigation and Drainage Paper 56: [Crop evapotranspiration](https://www.fao.org/3/x0490e/x0490e00.htm)
- Embrapa: [Coeficiente de cultura](https://www.infoteca.cnptia.embrapa.br/infoteca/bitstream/doc/1136374/1/COT-254-Planilha-obtencao-coeficiente-de-cultura.pdf)
