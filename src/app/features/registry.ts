import { inject } from '@angular/core';
import type { Routes } from '@angular/router';
import { Unsaved } from '../core/unsaved';

/**
 * Páginas do app. O caminho é um só: Painel (o que está no ar) e Grupos > grupo > tela.
 * Para criar uma página: acrescente uma linha. Com `menu`, ela ganha item no topo.
 */
export interface Feature { path: string; label: string; icon?: string; menu?: boolean; load: Routes[number]['loadComponent'] }

export const FEATURES: Feature[] = [
  { path: 'painel', label: 'Painel', icon: 'pi-play-circle', menu: true, load: () => import('./dashboard/dashboard').then((m) => m.Dashboard) },
  { path: 'grupos', label: 'Grupos', icon: 'pi-th-large', menu: true, load: () => import('./groups/group-list').then((m) => m.GroupList) },
  { path: 'temas', label: 'Temas', icon: 'pi-palette', menu: true, load: () => import('./themes/theme-library').then((m) => m.ThemeLibrary) },
  { path: 'multimidia', label: 'Multimídia', icon: 'pi-headphones', menu: true, load: () => import('./multimedia/multimedia-page').then((m) => m.MultimediaPage) },
  { path: 'sensores', label: 'Sensores', icon: 'pi-wave-pulse', menu: true, load: () => import('./sensors/sensors-page').then((m) => m.SensorsPage) },
  { path: 'temas/:theme', label: 'Editor', load: () => import('./editor/editor').then((m) => m.Editor) },
  { path: 'grupos/:id', label: 'Telas do grupo', load: () => import('./groups/group-detail').then((m) => m.GroupDetail) },
  { path: 'grupos/:id/tela/:theme', label: 'Editor', load: () => import('./editor/editor').then((m) => m.Editor) },
  { path: 'configuracoes', label: 'Configurações', load: () => import('./settings/settings-page').then((m) => m.SettingsPage) },
];
export const ROUTES: Routes = [...FEATURES.map((f) => ({ path: f.path, loadComponent: f.load, title: `${f.label} · TURZX Studio`, canDeactivate: [() => inject(Unsaved).settle()] })), { path: '**', redirectTo: 'painel' }];
