import { Routes } from '@angular/router';
import { PlantationsLayoutComponent } from './components/plantations-layout/plantations-layout.component';

export const PLANTATIONS_ROUTES: Routes = [
  {
    path: '',
    component: PlantationsLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'list',
      },
      {
        path: 'list',
        loadComponent: () => import('./pages/list/list.page').then((module) => module.PlantationsListPage),
      },
      {
        path: 'create',
        loadComponent: () => import('./pages/create/create.page').then((module) => module.PlantationsCreatePage),
      },
      {
        path: ':plantationId/edit',
        loadComponent: () => import('./pages/edit/edit.page').then((module) => module.PlantationsEditPage),
      },
      {
        path: ':plantationId/irrigations',
        loadComponent: () =>
          import('./features/irrigations/pages/list/irrigation-list.page').then(
            (module) => module.IrrigationListPage
          ),
      },
      {
        path: ':plantationId/irrigations/create',
        loadComponent: () =>
          import('./features/irrigations/pages/create/irrigation-create.page').then(
            (module) => module.IrrigationCreatePage
          ),
      },
      {
        path: ':plantationId/irrigations/edit/:irrigationId',
        loadComponent: () =>
          import('./features/irrigations/pages/edit/irrigation-edit.page').then(
            (module) => module.IrrigationEditPage
          ),
      },
      {
        path: ':plantationId/irrigation-control',
        loadComponent: () =>
          import('./features/irrigation-control/pages/irrigation-control.page').then(
            (module) => module.IrrigationControlPage
          ),
      },
      {
        path: 'irrigation-control',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/irrigation-control/pages/irrigation-entry/irrigation-entry.page').then(
            (module) => module.IrrigationEntryPage
          ),
      },
      {
        path: 'sensors',
        loadChildren: () =>
          import('./features/sensors/sensors.routes').then((module) => module.SENSORS_ROUTES),
      },
      {
        path: 'readers',
        loadChildren: () =>
          import('./features/readers/readers.routes').then((module) => module.READERS_ROUTES),
      },
      {
        path: ':plantationId/overview',
        loadChildren: () =>
          import('./features/overview/overview.routes').then((module) => module.OVERVIEW_ROUTES),
      },
      {
        path: 'edit/:id',
        pathMatch: 'full',
        redirectTo: ':id/edit',
      },
      {
        path: 'irrigations/:plantationId',
        pathMatch: 'full',
        redirectTo: ':plantationId/irrigations',
      },
      {
        path: 'irrigations/:plantationId/create',
        pathMatch: 'full',
        redirectTo: ':plantationId/irrigations/create',
      },
      {
        path: 'irrigations/:plantationId/edit/:irrigationId',
        pathMatch: 'full',
        redirectTo: ':plantationId/irrigations/edit/:irrigationId',
      },
      {
        path: 'overview/:plantationId',
        pathMatch: 'full',
        redirectTo: ':plantationId/overview',
      },
    ],
  },
];