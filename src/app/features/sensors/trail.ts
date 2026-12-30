import type { SensorDef } from '@shared/catalog';

/** Quantas leituras ficam guardadas, uma por segundo, e o mínimo que o gráfico mostra de largura. */
export const KEEP = 300, SHORT = 60;

/** Do jeito que se escreve aqui: vírgula nas casas e GB no lugar do G dos temas. */
export const tidy = (text: string, bytes: boolean): string => {
  const t = text.trim().replace(/(\d)\.(\d)/, '$1,$2');
  return bytes ? t.replace(/\s?([KMGT])(\/s)?$/, ' $1B$2').replace(/(\d)B$/, '$1 B') : t;
};
/** Dados que são um nível de 0 a 100 agora, e não uma oscilação no tempo: aparecem em barra. O valor é o sensor que enche a barra. */
const BARS: Record<string, string> = { 'MUSIC.VOLUME': 'MUSIC.VOLUME', 'MUSIC.PROGRESS': 'MUSIC.PROGRESS', 'MUSIC.TIME': 'MUSIC.PROGRESS', 'DISK.PERCENT': 'DISK.PERCENT', 'DISK.USED': 'DISK.PERCENT' };
export const barOf = (id: string): string | undefined => BARS[id];
/** Totais e contadores só sobem ou nem mudam: um gráfico deles não diz nada. */
/** Cotação também fica de fora: ela chega de 10 em 10 minutos e o preço já traz o histórico do dia. */
export const drawable = (d: SensorDef): boolean => !barOf(d.id) && d.id !== 'DISK.FREE' && d.category !== 'market' && !d.textOnly && d.format !== 'bytes' && !d.id.endsWith('_TOTAL') && !d.id.endsWith('.TOTAL') && !d.id.startsWith('UPTIME.');

/** Porcentagem e temperatura têm escala fixa, para uma variação pequena não parecer enorme; as outras seguem o maior valor. */
export function scaleOf(d: SensorDef, v: number[]): { low: number; high: number } {
  if (d.unit === '%' && d.format === 'int' || d.unit === '°C') return { low: 0, high: Math.max(100, ...v) };
  const high = Math.max(...v, 0), low = Math.min(...v, 0);
  // Preço quase não muda perto do valor dele: a escala acompanha só a variação.
  if (d.format === 'money') { const a = Math.min(...v), b = Math.max(...v), gap = (b - a || Math.abs(b) * 0.01 || 1) * 0.15; return { low: a - gap, high: b + gap }; }
  return { low, high: high === low ? low + 1 : high + (high - low) * 0.15 };
}
/** Linha em um quadro de 100 por 100. A leitura mais nova encosta na direita. */
export function trailPath(v: number[], low: number, high: number, short = SHORT): { line: string; from: number; span: number } | null {
  if (v.length < 2) return null;
  const span = Math.max(short, v.length), x = (i: number) => 100 - ((v.length - 1 - i) * 100) / (span - 1);
  return { span, from: x(0), line: v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${(100 - ((n - low) / (high - low)) * 100).toFixed(2)}`).join(' ') };
}
