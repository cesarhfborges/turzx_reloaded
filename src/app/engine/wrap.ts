/** Quebra um texto em até `max` linhas que caibam na largura. O que sobra vira "…". */
export function wrapText(text: string, width: number, max: number, measure: (t: string) => number): string[] {
  const out: string[] = [], fits = (t: string) => measure(t) <= width;
  /** O maior começo que cabe, sem partir letras com acento ou emojis ao meio. */
  const cut = (t: string, tail: string): string => {
    const c = [...t];
    let lo = 0, hi = c.length;
    while (lo < hi) { const m = Math.ceil((lo + hi) / 2); if (fits(c.slice(0, m).join('').trimEnd() + tail)) lo = m; else hi = m - 1; }
    return c.slice(0, lo).join('');
  };
  const words = text.split('\n').flatMap((p, i) => [...(i ? ['\n'] : []), ...p.split(/\s+/).filter(Boolean)]);
  let line = '';
  while (words.length) {
    const w = words[0], next = line ? `${line} ${w}` : w;
    if (w !== '\n' && fits(next)) { line = next; words.shift(); continue; }
    if (out.length === max - 1) {
      // Última linha: junta o resto e corta. O que não cabe não pode sumir sem aviso.
      const rest = [line, ...words].join(' ').replace(/\s+/g, ' ').trim();
      out.push(fits(rest) ? rest : `${cut(rest, '…').trimEnd()}…`);
      return out;
    }
    if (w === '\n') { words.shift(); if (line) out.push(line); line = ''; continue; }
    if (line) { out.push(line); line = ''; continue; }
    // Uma palavra só, maior que a linha (um endereço, por exemplo).
    const part = cut(w, '') || [...w][0];
    out.push(part);
    words[0] = w.slice(part.length);
    if (!words[0]) words.shift();
  }
  if (line) out.push(line);
  return out;
}
