export interface MapCoordinate {
  lat: number;
  lon: number;
}

export interface MapBoundingBox {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
}

export interface GridPoint extends MapCoordinate {
  id: string;
}

export interface LocationSearchResult extends MapCoordinate {
  id: string;
  displayName: string;
  boundingBox: MapBoundingBox;
}
