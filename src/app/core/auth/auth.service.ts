import { Injectable, computed, inject, signal } from '@angular/core';
import { FirebaseError } from '@angular/fire/app';
import {
  Auth,
  EmailAuthProvider,
  GoogleAuthProvider,
  OAuthCredential,
  User as FirebaseUser,
  authState,
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  deleteUser,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  setPersistence,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from '@angular/fire/auth';
import { Firestore, Timestamp, doc, getDoc, setDoc, updateDoc } from '@angular/fire/firestore';
import { Storage, deleteObject, getDownloadURL, ref, uploadBytes } from '@angular/fire/storage';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';
import { User, SignInData, SignUpData } from '../models/user.model';

// Os 2 responsáveis pelo TCC -- mesma lista fixa usada em firestore.rules
// (isAdmin()). Só controla UI aqui; a permissão real é sempre checada no
// servidor pelas regras do Firestore/Cloud Functions.
export const ADMIN_EMAILS = ['alvarogedioneribeiromoraes@gmail.com', 'peresbruno6@gmail.com'];

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly auth = inject(Auth);
  private readonly firestore = inject(Firestore);
  private readonly storage = inject(Storage);
  private readonly googleProvider = new GoogleAuthProvider();
  private pendingGoogleCredential: OAuthCredential | null = null;

  currentUser$ = authState(this.auth);
  isAuthenticated = signal(false);
  currentUserData = signal<User | null>(null);
  readonly isAdmin = computed(() => ADMIN_EMAILS.includes(this.currentUserData()?.email ?? ''));

  constructor() {
    this.googleProvider.setCustomParameters({ prompt: 'select_account' });

    this.currentUser$
      .pipe(
        switchMap((firebaseUser) => {
          this.isAuthenticated.set(!!firebaseUser);
          if (!firebaseUser) {
            this.currentUserData.set(null);
            return of(null);
          }
          return this.getUserData(firebaseUser.uid);
        })
      )
      .subscribe((userData) => {
        this.currentUserData.set(userData);
      });
  }

  signUp(data: SignUpData): Observable<User> {
    return from(createUserWithEmailAndPassword(this.auth, data.email, data.password)).pipe(
      switchMap((authResult) =>
        this.uploadAvatarAndCreateUserDoc(authResult.user.uid, data).pipe(
          catchError((error) =>
            from(this.rollbackFailedSignUp(authResult.user.uid)).pipe(
              catchError((rollbackError) => {
                console.error('Erro ao reverter cadastro parcial:', rollbackError);
                return of(undefined);
              }),
              switchMap(() => throwError(() => error))
            )
          )
        )
      ),
      catchError((error) => {
        console.error('Erro ao cadastrar:', error);
        return throwError(() => error);
      })
    );
  }

  signIn(data: SignInData): Observable<User | null> {
    return from(this.setAuthPersistence(data.remember ?? false)).pipe(
      switchMap(() => from(signInWithEmailAndPassword(this.auth, data.email, data.password))),
      switchMap((authResult) => this.getUserData(authResult.user.uid)),
      catchError((error) => {
        console.error('Erro ao entrar:', error);
        throw error;
      })
    );
  }

  signInWithGoogle(remember = false): Observable<User | null> {
    return from(this.setAuthPersistence(remember)).pipe(
      switchMap(() => from(signInWithPopup(this.auth, this.googleProvider))),
      switchMap((authResult) => this.ensureGoogleUserDocument(authResult.user)),
      catchError((error) =>
        this.handleGoogleSignInError(error).pipe(
          catchError((mappedError) => {
            console.error('Erro ao entrar com Google:', error);
            throw mappedError;
          })
        )
      )
    );
  }

  linkGoogleAccount(email: string, password: string, remember = false): Observable<User | null> {
    const pendingCredential = this.pendingGoogleCredential;

    if (!pendingCredential) {
      return throwError(() => ({ code: 'auth/no-pending-google-link' }));
    }

    return from(this.setAuthPersistence(remember)).pipe(
      switchMap(() => from(signInWithEmailAndPassword(this.auth, email, password))),
      switchMap((authResult) =>
        from(linkWithCredential(authResult.user, pendingCredential)).pipe(
          switchMap(() => this.getUserData(authResult.user.uid))
        )
      ),
      tap(() => {
        this.pendingGoogleCredential = null;
      }),
      catchError((error) => {
        console.error('Erro ao vincular conta Google:', error);
        throw error;
      })
    );
  }

  signOut(): Observable<void> {
    return from(signOut(this.auth)).pipe(
      tap(() => {
        this.isAuthenticated.set(false);
        this.currentUserData.set(null);
      }),
      catchError((error) => {
        console.error('Erro ao sair:', error);
        throw error;
      })
    );
  }

  resetPassword(email: string): Observable<void> {
    return from(sendPasswordResetEmail(this.auth, email.trim())).pipe(
      catchError((error) => {
        console.error('Erro ao enviar e-mail de redefinição de senha:', error);
        throw error;
      })
    );
  }

  updateUserProfile(uid: string, firstName: string, lastName: string, avatarFile?: File): Observable<void> {
    let updatePromise: Promise<void>;

    if (avatarFile) {
      const avatarRef = ref(this.storage, `users/${uid}`);
      updatePromise = uploadBytes(avatarRef, avatarFile)
        .then(() => getDownloadURL(avatarRef))
        .then((url) =>
          updateDoc(doc(this.firestore, 'users', uid), {
            firstName,
            lastName,
            avatarUrl: url,
            updatedAt: Timestamp.now(),
          })
        );
    } else {
      updatePromise = updateDoc(doc(this.firestore, 'users', uid), {
        firstName,
        lastName,
        updatedAt: Timestamp.now(),
      });
    }

    return from(updatePromise).pipe(
      // Recarrega os dados para a barra de cima mostrar o nome e a foto novos na hora.
      switchMap(() => this.getUserData(uid)),
      tap((userData) => {
        if (userData) this.currentUserData.set(userData);
      }),
      map(() => undefined),
      catchError((error) => {
        console.error('Erro ao atualizar perfil:', error);
        throw error;
      })
    );
  }

  private async rollbackFailedSignUp(uid: string): Promise<void> {
    const avatarRef = ref(this.storage, `users/${uid}`);

    try {
      await deleteObject(avatarRef);
    } catch (error) {
      const storageError = error as { code?: string };
      if (storageError.code !== 'storage/object-not-found') {
        console.warn('Falha ao remover avatar durante rollback:', error);
      }
    }

    const currentUser = this.auth.currentUser;
    if (currentUser && currentUser.uid === uid) {
      await deleteUser(currentUser);
    }
  }

  private uploadAvatarAndCreateUserDoc(uid: string, data: SignUpData): Observable<User> {
    if (data.avatar) {
      const avatarRef = ref(this.storage, `users/${uid}`);
      return from(uploadBytes(avatarRef, data.avatar)).pipe(
        switchMap(() => getDownloadURL(avatarRef)),
        switchMap((url) => this.createUserDocument(uid, data, url))
      );
    }

    return this.createUserDocument(uid, data, '');
  }

  private createUserDocument(uid: string, data: SignUpData, avatarUrl: string): Observable<User> {
    const now = Timestamp.now();
    const userData: User = {
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      avatarUrl,
      createdAt: now.toDate(),
      updatedAt: now.toDate(),
    };
    const userDocumentData = {
      email: userData.email,
      firstName: userData.firstName,
      lastName: userData.lastName,
      avatarUrl: userData.avatarUrl,
      createdAt: now,
      updatedAt: now,
    };

    return from(setDoc(doc(this.firestore, 'users', uid), userDocumentData)).pipe(
      map(() => userData),
      catchError((error) => {
        console.error('Erro ao criar documento do usuário:', error);
        return throwError(() => error);
      })
    );
  }

  private getUserData(uid: string): Observable<User | null> {
    return from(getDoc(doc(this.firestore, 'users', uid))).pipe(
      map((docSnapshot) => {
        if (!docSnapshot.exists()) {
          return null;
        }

        const data = docSnapshot.data() as Omit<User, 'createdAt' | 'updatedAt'> & {
          createdAt: Timestamp;
          updatedAt: Timestamp;
        };

        return {
          ...data,
          createdAt: data.createdAt?.toDate() ?? new Date(),
          updatedAt: data.updatedAt?.toDate() ?? new Date(),
        } as User;
      }),
      catchError((error) => {
        console.error('Erro ao buscar dados do usuário:', error);
        return of(null);
      })
    );
  }

  private setAuthPersistence(remember: boolean): Promise<void> {
    return setPersistence(
      this.auth,
      remember ? browserLocalPersistence : browserSessionPersistence
    );
  }

  private ensureGoogleUserDocument(firebaseUser: FirebaseUser): Observable<User | null> {
    const userRef = doc(this.firestore, 'users', firebaseUser.uid);
    const email = firebaseUser.email?.trim();

    if (!email) {
      return throwError(() => ({ code: 'auth/missing-email' }));
    }

    return from(getDoc(userRef)).pipe(
      switchMap((docSnapshot) => {
        if (docSnapshot.exists()) {
          return this.getUserData(firebaseUser.uid);
        }

        const names = this.extractUserNames(firebaseUser.displayName);
        const now = Timestamp.now();
        const userDocumentData = {
          email,
          firstName: names.firstName,
          lastName: names.lastName,
          avatarUrl: this.normalizeAvatarUrl(firebaseUser.photoURL),
          createdAt: now,
          updatedAt: now,
        };

        return from(setDoc(userRef, userDocumentData)).pipe(
          switchMap(() => this.getUserData(firebaseUser.uid))
        );
      }),
      catchError((error) => {
        console.error('Erro ao garantir documento do usuário Google:', error);
        return throwError(() => error);
      })
    );
  }

  private handleGoogleSignInError(error: unknown): Observable<never> {
    const authError = error as {
      code?: string;
      customData?: { email?: string };
    };

    if (authError.code !== 'auth/account-exists-with-different-credential') {
      return throwError(() => error);
    }

    const email = authError.customData?.email?.trim();
    const pendingCredential = GoogleAuthProvider.credentialFromError(error as FirebaseError);

    if (!email || !pendingCredential) {
      return throwError(() => error);
    }

    this.pendingGoogleCredential = pendingCredential;

    return from(fetchSignInMethodsForEmail(this.auth, email)).pipe(
      switchMap((signInMethods) =>
        throwError(() => ({
          ...authError,
          email,
          signInMethods,
          providerLabel: this.describeSignInMethods(signInMethods),
          requiresPasswordLink: signInMethods.includes(EmailAuthProvider.EMAIL_PASSWORD_SIGN_IN_METHOD),
        }))
      )
    );
  }

  private extractUserNames(displayName: string | null): { firstName: string; lastName: string } {
    if (!displayName?.trim()) {
      return {
        firstName: 'Usuário',
        lastName: 'Google',
      };
    }

    const [firstName, ...remainingNames] = displayName.trim().split(/\s+/);

    return {
      firstName: this.truncateName(firstName),
      lastName: this.truncateName(remainingNames.join(' ') || 'Google'),
    };
  }

  private truncateName(value: string): string {
    return value.trim().slice(0, 80) || 'Google';
  }

  private normalizeAvatarUrl(value: string | null): string {
    return value?.startsWith('https://') ? value : '';
  }

  private describeSignInMethods(signInMethods: string[]): string {
    const labels = signInMethods.map((method) => {
      switch (method) {
        case EmailAuthProvider.EMAIL_PASSWORD_SIGN_IN_METHOD:
          return 'senha';
        case GoogleAuthProvider.GOOGLE_SIGN_IN_METHOD:
          return 'Google';
        default:
          return method;
      }
    });

    return labels.join(', ');
  }
}
