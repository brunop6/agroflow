import { Component, OnInit, inject, signal, computed, OnDestroy, ChangeDetectionStrategy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PlantationService } from '../../../../services/plantation.service';
import { Sensor } from '../../models/sensor.model';
import { Auth } from '@angular/fire/auth';
import { Firestore, collection, query, where, getDocs, getCountFromServer, doc, getDoc } from '@angular/fire/firestore';
import { debounceTime, distinctUntilChanged, Subject, takeUntil } from 'rxjs';

@Component({
  selector: 'app-sensor-list',
  standalone: true,
  imports: [CommonModule, RouterLink, ReactiveFormsModule],
  templateUrl: './sensor-list.page.html',
  styleUrl: './sensor-list.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SensorListPage implements OnInit, OnDestroy {
  private readonly firestore = inject(Firestore);
  private readonly firebaseAuth = inject(Auth);
  private readonly plantationService = inject(PlantationService);
  private readonly cdr = inject(ChangeDetectorRef);

  // Filtros
  plantationFilterControl = new FormControl('');
  searchFilterControl = new FormControl('');
  private destroy$ = new Subject<void>();

  // Estados
  allSensors = signal<Sensor[]>([]);
  centralSensors = signal<Sensor[]>([]);
  peripheralSensors = signal<Sensor[]>([]);
  isLoading = signal(false);
  expandedCentrals = signal<Set<string>>(new Set());
  plantationsMap = new Map<string, string>();

  // Computed para filtros
  filteredCentrals = computed(() => {
    let centrals = this.centralSensors();

    // Filtro por plantação
    const plantationId = this.plantationFilterControl.value;
    if (plantationId) {
      centrals = centrals.filter(central => central.plantationId === plantationId);
    }

    // Filtro por texto (nome ou MAC)
    const searchTerm = this.searchFilterControl.value?.toLowerCase().trim();
    if (searchTerm) {
      centrals = centrals.filter(central =>
        central.name.toLowerCase().includes(searchTerm) ||
        central.macAddress.toLowerCase().includes(searchTerm)
      );
    }

    return centrals;
  });

  filteredPeripherals = computed(() => {
    let peripherals = this.peripheralSensors();

    const plantationId = this.plantationFilterControl.value;
    if (plantationId) {
      peripherals = peripherals.filter(p => p.plantationId === plantationId);
    }

    const searchTerm = this.searchFilterControl.value?.toLowerCase().trim();
    if (searchTerm) {
      peripherals = peripherals.filter(p =>
        p.name.toLowerCase().includes(searchTerm) ||
        p.macAddress.toLowerCase().includes(searchTerm)
      );
    }

    return peripherals;
  });

  totalSensors = computed(() => this.allSensors().length);
  totalCentrals = computed(() => this.centralSensors().length);
  totalPeripherals = computed(() => this.peripheralSensors().length);

  // Propriedades para o template
  availablePlantations = this.plantationService.plantations;

  ngOnInit(): void {
    this.setupFilters();
    this.firebaseAuth.onAuthStateChanged(async (user) => {
      if (user) {
        await this.loadPlantationsMap();
        await this.loadAllSensors(user.uid);
        this.cdr.detectChanges();
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private setupFilters(): void {
    this.searchFilterControl.valueChanges
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntil(this.destroy$))
      .subscribe(() => {
        this.cdr.detectChanges();
      });

    this.plantationFilterControl.valueChanges
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.cdr.detectChanges();
      });
  }

  private async loadAllSensors(userId: string): Promise<void> {
    this.isLoading.set(true);

    try {
      const sensorsRef = collection(this.firestore, 'sensor');
      const q = query(sensorsRef, where('userId', '==', userId));
      const querySnapshot = await getDocs(q);

      const sensors: Sensor[] = querySnapshot.docs.map(doc => {
        const data = doc.data();
        return {
          id: doc.id,
          name: data['name'] || '',
          macAddress: data['macAddress'] || '',
          type: data['type'] === true ? 'central' : 'periferico',
          plantationId: data['plantationId'] || null,
          parentCentralId: data['parentCentralId'] || null,
          position: data['position'] || [],
          isActive: data['isActive'] ?? true,
          userId: data['userId'] || '',
          lastInteraction: data['lastInteraction']?.toDate() || new Date(),
          createdAt: data['createdAt']?.toDate() || new Date(),
          updatedAt: data['updatedAt']?.toDate() || new Date(),
        } as Sensor;
      });

      this.allSensors.set(sensors);
      this.centralSensors.set(sensors.filter(s => s.type === 'central'));
      this.peripheralSensors.set(sensors.filter(s => s.type === 'periferico'));

      // Auto-expandir centrais que têm periféricos
      const expanded = new Set<string>();
      for (const central of this.centralSensors()) {
        if (this.getPeripheralsByCentralId(central.id).length > 0) {
          expanded.add(central.id);
        }
      }
      this.expandedCentrals.set(expanded);
    } catch (err) {
      console.error('Erro ao carregar sensores:', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  private async loadPlantationsMap(): Promise<void> {
    try {
      const plantations = await this.plantationService.loadUserPlantations().toPromise();
      this.plantationsMap.clear();
      if (plantations) {
        plantations.forEach(p => {
          this.plantationsMap.set(p.id, p.name);
        });
      }
    } catch (err) {
      console.error('Erro ao carregar plantações:', err);
    }
  }

  getPlantationName(plantationId: string | null): string {
    if (!plantationId) return 'Não vinculado';
    return this.plantationsMap.get(plantationId) || 'Área não encontrada';
  }

  getPeripheralsByCentralId(centralId: string): Sensor[] {
    return this.peripheralSensors().filter(p => p.parentCentralId === centralId);
  }

  getPeripheralsCount(centralId: string): number {
    return this.getPeripheralsByCentralId(centralId).length;
  }

  getFilteredPeripheralsByCentral(centralId: string): Sensor[] {
    const peripherals = this.getPeripheralsByCentralId(centralId);
    const searchTerm = this.searchFilterControl.value?.toLowerCase().trim();

    if (!searchTerm) {
      return peripherals;
    }

    return peripherals.filter(p =>
      p.name.toLowerCase().includes(searchTerm) ||
      p.macAddress.toLowerCase().includes(searchTerm)
    );
  }

  isPeripheralFilteredOut(peripheral: Sensor): boolean {
    const searchTerm = this.searchFilterControl.value?.toLowerCase().trim();
    if (!searchTerm) return false;
    return !peripheral.name.toLowerCase().includes(searchTerm) &&
      !peripheral.macAddress.toLowerCase().includes(searchTerm);
  }

  toggleCentral(centralId: string): void {
    const expanded = new Set(this.expandedCentrals());
    if (expanded.has(centralId)) {
      expanded.delete(centralId);
    } else {
      expanded.add(centralId);
    }
    this.expandedCentrals.set(expanded);
  }

  isCentralExpanded(centralId: string): boolean {
    return this.expandedCentrals().has(centralId);
  }

  getStatusClass(isActive: boolean): string {
    return isActive ? 'online' : 'offline';
  }

  getStatusText(isActive: boolean): string {
    return isActive ? 'ATIVO' : 'INATIVO';
  }

  hasActiveFilters(): boolean {
    return !!this.plantationFilterControl.value || !!this.searchFilterControl.value;
  }

  clearSearch(): void {
    this.searchFilterControl.setValue('');
  }

  clearAllFilters(): void {
    this.plantationFilterControl.setValue('');
    this.searchFilterControl.setValue('');
  }
}