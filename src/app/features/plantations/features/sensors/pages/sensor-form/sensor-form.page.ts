// src/app/features/plantations/features/sensors/pages/sensor-form/sensor-form.page.ts

import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject, signal, OnDestroy } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, distinctUntilChanged, firstValueFrom } from 'rxjs';
import { Auth } from '@angular/fire/auth';
import {
  Firestore, collection, query, where, getCountFromServer,
  getDocs, doc, setDoc, Timestamp, updateDoc
} from '@angular/fire/firestore';
import { PlantationService } from '../../../../services/plantation.service';
import { SensorMarkerMapComponent } from '../../../../../../shared/components/sensor-marker-map/sensor-marker-map.component';
import { MapCoordinate } from '../../../../../../shared/components/map/map.models';

/**
 * Formato do ID que a central e o sensor enviam ao Firebase: MAC com 12 dígitos
 * hexadecimais maiúsculos, sem ":" ou "-" (ex.: 24DCC3A1B2C3). A regra de sensor_data
 * compara esse texto com o ID do documento sensor/{MAC}, então precisa ser idêntico.
 */
export function normalizeMac(value: string): string {
  return (value || '').replace(/[^0-9a-fA-F]/g, '').toUpperCase();
}

function macValidator(control: AbstractControl): ValidationErrors | null {
  if (!control.value) return null; // "required" cuida do vazio
  return /^[0-9A-F]{12}$/.test(normalizeMac(control.value)) ? null : { mac: true };
}

@Component({
  selector: 'app-sensor-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SensorMarkerMapComponent],
  templateUrl: './sensor-form.page.html',
  styleUrl: './sensor-form.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SensorFormPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly firebaseAuth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly plantationService = inject(PlantationService);
  private readonly cdr = inject(ChangeDetectorRef);

  form!: FormGroup;
  isEditMode = signal(false);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  plantationId = signal<string | null>(null);
  sensorId = signal<string | null>(null);
  sensorCount = signal<number>(0);
  isPeripheral = signal<boolean>(false);
  mapCoordinate = signal<MapCoordinate | null>(null);

  availablePlantations = signal<any[]>([]);
  centralSensors = signal<any[]>([]);

  private typeSubscription?: Subscription;
  private coordSubscription?: Subscription;
  private authUnsubscribe?: () => void;

  ngOnInit(): void {
    this.initForm();
    this.setupDynamicValidation();
    this.setupCoordSync();

    // Aguardar autenticação
    this.authUnsubscribe = this.firebaseAuth.onAuthStateChanged(async (user) => {
      if (user) {
        console.log('Usuário autenticado:', user.uid);
        await this.loadSensorCount(user.uid);
        await this.loadDropdownData(user.uid);
        await this.initializeData();
        this.cdr.detectChanges();
      }
    });
  }

  private initForm(): void {
    this.form = this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      macAddress: ['', [Validators.required, macValidator]],
      type: ['central', [Validators.required]],
      plantationId: [''],
      parentCentralId: [''],
      positionLat: [''],
      positionLon: [''],
      isActive: [true],
    });

    console.log('Formulário inicializado');
  }

  private setupCoordSync(): void {
    const parseCoord = (): MapCoordinate | null => {
      const lat = parseFloat(this.form.get('positionLat')?.value);
      const lon = parseFloat(this.form.get('positionLon')?.value);
      return isNaN(lat) || isNaN(lon) ? null : { lat, lon };
    };

    this.coordSubscription = this.form.valueChanges.pipe(
      distinctUntilChanged((a, b) =>
        a['positionLat'] === b['positionLat'] && a['positionLon'] === b['positionLon']
      )
    ).subscribe(() => {
      this.mapCoordinate.set(parseCoord());
    });
  }

  onMapCoordinateSelected(coord: MapCoordinate): void {
    this.form.patchValue(
      { positionLat: coord.lat, positionLon: coord.lon },
      { emitEvent: false }
    );
    this.mapCoordinate.set(coord);
    this.cdr.detectChanges();
  }

  private setupDynamicValidation(): void {
    // Escuta as mudanças do tipo de sensor
    this.typeSubscription = this.form.get('type')?.valueChanges.subscribe(type => {
      console.log('Tipo de sensor alterado para:', type);
      const isPeriferico = type === 'periferico';

      // Atualiza o signal para mostrar/esconder os campos
      this.isPeripheral.set(isPeriferico);
      console.log('Campos periféricos visíveis:', isPeriferico);

      const conditionalFields = ['plantationId', 'parentCentralId', 'positionLat', 'positionLon'];

      conditionalFields.forEach(field => {
        const control = this.form.get(field);
        if (isPeriferico) {
          control?.setValidators([Validators.required]);
          console.log(`Campo ${field} agora é obrigatório`);
        } else {
          control?.clearValidators();
          control?.setValue('');
          console.log(`Campo ${field} foi limpo e não é mais obrigatório`);
        }
        control?.updateValueAndValidity();
      });

      // Força a detecção de mudanças
      this.cdr.detectChanges();
    });
  }

  private async loadDropdownData(userId: string): Promise<void> {
    try {
      console.log('Carregando dados para dropdowns...');

      // 1. Carrega as Plantações do usuário
      await firstValueFrom(this.plantationService.loadUserPlantations());
      this.availablePlantations.set(this.plantationService.plantations());
      console.log('Plantações carregadas:', this.availablePlantations().length);

      // 2. Carrega os Sensores Centrais do usuário
      const sensorsRef = collection(this.firestore, 'sensor');
      const qCentrais = query(
        sensorsRef,
        where('userId', '==', userId),
        where('type', '==', true)
      );
      const cSnap = await getDocs(qCentrais);
      this.centralSensors.set(cSnap.docs.filter(doc => !doc.data()['deletedAt']).map(doc => ({
        id: doc.id,
        ...doc.data(),
        name: doc.data()['name'],
        macAddress: doc.data()['macAddress']
      })));
      console.log('Sensores centrais carregados:', this.centralSensors().length);

    } catch (err) {
      console.error('Erro ao buscar dados dos dropdowns:', err);
    }
  }

  private async loadSensorCount(userId: string): Promise<void> {
    try {
      const sensorCol = collection(this.firestore, 'sensor');
      const q = query(sensorCol, where('userId', '==', userId));
      const snapshot = await getCountFromServer(q);
      this.sensorCount.set(snapshot.data().count);
      console.log('Total de sensores:', this.sensorCount());
    } catch (err) {
      console.error('Erro ao buscar quantidade de sensores:', err);
    }
  }

  private async initializeData(): Promise<void> {
    // Pega parâmetros da rota
    const params = this.route.snapshot.paramMap;
    this.plantationId.set(params.get('plantationId'));
    const id = params.get('sensorId');

    if (id) {
      this.sensorId.set(id);
      this.isEditMode.set(true);
      // MAC não muda na edição; sensores antigos podem ter outro formato salvo
      const macControl = this.form.get('macAddress');
      macControl?.clearValidators();
      macControl?.updateValueAndValidity();
      console.log('Modo edição ativado para sensor:', id);
      await this.loadSensorData();
    } else {
      // "Adicionar sensor" na tela da lavoura: já vem com ela escolhida (?lavoura=ID)
      const lavoura = this.route.snapshot.queryParamMap.get('lavoura');
      if (lavoura) {
        this.plantationId.set(lavoura);
        this.form.patchValue({ type: 'periferico', plantationId: lavoura });
      }
    }
  }

  private async loadSensorData(): Promise<void> {
    const id = this.sensorId();
    if (!id) return;

    this.isLoading.set(true);

    try {
      // Busca o sensor pelo ID (MAC Address)
      const sensorDoc = await getDocs(query(
        collection(this.firestore, 'sensor'),
        where('__name__', '==', id)
      ));

      if (!sensorDoc.empty) {
        const sensor = sensorDoc.docs[0].data();
        console.log('Sensor carregado:', sensor);

        // Preenche o formulário
        this.form.patchValue({
          name: sensor['name'],
          macAddress: sensor['macAddress'],
          type: sensor['type'] ? 'central' : 'periferico',
          plantationId: sensor['plantationId'] || '',
          parentCentralId: sensor['parentCentralId'] || '',
          positionLat: sensor['position']?.[0]?.lat || '',
          positionLon: sensor['position']?.[0]?.lon || '',
          isActive: sensor['isActive'],
        });

        // Atualiza a visibilidade dos campos
        this.isPeripheral.set(!sensor['type']);
        this.cdr.detectChanges();
      }
    } catch (err: any) {
      console.error(err);
      this.errorMessage.set('Erro ao carregar dados do sensor.');
    } finally {
      this.isLoading.set(false);
    }
  }

  async onSubmit(): Promise<void> {
    console.log('Submetendo formulário...');

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.errorMessage.set('Preencha todos os campos obrigatórios.');
      console.log('Formulário inválido:', this.form.errors);
      return;
    }

    const user = this.firebaseAuth.currentUser;
    if (!user) {
      this.errorMessage.set('Usuário não autenticado. Faça login novamente.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const formValue = this.form.getRawValue();
    if (!this.isEditMode()) {
      formValue.macAddress = normalizeMac(formValue.macAddress);
    }
    const isCentralBoolean = formValue.type === 'central';
    const now = Timestamp.now();

    // Payload base para ambos os casos
    const basePayload = {
      name: formValue.name,
      macAddress: formValue.macAddress,
      type: isCentralBoolean,
      plantationId: isCentralBoolean ? null : formValue.plantationId,
      parentCentralId: isCentralBoolean ? null : formValue.parentCentralId,
      position: isCentralBoolean ? [] : (formValue.positionLat && formValue.positionLon ? [{
        lat: Number(formValue.positionLat),
        lon: Number(formValue.positionLon)
      }] : []),
      isActive: formValue.isActive,
      userId: user.uid,
      updatedAt: now,
    };

    try {
      const sensorDocRef = doc(this.firestore, 'sensor', this.sensorId() ?? formValue.macAddress);

      if (this.isEditMode() && this.sensorId()) {
        // Para UPDATE - remove macAddress do payload
        const { macAddress, ...updatePayload } = basePayload;
        await updateDoc(sensorDocRef, updatePayload);
        console.log('Sensor atualizado com sucesso');
      } else {
        // Para CREATE - adiciona createdAt. lastInteraction só nasce aqui: na edição
        // ele é do hardware (Cloud Function), senão editar esconderia o "sem sinal".
        const createPayload = {
          ...basePayload,
          lastInteraction: now,
          createdAt: now
        };
        await setDoc(sensorDocRef, createPayload);
        this.sensorCount.update(c => c + 1);
        console.log('Sensor criado com sucesso');
      }

      this.navigateBack();
    } catch (err: any) {
      console.error('Erro ao salvar sensor:', err);
      let message = 'Ocorreu um erro ao salvar o sensor. Tente novamente.';
      if (err?.code === 'permission-denied') {
        message = 'Permissão negada. Verifique se você está logado corretamente.';
      } else if (err?.code === 'already-exists') {
        message = 'Já existe um sensor com este MAC Address.';
      }
      this.errorMessage.set(message);
    } finally {
      this.isLoading.set(false);
    }
  }

  private navigateBack(): void {
    if (this.plantationId()) {
      this.router.navigate(['/plantations', this.plantationId(), 'overview']);
    } else {
      this.router.navigate(['/plantations', 'sensors']);
    }
  }

  getFieldError(fieldName: string): string | null {
    const field = this.form.get(fieldName);
    if (!field || !field.errors || !field.touched) return null;
    if (field.errors['required']) return 'Este campo é obrigatório.';
    if (field.errors['minlength']) return `Mínimo de ${field.errors['minlength'].requiredLength} caracteres.`;
    if (field.errors['mac']) return 'Use os 12 caracteres do ID da placa (ex.: 24DCC3A1B2C3).';
    return null;
  }

  cancel(): void {
    this.navigateBack();
  }

  ngOnDestroy(): void {
    this.typeSubscription?.unsubscribe();
    this.coordSubscription?.unsubscribe();
    this.authUnsubscribe?.();
  }
}