import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';
import { adminGuard } from './core/auth/admin.guard';
import { guestGuard } from './core/auth/guest.guard';

export const routes: Routes = [
	{
		path: '',
		pathMatch: 'full',
		redirectTo: 'dashboard',
	},
	{
		path: 'sign-in',
		canActivate: [guestGuard],
		loadComponent: () => import('./features/auth/sign-in/sign-in.page').then((module) => module.SignInPage),
	},
	{
		path: 'sign-up',
		canActivate: [guestGuard],
		loadComponent: () => import('./features/auth/sign-up/sign-up.page').then((module) => module.SignUpPage),
	},
	{
		path: 'dashboard',
		canActivate: [authGuard],
		loadComponent: () => import('./features/dashboard/dashboard.page').then((module) => module.DashboardPage),
	},
	{
		path: 'profile',
		canActivate: [authGuard],
		loadComponent: () => import('./features/profile/profile.page').then((module) => module.ProfilePage),
	},
	{
		path: 'plantations',
		canActivate: [authGuard],
		loadChildren: () =>
			import('./features/plantations/plantations.routes').then((module) => module.PLANTATIONS_ROUTES),
	},
	{
		path: 'history',
		canActivate: [authGuard],
		loadComponent: () => import('./features/history/pages/history/history.page').then((m) => m.HistoryPage),
	},
	{
		path: 'trash',
		canActivate: [authGuard],
		loadComponent: () => import('./features/trash/trash.page').then((m) => m.TrashPage),
	},
	{
		path: 'settings',
		canActivate: [authGuard],
		loadComponent: () => import('./features/settings/settings.page').then((m) => m.SettingsPage),
	},
	{
		path: 'admin',
		canActivate: [authGuard, adminGuard],
		loadComponent: () => import('./features/admin/admin.page').then((m) => m.AdminPage),
	},
	{
		path: 'map',
		pathMatch: 'full',
		redirectTo: 'plantations',
	},
	{
		path: '**',
		redirectTo: 'sign-in',
	},
];
