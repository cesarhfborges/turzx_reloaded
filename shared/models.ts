/** Modelos e tamanhos de display, e a revisão de hardware que cada par grava em config.yaml. */
export const MODELS = ['Turing Smart Screen', 'UsbPCMonitor', 'XuanFang rev. B & flagship', 'Kipye Qiye Smart Display', 'WeAct Studio Display FS V1', 'Simulated screen'] as const;
const [TURING, USBPC, XUAN, KIPYE, WEACT, SIMU] = MODELS;
export const SIZE_LIST = ['0.96"', '2.1" / 2.8"', '2.8" round (V1.X new HW rev.)', '3.5"', '4.6"', '5"', '5.2"', '8"', '8.8"', '8.8" / 9.2" (V1.X new HW rev.)', '12.3"'];
const [S096, S2X, S28N, S35, S46, S5, S52, S8, S88, S88N, S123] = SIZE_LIST;

export const REVISIONS: [string, string, string][] = [
  [KIPYE, S35, 'D'],
  [TURING, S35, 'A'], [TURING, S2X, 'C'], [TURING, S46, 'TUR_USB'], [TURING, S52, 'TUR_USB'], [TURING, S5, 'C'], [TURING, S8, 'TUR_USB'],
  [TURING, S88, 'C'], [TURING, S88N, 'TUR_USB'], [TURING, S123, 'TUR_USB'], [TURING, S28N, 'TUR_USB'],
  [USBPC, S35, 'A'], [USBPC, S5, 'A'], [WEACT, S096, 'WEACT_B'], [WEACT, S35, 'WEACT_A'], [XUAN, S35, 'B'],
  ...[S096, S2X, S35, S46, S5, S52, S8, S88].map((x) => [SIMU, x, 'SIMU'] as [string, string, string]),
];
export const revisionOf = (model: string, size: string) => REVISIONS.find((r) => r[0] === model && r[1] === size)?.[2];
export const sizesOf = (model: string) => SIZE_LIST.filter((x) => revisionOf(model, x));
export const modelOf = (revision: string, size: string) => REVISIONS.find((r) => r[2] === revision && r[1] === size)?.[0] ?? TURING;

/** Tamanho escolhido na lista a partir do DISPLAY_SIZE do tema e da revisão gravada. */
export function sizeFromTheme(themeSize: string, revision: string): string {
  if (themeSize === '2.1"' || themeSize === '2.8"') return revision === 'TUR_USB' ? S28N : S2X;
  if (themeSize === '9.2"') return S88N;
  if (themeSize === '8.8"') return revision === 'TUR_USB' ? S88N : S88;
  return themeSize;
}
export function themeSizesFor(size: string): string[] {
  if (size === S2X || size === S28N) return ['2.1"', '2.8"'];
  if (size === S88 || size === S88N) return ['8.8"', '9.2"'];
  return [size];
}
export const HW_SENSORS: Record<string, string> = {
  AUTO: 'Automático', LHM: 'LibreHardwareMonitor (admin.)', PYTHON: 'Leitura direta do sistema',
  STUB: 'Dados falsos aleatórios', STATIC: 'Dados falsos fixos',
};
export const WEATHER_UNITS: Record<string, string> = { metric: 'métrico - °C', imperial: 'imperial - °F', standard: 'padrão - °K' };
export const WEATHER_LANGS: Record<string, string> = {
  sq: 'Albanês', af: 'Africâner', ar: 'Árabe', az: 'Azerbaijano', eu: 'Basco', be: 'Bielorrusso', bg: 'Búlgaro', ca: 'Catalão',
  zh_cn: 'Chinês simplificado', zh_tw: 'Chinês tradicional', hr: 'Croata', cz: 'Tcheco', da: 'Dinamarquês', nl: 'Holandês', en: 'Inglês',
  fi: 'Finlandês', fr: 'Francês', gl: 'Galego', de: 'Alemão', el: 'Grego', he: 'Hebraico', hi: 'Hindi', hu: 'Húngaro', is: 'Islandês',
  id: 'Indonésio', it: 'Italiano', ja: 'Japonês', kr: 'Coreano', ku: 'Curdo', la: 'Letão', lt: 'Lituano', mk: 'Macedônio', no: 'Norueguês',
  fa: 'Persa', pl: 'Polonês', pt: 'Português', pt_br: 'Português do Brasil', ro: 'Romeno', ru: 'Russo', sr: 'Sérvio', sk: 'Eslovaco',
  sl: 'Esloveno', sp: 'Espanhol', sv: 'Sueco', th: 'Tailandês', tr: 'Turco', ua: 'Ucraniano', vi: 'Vietnamita', zu: 'Zulu',
};
