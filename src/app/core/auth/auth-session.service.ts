import { Injectable, inject, signal } from '@angular/core';
import { Auth, authState, browserLocalPersistence, browserSessionPersistence, setPersistence, signOut } from '@angular/fire/auth';
import { Observable, from } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable({
  providedIn: 'root',
})
export class AuthSessionService {
  private readonly auth = inject(Auth);

  readonly currentUser$ = authState(this.auth);
  readonly isAuthenticated = signal(false);

  constructor() {
    this.currentUser$.subscribe((firebaseUser) => {
      this.isAuthenticated.set(!!firebaseUser);
    });
  }

  setPersistence(remember: boolean): Promise<void> {
    return setPersistence(
      this.auth,
      remember ? browserLocalPersistence : browserSessionPersistence
    );
  }

  signOut(): Observable<void> {
    return from(signOut(this.auth)).pipe(
      tap(() => {
        this.isAuthenticated.set(false);
      })
    );
  }
}