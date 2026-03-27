import { Routes } from '@angular/router';

export const MAP_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/view/map.page').then((module) => module.MapPage),
  },
];
