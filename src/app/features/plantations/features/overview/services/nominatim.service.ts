import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, of } from 'rxjs';
import { LocationSearchResult } from '../../../../../shared/components/map/map.models';

interface NominatimSearchResponse {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  boundingbox: [string, string, string, string];
}

@Injectable({
  providedIn: 'root',
})
export class NominatimService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'https://nominatim.openstreetmap.org/search';

  searchLocations(query: string): Observable<LocationSearchResult[]> {
    const normalizedQuery = query.trim();

    if (normalizedQuery.length < 2) {
      return of([]);
    }

    const params = new HttpParams()
      .set('q', normalizedQuery)
      .set('format', 'jsonv2')
      .set('limit', '5')
      .set('addressdetails', '1')
      .set('accept-language', 'pt-BR');

    return this.http.get<NominatimSearchResponse[]>(this.apiUrl, { params }).pipe(
      map((results) =>
        results.map((result) => ({
          id: result.place_id.toString(),
          displayName: result.display_name,
          lat: Number(result.lat),
          lon: Number(result.lon),
          boundingBox: {
            minLat: Number(result.boundingbox[0]),
            maxLat: Number(result.boundingbox[1]),
            minLon: Number(result.boundingbox[2]),
            maxLon: Number(result.boundingbox[3]),
          },
        }))
      )
    );
  }
}