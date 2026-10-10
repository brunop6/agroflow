import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ShellStateService } from '../../../../shared/components/shell/shell-state.service';
import { PlantationsSidebarComponent } from '../plantations-sidebar/plantations-sidebar.component';

/**
 * Lavouras: lista à esquerda, detalhe à direita. Sensores, Água gasta e
 * Quanto regar são telas próprias no menu, então ficam sem a lista.
 */
@Component({
  selector: 'app-plantations-layout',
  imports: [RouterOutlet, PlantationsSidebarComponent],
  templateUrl: './plantations-layout.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlantationsLayoutComponent {
  private readonly shell = inject(ShellStateService);
  readonly mostrarLista = computed(() => this.shell.pagina().id === 'lavouras');
}
