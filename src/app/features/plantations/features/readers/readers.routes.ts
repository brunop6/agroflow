import { Routes } from '@angular/router';

export const READERS_ROUTES: Routes = [
    {
        path: '',
        loadComponent: () =>
            import('./pages/reader-list/reader-list.page').then((m) => m.ReaderListPage),
    },
    {
        path: 'create',
        loadComponent: () =>
            import('./pages/reader-form/reader-form.page').then((m) => m.ReaderFormPage),
    },
    {
        path: 'history',
        loadComponent: () =>
            import('./pages/reader-history/reader-history.page').then((m) => m.ReaderHistoryPage),
    },
    {
        path: ':readerId/edit',
        loadComponent: () =>
            import('./pages/reader-form/reader-form.page').then((m) => m.ReaderFormPage),
    },
];
