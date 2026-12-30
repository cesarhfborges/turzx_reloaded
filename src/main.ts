import { inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter, withComponentInputBinding, withHashLocation } from '@angular/router';
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';
import { ConfirmationService, MessageService } from 'primeng/api';
import { providePrimeNG } from 'primeng/config';
import { App } from './app/app';
import { AppState } from './app/core/app-state';
import { ROUTES } from './app/features/registry';

const gray = { 0: '#ffffff', 50: '#fafafa', 100: '#f0f0f0', 200: '#e0e0e0', 300: '#c8c8c8', 400: '#a0a0a0', 500: '#757575', 600: '#5a5a5a', 700: '#3c3c3c', 800: '#2f2f2f', 900: '#232323', 950: '#2a2a2a' };
const Preset = definePreset(Aura, {
  semantic: {
    primary: { 50: '#eef9ff', 100: '#d9f1ff', 200: '#bce7ff', 300: '#8edaff', 400: '#57c8ff', 500: '#2fb0f5', 600: '#1390da', 700: '#0f73b0', 800: '#126091', 900: '#155078', 950: '#0e324f' },
    colorScheme: {
      light: { surface: gray, primary: { color: '#005fb8', contrastColor: '#ffffff', hoverColor: '#0a6cc9', activeColor: '#004f9a' } },
      dark: { surface: gray, primary: { color: '#57c8ff', contrastColor: '#000000', hoverColor: '#7ad4ff', activeColor: '#3fb9f3' } },
    },
  },
});

const loading = document.getElementById('loading');
bootstrapApplication(App, {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(ROUTES, withHashLocation(), withComponentInputBinding()),
    providePrimeNG({
      theme: { preset: Preset, options: { darkModeSelector: 'system' } },
      translation: { accept: 'Sim', reject: 'Cancelar', emptyMessage: 'Nada encontrado', emptyFilterMessage: 'Nada encontrado', aria: { close: 'Fechar' } },
    }),
    MessageService, ConfirmationService,
    provideAppInitializer(() => inject(AppState).load()),
  ],
}).then(async (ref) => {
  // O app só aparece quando a primeira página já está pronta.
  await ref.whenStable();
  loading?.classList.add('done');
  setTimeout(() => loading?.remove(), 220);
}).catch((e) => {
  console.error(e);
  loading?.classList.add('failed');
  loading?.querySelector('p')?.classList.add('copy');
  loading?.querySelector('p')?.replaceChildren(`Não foi possível abrir o app: ${(e as Error)?.message ?? e}`);
});
// Porta de teste: compara o desenho das telas com o do programa original, sem passar pela janela.
Object.assign(globalThis, { turzxPreview: async (theme: string, text: string) => (await import('./app/engine/preview')).renderPreview(theme, text) });
