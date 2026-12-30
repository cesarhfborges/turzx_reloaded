/**
 * Edição cirúrgica de YAML: troca só o trecho alterado, preservando comentários, ordem e recuos do arquivo.
 * Lê com as regras do YAML 1.1, as mesmas do programa original, para que os dois entendam o arquivo igual.
 */
import { Document, isMap, isScalar, isSeq, parseDocument, stringify, type Tags, type YAMLMap } from 'yaml';

/** O PyYAML não trata "y" e "n" como sim e não: sem isto, a posição "Y" de cada item se perderia. */
const customTags = (tags: Tags): Tags => tags.map((t) => {
  if (typeof t !== 'object' || t.tag !== 'tag:yaml.org,2002:bool' || !('test' in t) || !t.test) return t;
  return { ...t, test: t.test.test('yes') ? /^(?:[Yy]es|YES|[Tt]rue|TRUE|[Oo]n|ON)$/ : /^(?:[Nn]o|NO|[Ff]alse|FALSE|[Oo]ff|OFF)$/ } as typeof t;
});
const PARSE = { version: '1.1', uniqueKeys: false, prettyErrors: true, customTags } as const;
export type YamlPath = string[];

export function parseYaml(text: string): { doc: Document.Parsed; data: any; error: string | null; line: number } {
  const doc = parseDocument(text, PARSE);
  const e = doc.errors[0];
  let data: any = null;
  let error = e ? e.message : null;
  if (!e) {
    try { data = doc.toJS(); } catch (x) { error = String((x as Error).message); }
  }
  return { doc: doc as Document.Parsed, data, error, line: e?.linePos?.[0]?.line ?? 0 };
}

function scalarText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (Array.isArray(value)) return `[${value.map(scalarText).join(', ')}]`;
  if (value === null || value === undefined) return "''";
  if (typeof value === 'number') return String(value);
  const str = String(value);
  if (str.includes('\n')) return JSON.stringify(str);
  return stringify(str, { version: '1.1', lineWidth: 0, customTags }).trim();
}
function blockText(key: string, value: unknown, indent: string): string {
  const k = scalarText(key);
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const entries = Object.entries(value);
    if (!entries.length) return `${indent}${k}: {}`;
    return `${indent}${k}:\n` + entries.map(([a, b]) => blockText(a, b, indent + '  ')).join('\n');
  }
  return `${indent}${k}: ${scalarText(value)}`;
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
function sorted(v: any): any {
  if (Array.isArray(v)) return v.map(sorted);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])]));
  return v;
}
function assign(root: any, path: YamlPath, value: unknown): any {
  const out = root && typeof root === 'object' ? structuredClone(root) : {};
  let node = out;
  for (const k of path.slice(0, -1)) { if (!node[k] || typeof node[k] !== 'object') node[k] = {}; node = node[k]; }
  const last = path[path.length - 1];
  if (value === undefined) delete node[last]; else node[last] = value;
  return out;
}
const lineStart = (t: string, i: number) => t.lastIndexOf('\n', i - 1) + 1;
const lineEnd = (t: string, i: number) => { const n = t.indexOf('\n', i); return n < 0 ? t.length : n; };
/** Fim do último texto do nó, já no final da linha (inclui o comentário ao lado). */
function nodeEnd(text: string, end: number): number {
  let p = end;
  while (p > 0 && /\s/.test(text[p - 1])) p--;
  return lineEnd(text, p);
}

export function yamlSet(text: string, path: YamlPath, value: unknown): string {
  const { doc, data, error } = parseYaml(text);
  if (error) throw new Error(error);
  const wanted = assign(data, path, value);
  if (same(data, wanted)) return text;
  const ok = (t: string) => { const r = parseYaml(t); return !r.error && same(r.data, wanted); };

  const node: any = doc.getIn(path, true);
  const isObj = value !== null && typeof value === 'object' && !Array.isArray(value);
  if (isScalar(node) && node.range && !isObj && node.range[1] > node.range[0]) {
    const quoted = typeof value === 'string' && node.type === 'QUOTE_DOUBLE';
    const t = text.slice(0, node.range[0]) + (quoted ? JSON.stringify(value) : scalarText(value)) + text.slice(node.range[1]);
    if (ok(t)) return t;
  }
  // Uma lista escrita em uma linha só troca de conteúdo no mesmo lugar.
  if (isSeq(node) && node.flow && node.range && Array.isArray(value)) {
    const t = text.slice(0, node.range[0]) + scalarText(value) + text.slice(node.range[1]);
    if (ok(t)) return t;
  }
  if (node === undefined) {
    // Acha o mapa existente mais próximo e acrescenta a chave no fim dele.
    let depth = path.length - 1;
    while (depth > 0 && !isMap(doc.getIn(path.slice(0, depth), true))) depth--;
    const parent = (depth === 0 ? doc.contents : doc.getIn(path.slice(0, depth), true)) as YAMLMap<any, any> | null;
    const last = isMap<any, any>(parent) && !parent.flow ? parent.items[parent.items.length - 1] : undefined;
    const first = isMap<any, any>(parent) ? parent.items[0]?.key?.range?.[0] : undefined;
    const end = last?.value?.range?.[1] ?? last?.key?.range?.[1];
    if (first !== undefined && end !== undefined) {
      const indent = ' '.repeat(first - lineStart(text, first));
      const rest = path.slice(depth + 1).reduceRight<unknown>((acc, k) => ({ [k]: acc }), value);
      const at = nodeEnd(text, end);
      const t = text.slice(0, at) + '\n' + (depth === 0 ? '\n' : '') + blockText(path[depth], rest, indent) + (text.slice(at) || '\n');
      if (ok(t)) return t;
    }
  }
  doc.setIn(path, doc.createNode(value));
  return doc.toString({ lineWidth: 0 });
}

export function yamlDelete(text: string, path: YamlPath): string {
  const { doc, data, error } = parseYaml(text);
  if (error) throw new Error(error);
  if (!doc.hasIn(path)) return text;
  const wanted = assign(data, path, undefined);
  const parent = (path.length === 1 ? doc.contents : doc.getIn(path.slice(0, -1), true)) as YAMLMap<any, any>;
  if (isMap<any, any>(parent) && parent.items.length === 1 && path.length > 1) return yamlDelete(text, path.slice(0, -1));
  const pair = isMap<any, any>(parent) ? parent.items.find((i) => String(i.key?.value ?? i.key) === path[path.length - 1]) : undefined;
  if (pair?.key?.range) {
    const a = lineStart(text, pair.key.range[0]);
    const b = nodeEnd(text, pair.value?.range?.[1] ?? pair.key.range[1]);
    const t = text.slice(0, a) + text.slice(Math.min(text.length, b + 1));
    const r = parseYaml(t);
    if (!r.error && same(r.data, wanted)) return t;
  }
  doc.deleteIn(path);
  return doc.toString({ lineWidth: 0 });
}

/** Várias trocas de uma vez (mover um grupo inteiro, por exemplo) com uma leitura só. */
export function yamlSetMany(text: string, changes: { path: YamlPath; value: unknown }[]): string {
  const { doc, data, error } = parseYaml(text);
  if (error) throw new Error(error);
  const cuts: { a: number; b: number; t: string }[] = [];
  const rest: typeof changes = [];
  let wanted = data;
  for (const c of changes) {
    const n: any = doc.getIn(c.path, true);
    if (!isScalar(n) || !n.range || n.range[1] <= n.range[0] || (c.value !== null && typeof c.value === 'object')) { rest.push(c); continue; }
    cuts.push({ a: n.range[0], b: n.range[1], t: n.type === 'QUOTE_DOUBLE' && typeof c.value === 'string' ? JSON.stringify(c.value) : scalarText(c.value) });
    wanted = assign(wanted, c.path, c.value);
  }
  let out = text;
  for (const c of cuts.sort((x, y) => y.a - x.a)) out = out.slice(0, c.a) + c.t + out.slice(c.b);
  if (cuts.length) {
    const r = parseYaml(out);
    if (r.error || !same(r.data, wanted)) { out = text; rest.splice(0, rest.length, ...changes); }
  }
  for (const c of rest) out = yamlSet(out, c.path, c.value);
  return out;
}
