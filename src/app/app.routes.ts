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
		loadComponent: () => import('./core/dashboard/dashboard.page').then((module) => module.DashboardPage),
	},
	{
		path: '**',
		redirectTo: 'sign-in',
	},
];
