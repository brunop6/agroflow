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
import {
  CreatePlantationIrrigationInput,
  PlantationIrrigation,
  UpdatePlantationIrrigationInput,
} from '../../../models/irrigation.model';

@Injectable({
  providedIn: 'root',
})
export class PlantationIrrigationService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  private readonly irrigationsCache = signal<Record<string, PlantationIrrigation[]>>({});
  private readonly currentIrrigation = signal<PlantationIrrigation | null>(null);

  readonly selectedIrrigation = this.currentIrrigation.asReadonly();
  readonly isLoading = signal(false);

  private getIrrigationsCollection(plantationId: string) {
    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      throw new Error('Usuario nao autenticado. Nao e possivel acessar irrigações.');
    }

    return collection(this.firestore, 'users', userId, 'plantations', plantationId, 'irrigations');
  }

  getCachedIrrigations(plantationId: string): PlantationIrrigation[] {
    return this.irrigationsCache()[plantationId] ?? [];
  }

  loadPlantationIrrigations(plantationId: string): Observable<PlantationIrrigation[]> {
    this.isLoading.set(true);

    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      this.isLoading.set(false);
      return throwError(() => new Error('Usuario nao autenticado'));
    }

    const irrigationsCollection = collection(
      this.firestore,
      'users',
      userId,
      'plantations',
      plantationId,
      'irrigations'
    );

    return from(getDocs(query(irrigationsCollection))).pipe(
      map((snapshot) => {
        const irrigations = snapshot.docs.filter((item) => !item.data()['deletedAt']).map((item) => {
          const data = item.data();
          return {
            id: item.id,
            irrigationType: data['irrigationType'],
            coveragePoints: data['coveragePoints'],
            flowRate: data['flowRate'],
            createdAt: (data['createdAt'] as Timestamp)?.toDate() ?? new Date(),
            updatedAt: (data['updatedAt'] as Timestamp)?.toDate() ?? new Date(),
          } as PlantationIrrigation;
        });

        this.irrigationsCache.update((cache) => ({
          ...cache,
          [plantationId]: irrigations,
        }));

        return irrigations;
      }),
      catchError((error) => {
        console.error('Erro ao carregar irrigações:', error);
        this.irrigationsCache.update((cache) => ({
          ...cache,
          [plantationId]: [],
        }));
        return throwError(() => error);
      }),
      map((irrigations) => {
        this.isLoading.set(false);
        return irrigations;
      })
    );
  }

  getIrrigationById(plantationId: string, irrigationId: string): Observable<PlantationIrrigation | null> {
    const irrigationsCollection = this.getIrrigationsCollection(plantationId);
    const irrigationDoc = doc(irrigationsCollection, irrigationId);

    return from(getDoc(irrigationDoc)).pipe(
      map((snapshot) => {
        if (!snapshot.exists()) {
          return null;
        }

        const data = snapshot.data();
        return {
          id: snapshot.id,
          irrigationType: data['irrigationType'],
          coveragePoints: data['coveragePoints'],
          flowRate: data['flowRate'],
          createdAt: (data['createdAt'] as Timestamp)?.toDate() ?? new Date(),
          updatedAt: (data['updatedAt'] as Timestamp)?.toDate() ?? new Date(),
        } as PlantationIrrigation;
      }),
      tap((irrigation) => {
        if (!irrigation) {
          return;
        }

        this.currentIrrigation.set(irrigation);

        this.irrigationsCache.update((cache) => {
          const current = cache[plantationId] ?? [];
          if (current.some((item) => item.id === irrigation.id)) {
            return cache;
          }

          return {
            ...cache,
            [plantationId]: [...current, irrigation],
          };
        });
      }),
      catchError((error) => {
        console.error('Erro ao obter irrigação:', error);
        return throwError(() => error);
      })
    );
  }

  createIrrigation(
    plantationId: string,
    input: CreatePlantationIrrigationInput
  ): Observable<PlantationIrrigation> {
    this.isLoading.set(true);

    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      this.isLoading.set(false);
      return throwError(() => new Error('Usuario nao autenticado'));
    }

    try {
      const irrigationsCollection = this.getIrrigationsCollection(plantationId);
      const now = Timestamp.now();

      const irrigationData = {
        irrigationType: input.irrigationType,
        coveragePoints: input.coveragePoints,
        flowRate: input.flowRate,
        createdAt: now,
        updatedAt: now,
      };

      return from(addDoc(irrigationsCollection, irrigationData)).pipe(
        map((docRef) => ({
          id: docRef.id,
          ...irrigationData,
          createdAt: now.toDate(),
          updatedAt: now.toDate(),
        } as PlantationIrrigation)),
        tap((created) => {
          this.irrigationsCache.update((cache) => ({
            ...cache,
            [plantationId]: [...(cache[plantationId] ?? []), created],
          }));

          this.currentIrrigation.set(created);
          this.isLoading.set(false);
        }),
        catchError((error) => {
          console.error('Erro ao criar irrigação:', error);
          this.isLoading.set(false);
          return throwError(() => error);
        })
      );
    } catch (error) {
      this.isLoading.set(false);
      return throwError(() => error);
    }
  }

  updateIrrigation(
    plantationId: string,
    irrigationId: string,
    input: UpdatePlantationIrrigationInput
  ): Observable<PlantationIrrigation> {
    this.isLoading.set(true);

    try {
      const irrigationsCollection = this.getIrrigationsCollection(plantationId);
      const irrigationDoc = doc(irrigationsCollection, irrigationId);

      const updateData = {
        ...input,
        updatedAt: Timestamp.now(),
      };

      return from(updateDoc(irrigationDoc, updateData)).pipe(
        map(() => {
          const cached =
            this.getCachedIrrigations(plantationId).find((item) => item.id === irrigationId) ??
            this.currentIrrigation();
          const updatedAt = new Date(updateData.updatedAt.toMillis());

          const updated: PlantationIrrigation = {
            id: irrigationId,
            irrigationType: input.irrigationType ?? cached?.irrigationType ?? 'Bacias em nível',
            coveragePoints: input.coveragePoints ?? cached?.coveragePoints ?? [],
            flowRate: input.flowRate ?? cached?.flowRate ?? 0,
            createdAt: cached?.createdAt ?? new Date(),
            updatedAt,
          };

          this.irrigationsCache.update((cache) => ({
            ...cache,
            [plantationId]: (cache[plantationId] ?? []).map((item) =>
              item.id === irrigationId ? updated : item
            ),
          }));

          if (this.currentIrrigation()?.id === irrigationId) {
            this.currentIrrigation.set(updated);
          }

          this.isLoading.set(false);
          return updated;
        }),
        catchError((error) => {
          console.error('Erro ao atualizar irrigação:', error);
          this.isLoading.set(false);
          return throwError(() => error);
        })
      );
    } catch (error) {
      this.isLoading.set(false);
      return throwError(() => error);
    }
  }

  deleteIrrigation(plantationId: string, irrigationId: string): Observable<void> {
    this.isLoading.set(true);

    try {
      const irrigationsCollection = this.getIrrigationsCollection(plantationId);
      const irrigationDoc = doc(irrigationsCollection, irrigationId);

      return from(deleteDoc(irrigationDoc)).pipe(
        tap(() => {
          this.irrigationsCache.update((cache) => ({
            ...cache,
            [plantationId]: (cache[plantationId] ?? []).filter((item) => item.id !== irrigationId),
          }));

          if (this.currentIrrigation()?.id === irrigationId) {
            this.currentIrrigation.set(null);
          }

          this.isLoading.set(false);
        }),
        catchError((error) => {
          console.error('Erro ao deletar irrigação:', error);
          this.isLoading.set(false);
          return throwError(() => error);
        })
      );
    } catch (error) {
      this.isLoading.set(false);
      return throwError(() => error);
    }
  }
}
