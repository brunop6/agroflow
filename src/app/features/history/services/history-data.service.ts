import { Injectable, inject } from '@angular/core';
import { Firestore, collection, getDocs, query, where, Timestamp, orderBy } from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';

@Injectable({
  providedIn: 'root',
})
export class HistoryDataService {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  constructor() {}

  /**
   * Fetch history records for the given plantations and date range.
   * Assumes documents under `users/{uid}/history` with fields:
   * - plantationId
   * - createdAt (Firestore Timestamp)
   * - needsGrossMm, needsEffectiveMm, rainfallMm, irrigationType
   */
  async fetchRecordsForPlantations(plantationIds: string[], startIso: string, endIso: string): Promise<any[]> {
    const userId = this.auth.currentUser?.uid;
    if (!userId) {
      throw new Error('User not authenticated');
    }

    if (!plantationIds || plantationIds.length === 0) {
      return [];
    }

    const startTs = Timestamp.fromDate(new Date(startIso));
    const endTs = Timestamp.fromDate(new Date(endIso));

    const historyCol = collection(this.firestore, 'users', userId, 'history');

    // Firestore limits 'in' to 10 elements - guard accordingly
    const chunkSize = 10;
    const results: any[] = [];

    for (let i = 0; i < plantationIds.length; i += chunkSize) {
      const chunk = plantationIds.slice(i, i + chunkSize);
      const q = query(
        historyCol,
        where('plantationId', 'in', chunk),
        where('createdAt', '>=', startTs),
        where('createdAt', '<=', endTs),
        orderBy('createdAt', 'asc')
      );

      const snap = await getDocs(q);
      snap.forEach((d) => results.push({ id: d.id, ...d.data() }));
    }

    return results;
  }
}
