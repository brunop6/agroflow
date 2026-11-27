import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
  query,
  where,
  getDocs,
  updateDoc,
  doc,
} from '@angular/fire/firestore';
import { Observable, from, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { CreateHistoryRecordInput } from '../../../models/history.model';

@Injectable({
  providedIn: 'root',
})
export class PlantationHistoryService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  saveIrrigationExecution(input: CreateHistoryRecordInput): Observable<string> {
    const uid = this.auth.currentUser?.uid;
    if (!uid) {
      return throwError(() => new Error('Usuario nao autenticado.'));
    }

    return from(this.findTodayRecordId(uid, input.plantationId, input.date)).pipe(
      switchMap((existingDocId) => {
        const historyCollection = collection(this.firestore, 'users', uid, 'history');
        const now = Timestamp.now();

        if (existingDocId) {
          // Registro do dia já existe: só os dados mudam (uid, lavoura e data são imutáveis nas regras)
          const docRef = doc(this.firestore, 'users', uid, 'history', existingDocId);
          return from(updateDoc(docRef, { data: input.data, updatedAt: now })).pipe(map(() => existingDocId));
        } else {
          return from(
            addDoc(historyCollection, {
              uid,
              plantationId: input.plantationId,
              date: Timestamp.fromDate(input.date),
              data: input.data,
              createdAt: now,
              updatedAt: now,
            })
          ).pipe(map((docRef) => docRef.id));
        }
      }),
      catchError((error) => {
        console.error('Erro ao salvar historico de irrigação:', error);
        return throwError(() => error);
      })
    );
  }

  private async findTodayRecordId(
    uid: string,
    plantationId: string,
    date: Date
  ): Promise<string | null> {
    try {
      // Calcular início e fim do dia
      const startOfDay = new Date(date);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(date);
      endOfDay.setHours(23, 59, 59, 999);

      const historyCollection = collection(this.firestore, 'users', uid, 'history');
      const q = query(
        historyCollection,
        where('plantationId', '==', plantationId),
        where('date', '>=', Timestamp.fromDate(startOfDay)),
        where('date', '<=', Timestamp.fromDate(endOfDay))
      );

      const snapshot = await getDocs(q);
      return snapshot.empty ? null : snapshot.docs[0].id;
    } catch (error) {
      console.error('Erro ao buscar registro do dia:', error);
      return null;
    }
  }
}
