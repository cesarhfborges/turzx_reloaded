import { fixed } from '../../shared/pynum.ts';
import { readTheme } from '../../shared/theme.ts';
import type { AppModule } from '../core/context.ts';
import type { GeoPlace } from '../../shared/types.ts';
import { readThemeText } from './themes.ts';

const DEG: Record<string, string> = { metric: '°C', imperial: '°F', standard: '°K' };
let timer: NodeJS.Timeout | undefined;

export const weatherModule: AppModule = {
  id: 'weather',
  setup(ctx) {
    let last = 0, stamp = '', wanted = false;
    /** O intervalo pedido pela tela, nunca menos de 5 minutos (~300 consultas por dia, abaixo do limite gratuito de 1000). */
    const every = (): number => {
      try { return Math.max(300, Number(readTheme(readThemeText(ctx.resDir(), ctx.config.get().config.THEME)).data?.STATS?.WEATHER?.INTERVAL) || 0); } catch { return 300; }
    };
    const update = async () => {
      const c = ctx.config.get().config;
      const now = JSON.stringify([c.WEATHER_API_KEY, c.WEATHER_LATITUDE, c.WEATHER_LONGITUDE, c.WEATHER_UNITS, c.WEATHER_LANGUAGE]);
      if (!wanted || (now === stamp && Date.now() - last < every() * 1000)) return;
      stamp = now;
      last = Date.now();
      const say = (desc: string) => ctx.bus.emit('sensors:publish', { 'WEATHER.WEATHER_DESCRIPTION': desc });
      if (!c.WEATHER_API_KEY) { say('Sem chave do OpenWeatherMap'); return; }
      const q = new URLSearchParams({
        lat: String(c.WEATHER_LATITUDE), lon: String(c.WEATHER_LONGITUDE), exclude: 'minutely,hourly,daily,alerts',
        appid: c.WEATHER_API_KEY, units: c.WEATHER_UNITS, lang: c.WEATHER_LANGUAGE,
      });
      try {
        const r = await fetch(`https://api.openweathermap.org/data/3.0/onecall?${q}`, { signal: AbortSignal.timeout(10_000) });
        const d: any = await r.json();
        if (!r.ok) { say(d.message ?? `Erro ${r.status}`); return; }
        const w = d.current, t = new Date(), deg = DEG[c.WEATHER_UNITS] ?? '°?';
        const two = (n: number) => String(n).padStart(2, '0');
        const desc: string = w.weather[0].description;
        // O mesmo valor em Celsius deixa cada item escolher a própria unidade sem consultar de novo.
        const celsius = (v: number) => (c.WEATHER_UNITS === 'imperial' ? (v - 32) / 1.8 : c.WEATHER_UNITS === 'metric' ? v : v - 273.15);
        ctx.bus.emit('sensors:publish', {
          'WEATHER.TEMPERATURE#celsius': celsius(w.temp), 'WEATHER.TEMPERATURE_FELT#celsius': celsius(w.feels_like),
          'WEATHER.TEMPERATURE#suffix': deg, 'WEATHER.TEMPERATURE_FELT#suffix': deg, 'WEATHER.HUMIDITY#suffix': '%',
          'WEATHER.TEMPERATURE': `${fixed(w.temp, 1)}${deg}`, 'WEATHER.TEMPERATURE_FELT': `(${fixed(w.feels_like, 1)}${deg})`,
          'WEATHER.HUMIDITY': `${fixed(w.humidity, 0)}%`, 'WEATHER.UPDATE_TIME': `@${two(t.getHours())}:${two(t.getMinutes())}`,
          'WEATHER.WEATHER_DESCRIPTION': desc.charAt(0).toUpperCase() + desc.slice(1).toLowerCase(),
        });
      } catch { say('Erro ao consultar o clima'); }
    };
    ctx.bus.on('sensors:need', (ids: string[]) => { wanted = ids.some((i) => i.startsWith('WEATHER.')); void update(); });
    timer = setInterval(() => void update(), 10_000);

    ctx.handle('weather:search', async (city, key, lang) => {
      if (!key || !city) throw new Error('Preencha a chave e o nome da cidade.');
      const q = new URLSearchParams({ appid: key, lang, q: city, limit: '10' });
      const r = await fetch(`https://api.openweathermap.org/geo/1.0/direct?${q}`, { signal: AbortSignal.timeout(5000) });
      if (r.status === 401) throw new Error('A chave do OpenWeatherMap não é válida.');
      if (!r.ok) throw new Error(`O serviço respondeu com erro ${r.status}.`);
      const country = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
      return ((await r.json()) as any[]).map((e): GeoPlace => ({ name: [e.name, e.state, country.of(e.country)].filter(Boolean).join(', '), lat: e.lat, lon: e.lon }));
    });
  },
  dispose() { clearInterval(timer); },
};
