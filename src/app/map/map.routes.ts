import { Routes } from '@angular/router';
import { MapLayoutComponent } from './pages/map-layout/map-layout.component';

export const MAP_ROUTES: Routes = [
  {
    path: '',
    component: MapLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'list',
      },
      {
        path: 'list',
        loadComponent: () => import('./pages/list/list.page').then((module) => module.MapListPage),
      },
      {
        path: 'create',
        loadComponent: () => import('./pages/create/create.page').then((module) => module.MapCreatePage),
      },
      {
        path: 'edit/:id',
        loadComponent: () => import('./pages/edit/edit.page').then((module) => module.MapEditPage),
      },
      {
        path: 'irrigation/:plantationId',
        loadComponent: () =>
          import('./pages/irrigation/list/irrigation-list.page').then(
            (module) => module.IrrigationListPage
          ),
      },
      {
        path: 'irrigation/:plantationId/create',
        loadComponent: () =>
          import('./pages/irrigation/create/irrigation-create.page').then(
            (module) => module.IrrigationCreatePage
          ),
      },
      {
        path: 'irrigation/:plantationId/edit/:irrigationId',
        loadComponent: () =>
          import('./pages/irrigation/edit/irrigation-edit.page').then(
            (module) => module.IrrigationEditPage
          ),
      },
      {
        path: 'view',
        loadComponent: () => import('./pages/view/map.page').then((module) => module.MapPage),
      },
    ],
  },
];
