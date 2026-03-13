import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getAuth, provideAuth } from '@angular/fire/auth';
import { getFirestore, provideFirestore } from '@angular/fire/firestore';
import { getStorage, provideStorage } from '@angular/fire/storage';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideFirebaseApp(() =>
      initializeApp({
        apiKey: "AIzaSyAzr3l46uskagL6RfSqD2CYVGuNT_N5xw8",
        authDomain: "agroflow-c9ffa.firebaseapp.com",
        projectId: "agroflow-c9ffa",
        storageBucket: "agroflow-c9ffa.firebasestorage.app",
        messagingSenderId: "654075553244",
        appId: "1:654075553244:web:9d7111c9d3b375bc8e1b19",
        measurementId: "G-3P78ZRQK7V"
      }),
    ),
    provideAuth(() => getAuth()),
    provideFirestore(() => getFirestore()),
    provideStorage(() => getStorage()),
  ],
};
