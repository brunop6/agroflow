# Templates — Angular por features

Substitua `<feature>`, `<Feature>`, `<FEATURE>`, `<entity>`, `<Entity>` pelos nomes reais.
Os exemplos usam Firestore como fonte de dados; troque por `HttpClient` quando for REST.

## Rotas de topo — `app.routes.ts`

```ts
import { Routes } from '@angular/router';
import { authGuard } from './core/auth/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    // feature com arquivo de rotas
    path: '<feature>',
    canActivate: [authGuard],
    loadChildren: () => import('./features/<feature>/<feature>.routes').then((m) => m.<FEATURE>_ROUTES),
  },
  {
    // feature plana (1 página)
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage),
  },
  { path: '**', redirectTo: 'sign-in' },
];
```

## Rotas da feature (com layout e subfeatures) — `<feature>.routes.ts`

```ts
import { Routes } from '@angular/router';
import { <Feature>LayoutComponent } from './components/<feature>-layout/<feature>-layout.component';

export const <FEATURE>_ROUTES: Routes = [
  {
    path: '',
    component: <Feature>LayoutComponent, // omita se não houver moldura compartilhada
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'list' },
      { path: 'list', loadComponent: () => import('./pages/list/list.page').then((m) => m.<Feature>ListPage) },
      { path: 'create', loadComponent: () => import('./pages/create/create.page').then((m) => m.<Feature>CreatePage) },
      { path: ':<entity>Id/edit', loadComponent: () => import('./pages/edit/edit.page').then((m) => m.<Feature>EditPage) },

      // subfeature com arquivo de rotas próprio
      {
        path: '<sub>',
        loadChildren: () => import('./features/<sub>/<sub>.routes').then((m) => m.<SUB>_ROUTES),
      },
      // subfeature dependente da identidade do pai
      {
        path: ':<entity>Id/<sub2>',
        loadChildren: () => import('./features/<sub2>/<sub2>.routes').then((m) => m.<SUB2>_ROUTES),
      },

      // compatibilidade de URLs antigas sempre no final
      { path: 'edit/:id', pathMatch: 'full', redirectTo: ':id/edit' },
    ],
  },
];
```

## Model — `models/<entity>.model.ts`

```ts
/** Entidade como a aplicação a enxerga (já convertida do formato de armazenamento). */
export interface <Entity> {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Payload de criação: sem id e timestamps (gerados pelo service). */
export type Create<Entity>Input = Omit<<Entity>, 'id' | 'createdAt' | 'updatedAt'>;

/** Payload de atualização parcial. */
export type Update<Entity>Input = Partial<Create<Entity>Input>;

/** Funções puras de domínio podem morar no model. */
export function is<Entity>Valid(e: Create<Entity>Input): boolean {
  return e.name.trim().length > 0;
}
```

## Service — `services/<entity>.service.ts`

```ts
import { Injectable, inject, signal } from '@angular/core';
import { Firestore, addDoc, collection, getDocs } from '@angular/fire/firestore';
import { Auth } from '@angular/fire/auth';
import { Observable, from, map, tap } from 'rxjs';
import { <Entity>, Create<Entity>Input } from '../models/<entity>.model';

@Injectable({ providedIn: 'root' })
export class <Entity>Service {
  private readonly firestore = inject(Firestore);
  private readonly auth = inject(Auth);

  private readonly itemsSignal = signal<<Entity>[]>([]);
  readonly items = this.itemsSignal.asReadonly();
  readonly isLoading = signal(false);

  load(): Observable<<Entity>[]> {
    this.isLoading.set(true);
    return from(getDocs(this.collection())).pipe(
      map((snap) => snap.docs.map((d) => this.toEntity(d.id, d.data()))),
      tap((items) => {
        this.itemsSignal.set(items);
        this.isLoading.set(false);
      })
    );
  }

  create(input: Create<Entity>Input): Observable<string> {
    const now = new Date();
    return from(addDoc(this.collection(), { ...input, createdAt: now, updatedAt: now })).pipe(
      map((ref) => ref.id)
    );
  }

  private collection() {
    const uid = this.auth.currentUser?.uid;
    if (!uid) throw new Error('Usuário não autenticado.');
    return collection(this.firestore, 'users', uid, '<entities>');
  }

  private toEntity(id: string, v: Record<string, any>): <Entity> {
    return { id, name: v['name'] ?? '', createdAt: v['createdAt']?.toDate?.(), updatedAt: v['updatedAt']?.toDate?.() };
  }
}
```

## Página — `pages/list/list.page.ts`

```ts
import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { <Entity>Service } from '../../services/<entity>.service';
import { <Entity>CardComponent } from '../../components/<entity>-card/<entity>-card.component';
import { ToastService } from '../../../../core/ui/toast.service';

@Component({
  selector: 'app-<feature>-list',
  imports: [RouterLink, <Entity>CardComponent],
  templateUrl: './list.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class <Feature>ListPage implements OnInit {
  private readonly service = inject(<Entity>Service);
  private readonly toast = inject(ToastService);

  readonly items = this.service.items;
  readonly search = signal('');
  readonly filtered = computed(() =>
    this.items().filter((i) => i.name.toLowerCase().includes(this.search().toLowerCase()))
  );

  async ngOnInit(): Promise<void> {
    await firstValueFrom(this.service.load()).catch(() => this.toast.erro('Não foi possível carregar.'));
  }
}
```

## Componente da feature — `components/<entity>-card/<entity>-card.component.ts`

```ts
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { <Entity> } from '../../models/<entity>.model';

@Component({
  selector: 'app-<entity>-card',
  templateUrl: './<entity>-card.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class <Entity>CardComponent {
  readonly item = input.required<<Entity>>();
  readonly remove = output<string>();
}
```

## Capacidade em `core` — `core/<capacidade>/index.ts`

```ts
export { <Capacidade>Service } from './<capacidade>.service';
export type { <Capacidade>State, <Capacidade>Payload } from './<capacidade>.interface';
export { <CAPACIDADE>_DEFAULTS } from './<capacidade>.interface';
```

E no barrel geral `core/index.ts`:

```ts
export * from './auth/auth.service';
export * from './auth/auth.guard';
export * from './models/user.model';
export * from './<capacidade>';
```

## Guard funcional — `core/auth/auth.guard.ts`

```ts
import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthSessionService } from './auth-session.service';

export const authGuard: CanActivateFn = async () => {
  const session = inject(AuthSessionService);
  const router = inject(Router);
  return (await session.isAuthenticated()) ? true : router.createUrlTree(['/sign-in']);
};
```

## Componente de `shared` — `shared/components/<comp>/<comp>.component.ts`

```ts
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { <Comp>Point } from './<comp>.models';

/** Agnóstico ao domínio: recebe dados prontos, emite eventos. Não injeta services de features. */
@Component({
  selector: 'app-<comp>',
  templateUrl: './<comp>.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class <Comp>Component {
  readonly points = input<<Comp>Point[]>([]);
  readonly pointClick = output<<Comp>Point>();
}
```
