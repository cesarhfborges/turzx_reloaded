/** Música, volume e notificações no display: o que os dois lados do app precisam saber. */

/** off = a pessoa ainda não permitiu; blocked = permitiu, mas o sistema não deixa ou não tem como. */
export interface Access { state: 'off' | 'ok' | 'blocked'; message: string }
export interface MusicState {
  access: Access;
  players: { id: string; name: string }[]; player: string;
  status: 'playing' | 'paused' | 'stopped';
  title: string; artist: string; album: string; cover: string;
  /** Segundos. `at` é o instante (em ms) em que `position` foi lida. */
  length: number; position: number; at: number;
  can: { next: boolean; previous: boolean; seek: boolean };
  volume: number | null; muted: boolean;
}
export const SILENCE: MusicState = {
  access: { state: 'off', message: '' }, players: [], player: '', status: 'stopped', title: '', artist: '', album: '', cover: '',
  length: 0, position: 0, at: 0, can: { next: false, previous: false, seek: false }, volume: null, muted: false,
};
export interface Notice { id: string; app: string; title: string; body: string; at: number }

/** Cada tipo tem layout, lugar, tamanho e cores próprios. */
export type Kind = 'notice' | 'music' | 'volume';
export const KINDS: Kind[] = ['notice', 'music', 'volume'];
/** O que está para aparecer no display. */
export interface Popup extends Notice {
  kind: Kind;
  music?: MusicState;
  /** Volume, de 0 a 100. */
  level?: number; muted?: boolean;
}

/** Linha (t, m, b) e coluna (l, c, r) da tela onde o balão encosta. */
export type Place = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';
export interface Balloon {
  on: boolean; layout: string; seconds: number; place: Place;
  /** Distância da borda, em pontos, e largura em porcentagem da tela. */
  margin: number; width: number;
  font: string; titleSize: number; textSize: number; lines: number;
  background: string; color: string; accent: string; opacity: number; radius: number;
  showApp: boolean; showBody: boolean;
}
/** Ajustes que nem todo layout tem. */
export type Setting = 'place' | 'margin' | 'width' | 'radius' | 'opacity' | 'titleSize' | 'textSize' | 'lines' | 'showBody' | 'showApp' | 'font';
/** `set`: o que escolher este layout arruma, para um display de 320 pontos no lado menor. `uses`: os ajustes que mudam algo nele. */
export interface Layout { id: string; name: string; set: Partial<Balloon>; uses: Setting[]; /** Tem algo que se mexe sozinho: de quantos em quantos ms redesenhar. */ live?: number }
const BOX: Setting[] = ['place', 'margin', 'width', 'radius', 'opacity', 'font'];
const FULL: Partial<Balloon> = { place: 'mc', margin: 0, width: 100, radius: 0 };
/** Os layouts que lembram um sistema já vêm com as cores dele; os demais usam as que a pessoa escolheu. */
const MAC = { background: '246, 246, 248', color: '29, 29, 31', accent: '0, 122, 255', opacity: 80 };
const WIN = { background: '32, 32, 32', color: '255, 255, 255', accent: '96, 205, 255', opacity: 94 };
export const LAYOUTS: Record<Kind, Layout[]> = {
  notice: [
    { id: 'card', name: 'Cartão', set: { place: 'tc', margin: 10, width: 92, radius: 10, titleSize: 18, textSize: 14, lines: 2 }, uses: [...BOX, 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
    { id: 'strip', name: 'Faixa', set: { place: 'bc', margin: 0, width: 100, radius: 0, titleSize: 16, textSize: 14 }, uses: [...BOX, 'titleSize', 'textSize', 'showBody'] },
    { id: 'chat', name: 'Conversa', set: { place: 'bc', margin: 10, width: 94, radius: 14, titleSize: 16, textSize: 14, lines: 3 }, uses: [...BOX, 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
    { id: 'text', name: 'Só texto', set: { place: 'mc', margin: 10, width: 94, titleSize: 26, textSize: 17, lines: 3 }, uses: ['place', 'margin', 'width', 'font', 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
    { id: 'screen', name: 'Tela cheia', set: { ...FULL, titleSize: 32, textSize: 19, lines: 5 }, uses: ['opacity', 'font', 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
    { id: 'mac', name: 'Estilo macOS', set: { ...MAC, place: 'tr', margin: 8, width: 95, radius: 18, titleSize: 15, textSize: 14, lines: 3 }, uses: [...BOX, 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
    { id: 'windows', name: 'Estilo Windows', set: { ...WIN, place: 'br', margin: 8, width: 95, radius: 8, titleSize: 15, textSize: 14, lines: 3 }, uses: [...BOX, 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
  ],
  music: [
    { id: 'player', name: 'Tocador', set: { place: 'bc', margin: 10, width: 94, radius: 14, titleSize: 18, textSize: 14 }, uses: [...BOX, 'titleSize', 'textSize'], live: 1000 },
    { id: 'poster', name: 'Capa grande', set: { place: 'mc', margin: 10, width: 72, radius: 16, titleSize: 20, textSize: 15 }, uses: [...BOX, 'titleSize', 'textSize'] },
    { id: 'vinyl', name: 'Disco', set: { place: 'mc', margin: 10, width: 94, radius: 16, titleSize: 18, textSize: 14 }, uses: [...BOX, 'titleSize', 'textSize'], live: 250 },
    { id: 'strip', name: 'Faixa', set: { place: 'bc', margin: 0, width: 100, radius: 0, titleSize: 16, textSize: 14 }, uses: [...BOX, 'titleSize', 'textSize', 'showBody'], live: 250 },
    { id: 'card', name: 'Cartão', set: { place: 'tc', margin: 10, width: 92, radius: 10, titleSize: 18, textSize: 14, lines: 2 }, uses: [...BOX, 'titleSize', 'textSize', 'lines', 'showBody', 'showApp'] },
    { id: 'screen', name: 'Tela cheia', set: { ...FULL, titleSize: 25, textSize: 17 }, uses: ['opacity', 'font', 'titleSize', 'textSize'], live: 1000 },
    { id: 'mac', name: 'Estilo macOS', set: { ...MAC, place: 'tr', margin: 8, width: 95, radius: 20, titleSize: 16, textSize: 14 }, uses: [...BOX, 'titleSize', 'textSize'], live: 1000 },
    { id: 'windows', name: 'Estilo Windows', set: { ...WIN, place: 'br', margin: 8, width: 95, radius: 8, titleSize: 17, textSize: 14 }, uses: [...BOX, 'titleSize', 'textSize', 'showApp'], live: 1000 },
  ],
  volume: [
    { id: 'bar', name: 'Barra', set: { place: 'bc', margin: 16, width: 84, radius: 22, titleSize: 20 }, uses: [...BOX, 'titleSize'] },
    { id: 'column', name: 'Coluna', set: { place: 'mr', margin: 12, width: 18, radius: 20, titleSize: 17 }, uses: [...BOX, 'titleSize'] },
    { id: 'ring', name: 'Anel', set: { place: 'mc', margin: 12, width: 54, radius: 24, titleSize: 40 }, uses: [...BOX, 'titleSize'] },
    { id: 'steps', name: 'Degraus', set: { place: 'bc', margin: 14, width: 88, radius: 12, titleSize: 24 }, uses: [...BOX, 'titleSize'] },
    { id: 'number', name: 'Número', set: { place: 'mc', margin: 12, titleSize: 76, radius: 18 }, uses: ['place', 'margin', 'radius', 'opacity', 'font', 'titleSize'] },
    { id: 'edge', name: 'Linha na borda', set: { place: 'bc', margin: 0, titleSize: 15 }, uses: ['place', 'margin', 'font', 'titleSize'] },
    { id: 'mac', name: 'Estilo macOS', set: { ...MAC, place: 'bc', margin: 60, width: 56, radius: 20 }, uses: ['place', 'margin', 'width', 'radius', 'opacity'] },
    { id: 'windows', name: 'Estilo Windows', set: { ...WIN, place: 'bc', margin: 14, width: 62, radius: 8, titleSize: 15 }, uses: [...BOX, 'titleSize'] },
  ],
};
export const layoutOf = (kind: Kind, id: string): Layout => LAYOUTS[kind].find((l) => l.id === id) ?? LAYOUTS[kind][0];
const SIZES = ['margin', 'radius', 'titleSize', 'textSize'] as const;
/** O que muda ao escolher um layout, com os tamanhos na proporção do display. */
export function layoutSet(l: Layout, short = 320): Partial<Balloon> {
  const k = Math.max(0.4, short / 320), out = { ...l.set };
  for (const s of SIZES) if (out[s] !== undefined) out[s] = Math.round(out[s] * k);
  return out;
}

/** Temas de cor: trocam só as cores, em qualquer layout. */
export interface Skin { id: string; name: string; background: string; color: string; accent: string; opacity: number }
export const SKINS: Skin[] = [
  { id: 'dark', name: 'Escuro', background: '24, 26, 32', color: '255, 255, 255', accent: '87, 200, 255', opacity: 100 },
  { id: 'light', name: 'Claro', background: '245, 246, 248', color: '28, 30, 36', accent: '0, 95, 184', opacity: 100 },
  { id: 'glass', name: 'Vidro', background: '0, 0, 0', color: '255, 255, 255', accent: '255, 255, 255', opacity: 72 },
  { id: 'neon', name: 'Neon', background: '16, 8, 36', color: '240, 230, 255', accent: '255, 64, 200', opacity: 100 },
  { id: 'terminal', name: 'Terminal', background: '4, 14, 8', color: '190, 255, 205', accent: '80, 250, 123', opacity: 100 },
  { id: 'amber', name: 'Âmbar', background: '26, 16, 4', color: '255, 222, 160', accent: '255, 160, 20', opacity: 100 },
  { id: 'wine', name: 'Vinho', background: '52, 10, 26', color: '255, 236, 240', accent: '255, 107, 129', opacity: 100 },
  { id: 'forest', name: 'Floresta', background: '14, 40, 34', color: '232, 250, 240', accent: '255, 209, 102', opacity: 100 },
  { id: 'mac-light', name: 'macOS claro', ...MAC },
  { id: 'mac-dark', name: 'macOS escuro', background: '40, 40, 44', color: '255, 255, 255', accent: '10, 132, 255', opacity: 74 },
  { id: 'win-light', name: 'Windows claro', background: '243, 243, 243', color: '26, 26, 26', accent: '0, 95, 183', opacity: 94 },
  { id: 'win-dark', name: 'Windows escuro', ...WIN },
];

export interface Multimedia {
  music: boolean; notices: boolean;
  balloons: Record<Kind, Balloon>;
  /** Aplicativos que não viram balão. */
  ignore: string[];
}
const BASE: Balloon = {
  on: true, layout: '', seconds: 6, place: 'tc', margin: 10, width: 92, font: 'roboto/Roboto-Regular.ttf', titleSize: 18, textSize: 14, lines: 2,
  background: SKINS[0].background, color: SKINS[0].color, accent: SKINS[0].accent, opacity: 100, radius: 10, showApp: true, showBody: true,
};
const first = (kind: Kind, seconds: number): Balloon => ({ ...BASE, ...LAYOUTS[kind][0].set, layout: LAYOUTS[kind][0].id, seconds });
export const MULTIMEDIA: Multimedia = { music: false, notices: false, balloons: { notice: first('notice', 6), music: first('music', 6), volume: first('volume', 2) }, ignore: [] };

/** Até a versão anterior havia um balão só, para avisos e música. */
interface Old extends Partial<Balloon> { notices?: boolean; music?: boolean; ignore?: string[] }
/** Completa o que foi salvo por uma versão anterior. */
export function multimediaOf(saved?: Partial<Multimedia> & { balloon?: Old }): Multimedia {
  const { notices, music, ignore, ...style } = saved?.balloon ?? {}, { font, background, color, accent, opacity } = { ...BASE, ...style }, looks = { font, background, color, accent, opacity };
  const D = MULTIMEDIA.balloons, was: Record<Kind, Partial<Balloon>> = { notice: { ...style, on: notices ?? true }, music: { ...looks, on: music ?? true }, volume: looks };
  const balloons = Object.fromEntries(KINDS.map((k) => {
    const b = { ...D[k], ...was[k], ...saved?.balloons?.[k] };
    return [k, { ...b, layout: layoutOf(k, b.layout).id }];
  })) as Record<Kind, Balloon>;
  return { music: saved?.music ?? false, notices: saved?.notices ?? false, balloons, ignore: saved?.ignore ?? ignore ?? [] };
}

export const clock = (sec: number): string => {
  const s = Math.max(0, Math.floor(sec)), h = Math.floor(s / 3600), two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : `${Math.floor(s / 60)}:${two(s % 60)}`;
};
export const positionAt = (m: MusicState, now: number): number => Math.min(m.length || Infinity, m.position + (m.status === 'playing' ? (now - m.at) / 1000 : 0));

/** Avisos podem trazer marcação de página; o display mostra só o texto. */
export function plainText(s: string): string {
  const names: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) => {
      if (e[0] !== '#') return names[e.toLowerCase()] ?? all;
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }).replace(/[^\S\n]+/g, ' ').replace(/ ?\n\s*/g, '\n').trim();
}
