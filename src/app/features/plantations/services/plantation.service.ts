import { Injectable, inject, signal } from '@angular/core';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  updateDoc,
} from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Observable, from, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import { Plantation, CreatePlantationInput, UpdatePlantationInput } from '../models/plantation.model';

/**
 * Serviço para gerenciar CRUD de plantações no Firestore
 * Garante isolamento por usuário e validação de ownership
 */
@Injectable({
  providedIn: 'root',
})
export class PlantationService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  private readonly plantationsCache = signal<Plantation[]>([]);
  private readonly currentPlantation = signal<Plantation | null>(null);

  // Sinais públicos para consumo de componentes
  readonly plantations = this.plantationsCache.asReadonly();
  readonly selectedPlantation = this.currentPlantation.asReadonly();
  readonly isLoading = signal(false);

  /**
   * Obtém a coleção de plantações para o usuário autenticado
   */
  private getPlantationsCollection() {
    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      throw new Error('Usuário não autenticado. Não é possível acessar plantações.');
    }
    return collection(this.firestore, 'users', userId, 'plantations');
  }

  /**
   * Carrega todas as plantações do usuário logado a partir do Firestore
   */
  loadUserPlantations(): Observable<Plantation[]> {
    this.isLoading.set(true);

    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      this.isLoading.set(false);
      return throwError(() => new Error('Usuário não autenticado'));
    }

    const plantationsCollection = collection(this.firestore, 'users', userId, 'plantations');
    const queryDocs = query(plantationsCollection);

    return from(getDocs(queryDocs)).pipe(
      map((snapshot) => {
        // itens na lixeira (deletedAt) não aparecem nas telas
        const plantations: Plantation[] = snapshot.docs.filter((doc) => !doc.data()['deletedAt']).map((doc) => {
          const data = doc.data();
          return {
            ...data,
            id: doc.id,
            createdAt: (data['createdAt'] as Timestamp)?.toDate() ?? new Date(),
            updatedAt: (data['updatedAt'] as Timestamp)?.toDate() ?? new Date(),
          } as Plantation;
        });

        this.plantationsCache.set(plantations);
        return plantations;
      }),
      catchError((error) => {
        console.error('Erro ao carregar plantações:', error);
        this.plantationsCache.set([]);
        return throwError(() => error);
      }),
      map((plantations) => {
        this.isLoading.set(false);
        return plantations;
      })
    );
  }

  /**
   * Obtém uma plantação específica por ID
   */
  getPlantationById(id: string): Observable<Plantation | null> {
    const plantationsCollection = this.getPlantationsCollection();
    const plantationDoc = doc(plantationsCollection, id);

    return from(getDoc(plantationDoc)).pipe(
      map((docSnapshot) => {
        if (!docSnapshot.exists() || docSnapshot.data()['deletedAt']) {
          return null;
        }

        const data = docSnapshot.data();
        return {
          id: docSnapshot.id,
          name: data['name'],
          boundaryPoints: data['boundaryPoints'],
          baseKc: data['baseKc'],
          maxHeight: data['maxHeight'],
          minMoisture: data['minMoisture'],
          maxMoisture: data['maxMoisture'],
          createdAt: (data['createdAt'] as Timestamp)?.toDate() ?? new Date(),
          updatedAt: (data['updatedAt'] as Timestamp)?.toDate() ?? new Date(),
        } as Plantation;
      }),
      tap((plantation) => {
        if (plantation) {
          this.currentPlantation.set(plantation);
        }
      }),
      catchError((error) => {
        console.error('Erro ao obter plantação:', error);
        return throwError(() => error);
      })
    );
  }

  /**
   * Cria uma nova plantação para o usuário logado
   */
  createPlantation(input: CreatePlantationInput): Observable<Plantation> {
    this.isLoading.set(true);

    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      this.isLoading.set(false);
      return throwError(() => new Error('Usuário não autenticado'));
    }

    try {
      const plantationsCollection = this.getPlantationsCollection();
      const now = Timestamp.now();

      const plantationData = {
        name: input.name,
        boundaryPoints: input.boundaryPoints,
        baseKc: input.baseKc,
        maxHeight: input.maxHeight,
        minMoisture: input.minMoisture,
        maxMoisture: input.maxMoisture,
        createdAt: now,
        updatedAt: now,
      };

      return from(addDoc(plantationsCollection, plantationData)).pipe(
        map((docRef) => ({
          id: docRef.id,
          ...plantationData,
          createdAt: now.toDate(),
          updatedAt: now.toDate(),
        } as Plantation)),
        tap((plantation) => {
          this.plantationsCache.update((plantations) => [...plantations, plantation]);
          this.currentPlantation.set(plantation);
          this.isLoading.set(false);
        }),
        catchError((error) => {
          console.error('Erro ao criar plantação:', error);
          this.isLoading.set(false);
          return throwError(() => error);
        })
      );
    } catch (error) {
      this.isLoading.set(false);
      return throwError(() => error);
    }
  }

  /**
   * Atualiza uma plantação existente
   */
  updatePlantation(id: string, input: UpdatePlantationInput): Observable<Plantation> {
    this.isLoading.set(true);

    try {
      const plantationsCollection = this.getPlantationsCollection();
      const plantationDoc = doc(plantationsCollection, id);

      const updateData = {
        ...input,
        updatedAt: Timestamp.now(),
      };

      return from(updateDoc(plantationDoc, updateData)).pipe(
        map(() => {
          const cached = this.plantationsCache().find((p) => p.id === id) ?? this.currentPlantation();
          const updatedAt = new Date(updateData.updatedAt.toMillis());

          const updated: Plantation = {
            id,
            name: input.name ?? cached?.name ?? '',
            boundaryPoints: input.boundaryPoints ?? cached?.boundaryPoints ?? [],
            baseKc: input.baseKc ?? cached?.baseKc ?? 0,
            maxHeight: input.maxHeight ?? cached?.maxHeight ?? 0,
            minMoisture: input.minMoisture ?? cached?.minMoisture ?? 0,
            maxMoisture: input.maxMoisture ?? cached?.maxMoisture ?? 0,
            createdAt: cached?.createdAt ?? new Date(),
            updatedAt,
          };

          this.plantationsCache.update((plantations) =>
            plantations.map((p) => (p.id === id ? updated : p))
          );

          if (this.currentPlantation()?.id === id) {
            this.currentPlantation.set(updated);
          }

          this.isLoading.set(false);
          return updated;
        }),
        catchError((error) => {
          console.error('Erro ao atualizar plantação:', error);
          this.isLoading.set(false);
          return throwError(() => error);
        })
      );
    } catch (error) {
      this.isLoading.set(false);
      return throwError(() => error);
    }
  }

  /**
   * Deleta uma plantação
   */
  deletePlantation(id: string): Observable<void> {
    this.isLoading.set(true);

    try {
      const plantationsCollection = this.getPlantationsCollection();
      const plantationDoc = doc(plantationsCollection, id);

      return from(deleteDoc(plantationDoc)).pipe(
        tap(() => {
          this.plantationsCache.update((plantations) => plantations.filter((p) => p.id !== id));

          if (this.currentPlantation()?.id === id) {
            this.currentPlantation.set(null);
          }

          this.isLoading.set(false);
        }),
        catchError((error) => {
          console.error('Erro ao deletar plantação:', error);
          this.isLoading.set(false);
          return throwError(() => error);
        })
      );
    } catch (error) {
      this.isLoading.set(false);
      return throwError(() => error);
    }
  }

  /**
   * Define a plantação selecionada atualmente (útil para navegar entre plantações via sidebar)
   */
  setSelectedPlantation(plantation: Plantation | null): void {
    this.currentPlantation.set(plantation);
  }

  /**
   * Limpa o cache local de plantações e a seleção atual
   */
  clearCache(): void {
    this.plantationsCache.set([]);
    this.currentPlantation.set(null);
  }
}
