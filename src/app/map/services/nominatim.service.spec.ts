import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NominatimService } from './nominatim.service';

describe('NominatimService', () => {
  let service: NominatimService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    service = TestBed.inject(NominatimService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should return empty result for short query', () => {
    service.searchLocations('a').subscribe((results) => {
      expect(results).toEqual([]);
    });

    httpMock.expectNone('https://nominatim.openstreetmap.org/search');
  });

  it('should call nominatim with expected query parameters', () => {
    service.searchLocations('Itajuba, MG').subscribe((results) => {
      expect(results.length).toBe(1);
      expect(results[0].displayName).toContain('Itajuba');
      expect(results[0].lat).toBe(-22.4225);
      expect(results[0].lon).toBe(-45.4527);
      expect(results[0].boundingBox.minLat).toBe(-22.5);
      expect(results[0].boundingBox.maxLat).toBe(-22.3);
    });

    const request = httpMock.expectOne((req) =>
      req.url === 'https://nominatim.openstreetmap.org/search' &&
      req.params.get('q') === 'Itajuba, MG' &&
      req.params.get('format') === 'jsonv2' &&
      req.params.get('limit') === '5' &&
      req.params.get('addressdetails') === '1' &&
      req.params.get('accept-language') === 'pt-BR'
    );

    request.flush([
      {
        place_id: 123,
        display_name: 'Itajuba, Minas Gerais, Brasil',
        lat: '-22.4225',
        lon: '-45.4527',
        boundingbox: ['-22.5000', '-22.3000', '-45.6000', '-45.2000'],
      },
    ]);
  });
});
