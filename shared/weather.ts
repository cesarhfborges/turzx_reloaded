/** De onde vem o clima. Para acrescentar um provedor: descreva-o aqui e ensine-o a consultar em electron/modules/weather-providers.ts. */
import type { ConfigData } from './types.ts';

export type ProviderId = 'openmeteo' | 'openweather';
export interface WeatherProvider {
  id: ProviderId; name: string; about: string;
  /** Endereço aberto pelo link, e o texto dele. */
  url: string; link: string;
  needsKey: boolean;
  /** Idiomas em que o provedor descreve o tempo. Sem lista, todos os da configuração. */
  langs?: string[];
}
export const WEATHER_PROVIDERS: WeatherProvider[] = [
  {
    id: 'openmeteo', name: 'Open-Meteo (grátis, sem chave)', needsKey: false, langs: ['pt_br', 'pt', 'en', 'sp', 'fr', 'de', 'it'],
    about: 'Funciona sem cadastro. É gratuito para uso pessoal, até 10.000 consultas por dia, muito mais do que o app usa.',
    url: 'https://open-meteo.com/', link: 'Dados do tempo por Open-Meteo.com (CC BY 4.0)',
  },
  {
    id: 'openweather', name: 'OpenWeatherMap (precisa de chave)', needsKey: true,
    about: 'Precisa de uma chave "One Call API 3.0", criada no site deles. São 1.000 consultas grátis por dia.',
    url: 'https://openweathermap.org/api', link: 'Criar uma chave no site do OpenWeatherMap',
  },
];
/** De quanto em quanto tempo consultar, em minutos. */
export const WEATHER_EVERY: { value: number; label: string }[] = [
  { value: 15, label: '15 minutos' }, { value: 30, label: '30 minutos' }, { value: 60, label: '1 hora' }, { value: 120, label: '2 horas' },
  { value: 180, label: '3 horas' }, { value: 360, label: '6 horas' }, { value: 720, label: '12 horas' }, { value: 1440, label: '1 dia' },
];
export const weatherMinutes = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.max(5, n) : 60; };
type Config = Pick<ConfigData['config'], 'WEATHER_PROVIDER' | 'WEATHER_API_KEY'>;
/** Sem escolha gravada: quem já tinha chave continua no OpenWeatherMap; os demais usam o gratuito. */
export const providerOf = (c: Config): WeatherProvider =>
  WEATHER_PROVIDERS.find((p) => p.id === c.WEATHER_PROVIDER) ?? WEATHER_PROVIDERS.find((p) => p.needsKey === !!c.WEATHER_API_KEY)!;

/** A localização que já vem na configuração do programa original (Lyon, na França). Ninguém a escolheu. */
export const isSamplePlace = (c: { WEATHER_LATITUDE: number | string; WEATHER_LONGITUDE: number | string }): boolean =>
  Number(c.WEATHER_LATITUDE) === 45.75 && Number(c.WEATHER_LONGITUDE) === 4.85;

/** Códigos do tempo da Organização Meteorológica Mundial, na ordem dos textos abaixo. */
const CODES = [0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];
const TEXTS: Record<string, string> = {
  pt: 'Céu limpo|Quase sem nuvens|Parcialmente nublado|Nublado|Neblina|Neblina com geada|Garoa fraca|Garoa|Garoa forte|Garoa congelante|Garoa congelante forte|Chuva fraca|Chuva|Chuva forte|Chuva congelante|Chuva congelante forte|Neve fraca|Neve|Neve forte|Grãos de neve|Pancadas fracas de chuva|Pancadas de chuva|Pancadas fortes de chuva|Pancadas de neve|Pancadas fortes de neve|Trovoadas|Trovoadas com granizo|Trovoadas com granizo forte',
  en: 'Clear sky|Mostly clear|Partly cloudy|Cloudy|Fog|Freezing fog|Light drizzle|Drizzle|Heavy drizzle|Freezing drizzle|Heavy freezing drizzle|Light rain|Rain|Heavy rain|Freezing rain|Heavy freezing rain|Light snow|Snow|Heavy snow|Snow grains|Light showers|Showers|Heavy showers|Snow showers|Heavy snow showers|Thunderstorm|Thunderstorm with hail|Thunderstorm with heavy hail',
  es: 'Cielo despejado|Casi despejado|Parcialmente nublado|Nublado|Niebla|Niebla con escarcha|Llovizna débil|Llovizna|Llovizna intensa|Llovizna helada|Llovizna helada intensa|Lluvia débil|Lluvia|Lluvia intensa|Lluvia helada|Lluvia helada intensa|Nieve débil|Nieve|Nieve intensa|Granos de nieve|Chubascos débiles|Chubascos|Chubascos intensos|Chubascos de nieve|Chubascos fuertes de nieve|Tormenta|Tormenta con granizo|Tormenta con granizo fuerte',
  fr: 'Ciel dégagé|Peu nuageux|Partiellement nuageux|Couvert|Brouillard|Brouillard givrant|Bruine légère|Bruine|Forte bruine|Bruine verglaçante|Forte bruine verglaçante|Pluie légère|Pluie|Forte pluie|Pluie verglaçante|Forte pluie verglaçante|Neige légère|Neige|Forte neige|Neige en grains|Averses légères|Averses|Fortes averses|Averses de neige|Fortes averses de neige|Orage|Orage avec grêle|Orage avec forte grêle',
  de: 'Klarer Himmel|Überwiegend klar|Teils bewölkt|Bedeckt|Nebel|Gefrierender Nebel|Leichter Nieselregen|Nieselregen|Starker Nieselregen|Gefrierender Niesel|Starker gefrierender Niesel|Leichter Regen|Regen|Starker Regen|Gefrierender Regen|Starker gefrierender Regen|Leichter Schneefall|Schneefall|Starker Schneefall|Schneegriesel|Leichte Schauer|Schauer|Starke Schauer|Schneeschauer|Starke Schneeschauer|Gewitter|Gewitter mit Hagel|Gewitter mit starkem Hagel',
  it: 'Cielo sereno|Quasi sereno|Parzialmente nuvoloso|Coperto|Nebbia|Nebbia gelata|Pioviggine debole|Pioviggine|Pioviggine forte|Pioviggine gelata|Pioviggine gelata forte|Pioggia debole|Pioggia|Pioggia forte|Pioggia gelata|Pioggia gelata forte|Neve debole|Neve|Neve forte|Granelli di neve|Rovesci deboli|Rovesci|Rovesci forti|Rovesci di neve|Forti rovesci di neve|Temporale|Temporale con grandine|Temporale con forte grandine',
};
/** A lista de idiomas segue os códigos do OpenWeatherMap, em que espanhol é "sp". */
const langOf = (lang: string): string => { const l = lang.slice(0, 2).toLowerCase(); return l === 'sp' ? 'es' : l; };
export function weatherText(code: number, lang: string): string {
  const list = (TEXTS[langOf(lang)] ?? TEXTS['en']).split('|');
  return list[CODES.indexOf(code)] ?? '';
}
