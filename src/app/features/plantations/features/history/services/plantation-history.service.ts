import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';
import {
  Firestore,
  Timestamp,
  addDoc,
  collection,
} from '@angular/fire/firestore';
import { Observable, from, throwError } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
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

    const historyCollection = collection(this.firestore, 'users', uid, 'history');
    const now = Timestamp.now();

    return from(
      addDoc(historyCollection, {
        uid,
        plantationId: input.plantationId,
        date: Timestamp.fromDate(input.date),
        data: input.data,
        createdAt: now,
        updatedAt: now,
      })
    ).pipe(
      map((docRef) => docRef.id),
      catchError((error) => {
        console.error('Erro ao salvar historico de irrigação:', error);
        return throwError(() => error);
      })
    );
  }
}
