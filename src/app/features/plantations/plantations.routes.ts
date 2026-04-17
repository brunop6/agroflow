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
        path: 'edit/:id',
        loadComponent: () => import('./pages/edit/edit.page').then((module) => module.PlantationsEditPage),
      },
      {
        path: 'irrigations/:plantationId',
        loadComponent: () =>
          import('./features/irrigations/pages/list/irrigation-list.page').then(
            (module) => module.IrrigationListPage
          ),
      },
      {
        path: 'irrigations/:plantationId/create',
        loadComponent: () =>
          import('./features/irrigations/pages/create/irrigation-create.page').then(
            (module) => module.IrrigationCreatePage
          ),
      },
      {
        path: 'irrigations/:plantationId/edit/:irrigationId',
        loadComponent: () =>
          import('./features/irrigations/pages/edit/irrigation-edit.page').then(
            (module) => module.IrrigationEditPage
          ),
      },
      {
        path: 'irrigation-control',
        loadComponent: () =>
          import('./features/irrigation-control/pages/irrigation-control.page').then(
            (module) => module.IrrigationControlPage
          ),
      },
      {
        path: 'sensors',
        loadChildren: () =>
          import('./features/sensors/sensors.routes').then((module) => module.SENSORS_ROUTES),
      },
      {
        path: 'overview',
        loadChildren: () =>
          import('./features/overview/overview.routes').then((module) => module.OVERVIEW_ROUTES),
      },
    ],
  },
];