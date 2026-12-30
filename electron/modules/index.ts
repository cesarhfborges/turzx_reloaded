import type { AppModule } from '../core/context.ts';
import { customSensorsModule } from './custom-sensors.ts';
import { displayModule } from './display.ts';
import { hwlibsModule } from './hwlibs.ts';
import { logsModule } from './logs.ts';
import { marketModule } from './market.ts';
import { mediaModule } from './media.ts';
import { multimediaModule } from './multimedia.ts';
import { sensorsModule } from './sensors.ts';
import { startupModule } from './startup.ts';
import { systemModule } from './system.ts';
import { themeShareModule } from './theme-share.ts';
import { themesModule } from './themes.ts';
import { updatesModule } from './updates.ts';
import { weatherModule } from './weather.ts';

/** Recursos do app. Um recurso novo entra aqui e mais nada precisa mudar. A ordem importa: sensores antes das fontes. */
export const MODULES: AppModule[] = [
  logsModule, systemModule, startupModule, themesModule, themeShareModule, mediaModule, sensorsModule, customSensorsModule, marketModule, weatherModule, multimediaModule, hwlibsModule, displayModule, updatesModule,
];
