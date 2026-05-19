import { Routes } from '@angular/router';

export const OVERVIEW_ROUTES: Routes = [
	{
		path: '',
		loadComponent: () =>
			import('./pages/overview/overview.page').then((module) => module.PlantationOverviewPage),
	},
];
