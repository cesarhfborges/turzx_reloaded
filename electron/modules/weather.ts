import { fixed } from '../../shared/pynum.ts';
import type { ConfigData, SensorSnapshot } from '../../shared/types.ts';
import { isSamplePlace, providerOf, weatherMinutes } from '../../shared/weather.ts';
import type { AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { SOURCES, WeatherError, type WeatherNow } from './weather-providers.ts';

type Config = ConfigData['config'];
const DEG: Record<string, string> = { metric: '°C', imperial: '°F', standard: '°K' };
const degOf = (c: Config) => DEG[c.WEATHER_UNITS] ?? '°?';
const EMPTY: SensorSnapshot = { 'WEATHER.TEMPERATURE': null, 'WEATHER.TEMPERATURE_FELT': null, 'WEATHER.HUMIDITY': null, 'WEATHER.UPDATE_TIME': null };
let timer: NodeJS.Timeout | undefined;

export function weatherSnapshot(c: Config, w: WeatherNow, t = new Date()): SensorSnapshot {
  const deg = degOf(c), two = (n: number) => String(n).padStart(2, '0');
  // O mesmo valor em Celsius deixa cada item escolher a própria unidade sem consultar de novo.
  const celsius = (v: number) => (c.WEATHER_UNITS === 'imperial' ? (v - 32) / 1.8 : c.WEATHER_UNITS === 'standard' ? v - 273.15 : v);
  return {
    'WEATHER.TEMPERATURE#celsius': celsius(w.temp), 'WEATHER.TEMPERATURE_FELT#celsius': celsius(w.felt),
    'WEATHER.TEMPERATURE#suffix': deg, 'WEATHER.TEMPERATURE_FELT#suffix': deg, 'WEATHER.HUMIDITY#suffix': '%',
    'WEATHER.TEMPERATURE': `${fixed(w.temp, 1)}${deg}`, 'WEATHER.TEMPERATURE_FELT': `(${fixed(w.felt, 1)}${deg})`,
    'WEATHER.HUMIDITY': `${fixed(w.humidity, 0)}%`, 'WEATHER.UPDATE_TIME': `@${two(t.getHours())}:${two(t.getMinutes())}`,
    'WEATHER.WEATHER_DESCRIPTION': w.text,
  };
}
const reason = (e: unknown): string => (e instanceof WeatherError ? e.message : 'Erro ao consultar o clima');

export const weatherModule: AppModule = {
  id: 'weather',
  setup(ctx) {
    let at = 0, wait = 0, stamp = '', wanted = false, filled = false;
    const update = async () => {
      const c = ctx.config.get().config, p = providerOf(c);
      const now = JSON.stringify([p.id, p.needsKey && c.WEATHER_API_KEY, c.WEATHER_LATITUDE, c.WEATHER_LONGITUDE, c.WEATHER_UNITS, c.WEATHER_LANGUAGE]);
      if (!wanted || (now === stamp && Date.now() - at < (wait || weatherMinutes(c.WEATHER_MINUTES) * 60_000))) return;
      const changed = now !== stamp;
      stamp = now;
      at = Date.now();
      wait = 0;
      const say = (text: string) => ctx.bus.emit('sensors:publish', { ...(changed && filled ? EMPTY : {}), 'WEATHER.WEATHER_DESCRIPTION': text });
      // Melhor pedir a cidade do que mostrar o tempo de um lugar que ninguém escolheu.
      if (!p.needsKey && isSamplePlace(c)) { say('Escolha a cidade do clima'); return; }
      try {
        const w = await SOURCES[p.id].now(c);
        if (stamp === now) { filled = true; log.info('Clima', `Clima atualizado (${p.name.split(' (')[0]})`); ctx.bus.emit('sensors:publish', weatherSnapshot(c, w)); }
      } catch (e) {
        if (stamp !== now) return;
        // Falha passageira não deixa a tela parada até a próxima hora marcada.
        if (!(p.needsKey && !c.WEATHER_API_KEY)) wait = 5 * 60_000;
        log.warn('Clima', reason(e), e instanceof WeatherError ? '' : String((e as Error)?.stack ?? e));
        say(reason(e));
      }
    };
    ctx.bus.on('sensors:need', (ids: string[]) => { wanted = ids.some((i) => i.startsWith('WEATHER.')); void update(); });
    ctx.bus.on('config:changed', () => void update());
    timer = setInterval(() => void update(), 10_000);

    ctx.handle('weather:search', async (city, config) => {
      if (city.trim().length < 2) throw new Error('Digite o nome da cidade.');
      return SOURCES[providerOf(config).id].search(city.trim(), config.WEATHER_API_KEY);
    });
    ctx.handle('weather:now', async (config) => {
      const w = await SOURCES[providerOf(config).id].now(config), deg = degOf(config), n = (v: number) => `${fixed(v, 1).replace('.', ',')}${deg}`;
      return `${n(w.temp)}, sensação de ${n(w.felt)}, umidade de ${fixed(w.humidity, 0)}%${w.text ? `. ${w.text}` : ''}`;
    });
  },
  dispose() { clearInterval(timer); },
};
