import type { ConfigData, GeoPlace } from '../../shared/types.ts';
import { type ProviderId, weatherText } from '../../shared/weather.ts';

type Config = ConfigData['config'];
/** Temperaturas já na unidade escolhida na configuração. */
export interface WeatherNow { temp: number; felt: number; humidity: number; text: string }
interface Source { now(c: Config): Promise<WeatherNow>; search(city: string, key: string): Promise<GeoPlace[]> }
/** Erro com um texto que pode aparecer para a pessoa. */
export class WeatherError extends Error {}

async function ask(url: string, q: Record<string, string>): Promise<{ ok: boolean; status: number; data: any }> {
  let r: Response;
  try { r = await fetch(`${url}?${new URLSearchParams(q)}`, { signal: AbortSignal.timeout(10_000) }); } catch { throw new WeatherError('Clima sem conexão'); }
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
}
const numbers = (n: WeatherNow): WeatherNow => {
  if (![n.temp, n.felt, n.humidity].every(Number.isFinite)) throw new WeatherError('Resposta do clima incompleta');
  return n;
};
const same = (a: unknown, b: string) => String(a ?? '').localeCompare(b, 'pt', { sensitivity: 'base' }) === 0;

const openmeteo: Source = {
  async now(c) {
    const { ok, status, data } = await ask('https://api.open-meteo.com/v1/forecast', {
      latitude: String(c.WEATHER_LATITUDE), longitude: String(c.WEATHER_LONGITUDE), current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code',
      temperature_unit: c.WEATHER_UNITS === 'imperial' ? 'fahrenheit' : 'celsius',
    });
    if (!ok) throw new WeatherError(status === 429 ? 'Limite de consultas do dia atingido' : status === 400 ? 'Localização do clima inválida' : `Erro ${status}`);
    const w = data?.current ?? {}, up = c.WEATHER_UNITS === 'standard' ? 273.15 : 0;
    return numbers({ temp: w.temperature_2m + up, felt: w.apparent_temperature + up, humidity: w.relative_humidity_2m, text: weatherText(w.weather_code, c.WEATHER_LANGUAGE) });
  },
  async search(city) {
    // O idioma muda até o que é encontrado: em inglês, "Lisboa" não traz Portugal. Vale o do app, que também aceita os nomes em inglês.
    // O serviço procura só pelo nome; o que vier depois da vírgula (país ou estado) filtra a lista.
    const [name, ...rest] = city.split(',').map((s) => s.trim()), hint = rest.filter(Boolean);
    const { ok, status, data } = await ask('https://geocoding-api.open-meteo.com/v1/search', { name, count: '20', language: 'pt', format: 'json' });
    if (!ok) throw new Error(`O serviço respondeu com erro ${status}.`);
    const all: any[] = data?.results ?? [], near = all.filter((e) => hint.every((h) => [e.country_code, e.country, e.admin1].some((v) => same(v, h))));
    return (near.length ? near : all).slice(0, 10).map((e) => ({ name: [e.name, e.admin1, e.country].filter(Boolean).join(', '), lat: e.latitude, lon: e.longitude }));
  },
};
const openweather: Source = {
  async now(c) {
    if (!c.WEATHER_API_KEY) throw new WeatherError('Sem chave do OpenWeatherMap');
    const { ok, status, data } = await ask('https://api.openweathermap.org/data/3.0/onecall', {
      lat: String(c.WEATHER_LATITUDE), lon: String(c.WEATHER_LONGITUDE), exclude: 'minutely,hourly,daily,alerts', appid: c.WEATHER_API_KEY, units: c.WEATHER_UNITS, lang: c.WEATHER_LANGUAGE,
    });
    if (!ok) throw new WeatherError(data?.message ?? `Erro ${status}`);
    const w = data?.current ?? {}, text = String(w.weather?.[0]?.description ?? '');
    return numbers({ temp: w.temp, felt: w.feels_like, humidity: w.humidity, text: text.charAt(0).toUpperCase() + text.slice(1).toLowerCase() });
  },
  async search(city, key) {
    if (!key) throw new Error('Preencha a chave do OpenWeatherMap.');
    const { ok, status, data } = await ask('https://api.openweathermap.org/geo/1.0/direct', { appid: key, q: city, limit: '10' });
    if (status === 401) throw new Error('A chave do OpenWeatherMap não é válida.');
    if (!ok) throw new Error(`O serviço respondeu com erro ${status}.`);
    const country = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
    return ((data ?? []) as any[]).map((e) => ({ name: [e.name, e.state, country.of(e.country)].filter(Boolean).join(', '), lat: e.lat, lon: e.lon }));
  },
};
export const SOURCES: Record<ProviderId, Source> = { openmeteo, openweather };
