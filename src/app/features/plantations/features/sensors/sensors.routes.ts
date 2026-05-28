import { Routes } from '@angular/router';

export const SENSORS_ROUTES: Routes = [
    {
        path: '',
        loadComponent: () => import('./pages/sensor-list/sensor-list.page').then((m) => m.SensorListPage),
    },
    {
        path: 'create',
        loadComponent: () => import('./pages/sensor-form/sensor-form.page').then((m) => m.SensorFormPage),
    },
    {
        path: ':sensorId/edit',
        loadComponent: () => import('./pages/sensor-form/sensor-form.page').then((m) => m.SensorFormPage),
    },
];