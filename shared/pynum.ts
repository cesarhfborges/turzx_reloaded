/**
 * Arredondamento como o do programa original (Python). A diferença aparece só nos empates exatos:
 * 4,125 vira "4.12" lá e viraria "4.13" com o toFixed daqui, porque o Python escolhe o dígito par.
 */
export function fixed(n: number, digits: number): string {
  const up = n.toFixed(digits), scaled = Math.abs(n) * 10 ** digits;
  if (!Number.isFinite(n) || scaled % 1 !== 0.5 || scaled / 10 ** digits !== Math.abs(n) || !tie(n, digits)) return up;
  const even = 2 * Math.round(scaled / 2);
  return `${n < 0 ? '-' : ''}${(even / 10 ** digits).toFixed(digits)}`;
}
/** Só frações de potência de dois (0,5; 0,25; 0,125…) empatam de verdade: com `digits` casas, o valor é múltiplo de 2^-(digits+1). */
const tie = (n: number, digits: number) => Number.isInteger(n * 2 ** (digits + 1));
/** Porcentagens de CPU, memória, swap e disco chegam ao original já com uma casa: 22,96 % é lido como 23,0 % e mostrado como 23 %. */
export const round1 = (n: number): number => (Number.isFinite(n) ? Number(fixed(n, 1)) : n);
