import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { weatherSnapshot } from '../electron/modules/weather.ts';
import { SOURCES } from '../electron/modules/weather-providers.ts';
import type { ConfigData } from '../shared/types.ts';
import { isSamplePlace, providerOf, WEATHER_PROVIDERS, weatherMinutes, weatherText } from '../shared/weather.ts';

const C = { WEATHER_PROVIDER: '', WEATHER_API_KEY: '', WEATHER_LATITUDE: 10, WEATHER_LONGITUDE: 20, WEATHER_UNITS: 'metric', WEATHER_LANGUAGE: 'pt_br' } as ConfigData['config'];
const real = globalThis.fetch;
let asked: URL;
const reply = (data: unknown, status = 200) => { globalThis.fetch = (async (u: string) => { asked = new URL(u); return new Response(JSON.stringify(data), { status }); }) as typeof fetch; };
afterEach(() => { globalThis.fetch = real; });

test('sem escolha, quem tem chave continua no OpenWeatherMap e os demais usam o gratuito', () => {
  assert.equal(providerOf(C).id, 'openmeteo');
  assert.equal(providerOf({ ...C, WEATHER_API_KEY: 'x' }).id, 'openweather');
  assert.equal(providerOf({ ...C, WEATHER_API_KEY: 'x', WEATHER_PROVIDER: 'openmeteo' }).id, 'openmeteo');
  assert.equal(providerOf({ ...C, WEATHER_PROVIDER: 'sumiu' }).id, 'openmeteo');
  assert.deepEqual(Object.keys(SOURCES).sort(), WEATHER_PROVIDERS.map((p) => p.id).sort());
  assert.ok(isSamplePlace({ WEATHER_LATITUDE: '45.75', WEATHER_LONGITUDE: 4.85 }) && !isSamplePlace(C));
});
test('Open-Meteo: leitura, unidades e texto do tempo', async () => {
  reply({ current: { temperature_2m: 8.5, apparent_temperature: 6.4, relative_humidity_2m: 76, weather_code: 3 } });
  const s = weatherSnapshot(C, await SOURCES.openmeteo.now(C), new Date(2026, 0, 1, 9, 5));
  assert.equal(asked.searchParams.get('latitude'), '10');
  assert.deepEqual([s['WEATHER.TEMPERATURE'], s['WEATHER.TEMPERATURE_FELT'], s['WEATHER.HUMIDITY'], s['WEATHER.UPDATE_TIME'], s['WEATHER.WEATHER_DESCRIPTION']], ['8.5°C', '(6.4°C)', '76%', '@09:05', 'Nublado']);
  const k = { ...C, WEATHER_UNITS: 'standard' };
  assert.equal(weatherSnapshot(k, await SOURCES.openmeteo.now(k))['WEATHER.TEMPERATURE'], '281.6°K');
  await SOURCES.openmeteo.now({ ...C, WEATHER_UNITS: 'imperial' });
  assert.equal(asked.searchParams.get('temperature_unit'), 'fahrenheit');
  for (const l of WEATHER_PROVIDERS[0].langs!) for (const code of [0, 48, 82, 99]) assert.ok(weatherText(code, l), `${l} ${code}`);
  assert.equal(weatherText(99, 'pt_br'), 'Trovoadas com granizo forte');
  assert.equal(weatherText(3, 'sp'), 'Nublado');
  assert.deepEqual([undefined, 0, 'x', 1, 180].map(weatherMinutes), [60, 60, 60, 5, 180]);
  assert.equal(weatherText(99, 'ja'), 'Thunderstorm with heavy hail');
  assert.equal(weatherText(12345, 'pt'), '');
});
test('Open-Meteo: falhas viram uma frase, e a busca aceita país ou estado depois da vírgula', async () => {
  reply({ error: true }, 429);
  await assert.rejects(SOURCES.openmeteo.now(C), /Limite de consultas/);
  reply({ current: {} });
  await assert.rejects(SOURCES.openmeteo.now(C), /incompleta/);
  reply({ results: [{ name: 'Londres', country: 'Reino Unido', country_code: 'GB', latitude: 51, longitude: 0 }, { name: 'London', admin1: 'Ontário', country: 'Canadá', country_code: 'CA', latitude: 43, longitude: -81 }] });
  assert.deepEqual(await SOURCES.openmeteo.search('London, ca', ''), [{ name: 'London, Ontário, Canadá', lat: 43, lon: -81 }]);
  assert.equal(asked.searchParams.get('name'), 'London');
  assert.equal(asked.searchParams.get('language'), 'pt');
  assert.equal((await SOURCES.openmeteo.search('London', '')).length, 2);
});
test('OpenWeatherMap segue como no original, e sem chave nem consulta', async () => {
  reply({ current: { temp: 17.54, feels_like: 17.2, humidity: 45, weather: [{ description: 'scattered CLOUDS' }] } });
  const c = { ...C, WEATHER_API_KEY: 'x' };
  assert.deepEqual(await SOURCES.openweather.now(c), { temp: 17.54, felt: 17.2, humidity: 45, text: 'Scattered clouds' });
  assert.equal(asked.searchParams.get('units'), 'metric');
  await assert.rejects(SOURCES.openweather.now(C), /Sem chave/);
});
