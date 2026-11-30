import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch } from '@angular/common/http';

import { routes } from './app.routes';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getAuth, provideAuth } from '@angular/fire/auth';
import { getFirestore, provideFirestore } from '@angular/fire/firestore';
import { getStorage, provideStorage } from '@angular/fire/storage';
import { getFunctions, provideFunctions } from '@angular/fire/functions';
import { Chart, registerables } from 'chart.js';

// registra os controllers/elementos/escalas do Chart.js. A versão instalada
// do ng2-charts (5.0.4, baseada em NgModule) não faz isso sozinha — sem essa
// linha, todo gráfico (inclusive os de histórico já existentes) quebra em
// runtime com "arc is not a registered element" e afins.
Chart.register(...registerables);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideHttpClient(withFetch()),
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
    // mesma região das Cloud Functions (agroflowAssistant, moistureForecast, etc.)
    provideFunctions(() => getFunctions(undefined, 'southamerica-east1')),
  ],
};
