import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
	{
		path: '',
		pathMatch: 'full',
		redirectTo: 'dashboard',
	},
	{
		path: 'sign-in',
		loadComponent: () => import('./auth/sign-in/sign-in.page').then((module) => module.SignInPage),
	},
	{
		path: 'sign-up',
		loadComponent: () => import('./auth/sign-up/sign-up.page').then((module) => module.SignUpPage),
	},
	{
		path: 'dashboard',
		canActivate: [authGuard],
		loadComponent: () => import('./dashboard/dashboard.page').then((module) => module.DashboardPage),
	},
	{
		path: 'profile',
		canActivate: [authGuard],
		loadComponent: () => import('./user/profile/profile.page').then((module) => module.ProfilePage),
	},
	{
		path: 'map',
		canActivate: [authGuard],
		loadChildren: () => import('./map/map.routes').then((module) => module.MAP_ROUTES),
	},
	{
		path: '**',
		redirectTo: 'sign-in',
	},
];
