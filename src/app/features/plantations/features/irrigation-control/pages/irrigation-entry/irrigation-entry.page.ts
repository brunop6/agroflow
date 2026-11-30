import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PlantationService } from '../../../../services/plantation.service';

/** "Quanto regar" no menu: abre direto a primeira lavoura (lá dá para trocar). */
@Component({
  selector: 'app-irrigation-entry-page',
  imports: [RouterLink],
  template: `
    @if (semLavoura()) {
      <div class="card vazio">
        <span class="ic" aria-hidden="true">grass</span>
        <h3>Cadastre uma lavoura primeiro</h3>
        <p>O cálculo usa o tamanho da área, a planta e o sistema de irrigação.</p>
        <a class="btn btn-primario" routerLink="/plantations/create"><span class="ic" aria-hidden="true">add</span> Cadastrar lavoura</a>
      </div>
    } @else {
      <p class="mudo">Abrindo…</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IrrigationEntryPage implements OnInit {
  private readonly router = inject(Router);
  private readonly plantations = inject(PlantationService);
  readonly semLavoura = signal(false);

  async ngOnInit(): Promise<void> {
    const lista = await firstValueFrom(this.plantations.loadUserPlantations()).catch(() => []);
    if (!lista.length) return this.semLavoura.set(true);
    this.router.navigate(['/plantations', lista[0].id, 'irrigation-control'], { replaceUrl: true });
  }
}
