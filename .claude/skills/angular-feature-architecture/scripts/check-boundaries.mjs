#!/usr/bin/env node
// Verifica as regras de interdependência da skill angular-feature-architecture.
// Uso: node check-boundaries.mjs [src/app]   (Node 18+, sem dependências)
// Sai com código 1 se houver ERROR.

import fs from 'node:fs';
import path from 'node:path';

// Aliases do tsconfig -> caminho relativo à raiz analisada (ex.: { '@app/': '' }).
const ALIASES = { '@app/': '' };

const PUBLIC_KINDS = new Set(['services', 'models']);
const root = path.resolve(process.argv[2] ?? 'src/app');

if (!fs.existsSync(root)) {
  console.error(`Diretório não encontrado: ${root}`);
  process.exit(2);
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(p);
    return e.name.endsWith('.ts') ? [p] : [];
  });
}

const IMPORT_RE = /(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
const DYNAMIC_RE = /import\(\s*['"]([^'"]+)['"]\s*\)/g;

function parseImports(code) {
  const out = [];
  for (const m of code.matchAll(IMPORT_RE)) out.push({ spec: m[1], dynamic: false });
  for (const m of code.matchAll(DYNAMIC_RE)) out.push({ spec: m[1], dynamic: true });
  return out;
}

function resolveSpec(fromFile, spec) {
  if (spec.startsWith('.')) return path.resolve(path.dirname(fromFile), spec);
  for (const [alias, target] of Object.entries(ALIASES)) {
    if (spec.startsWith(alias)) return path.resolve(root, target, spec.slice(alias.length));
  }
  return null; // pacote externo
}

/** Classifica um caminho (relativo à raiz) em camada, contexto de feature e tipo de pasta. */
function classify(rel) {
  const seg = rel.split(path.sep);
  if (seg[0] === 'core' || seg[0] === 'shared') return { layer: seg[0], ctx: seg[0], kind: seg[1] };
  if (seg[0] !== 'features' || seg.length < 2) return { layer: 'app', ctx: 'app', kind: 'root' };
  const ctx = ['features', seg[1]];
  let i = 2;
  while (seg[i] === 'features' && i + 2 < seg.length) {
    ctx.push('features', seg[i + 1]);
    i += 2;
  }
  const kind = i < seg.length - 1 ? seg[i] : 'root';
  return { layer: 'features', ctx: ctx.join('/'), kind };
}

const isAncestor = (a, b) => b.startsWith(a + '/');

const files = walk(root);
const edges = [];
for (const file of files) {
  const code = fs.readFileSync(file, 'utf8');
  for (const { spec, dynamic } of parseImports(code)) {
    const abs = resolveSpec(file, spec);
    if (!abs) continue;
    const relTarget = path.relative(root, abs);
    if (relTarget.startsWith('..')) continue;
    edges.push({ file: path.relative(root, file), spec, dynamic, relTarget });
  }
}

const errors = [];
const warns = [];
const report = (list, e, msg) => list.push(`${e.file}\n    -> ${e.spec}\n    ${msg}`);

// Quais arquivos de core cada feature importa (para detectar ciclo do agregador).
const featureImportsOfCore = new Set(
  edges
    .filter((e) => classify(e.file).layer === 'features' && classify(e.relTarget).layer === 'core')
    .map((e) => `${classify(e.file).ctx.split('/').slice(0, 2).join('/')}|${e.relTarget.replace(/\.ts$/, '')}`)
);

const featureGraph = new Map(); // nó -> Set(nó), para ciclos entre contextos
const addGraphEdge = (a, b) => {
  if (!featureGraph.has(a)) featureGraph.set(a, new Set());
  featureGraph.get(a).add(b);
};

for (const e of edges) {
  const src = classify(e.file);
  const tgt = classify(e.relTarget);

  if (src.layer === 'core' && tgt.layer === 'shared') {
    report(errors, e, 'core não pode importar shared (core não tem dependência de UI).');
  } else if (src.layer === 'core' && tgt.layer === 'features') {
    const topTgt = tgt.ctx.split('/').slice(0, 2).join('/');
    const srcNoExt = e.file.replace(/\.ts$/, '');
    if (!PUBLIC_KINDS.has(tgt.kind)) {
      report(errors, e, `core só pode tocar services/models de features (encontrado: ${tgt.kind}).`);
    } else if (featureImportsOfCore.has(`${topTgt}|${srcNoExt}`)) {
      report(errors, e, `agregador de core com ciclo: ${topTgt} também importa ${e.file}.`);
    } else {
      report(warns, e, 'core -> feature: só tolerado como agregador do shell (exceção 4.3). Documente ou extraia uma porta.');
    }
  } else if (src.layer === 'shared' && tgt.layer === 'features') {
    report(errors, e, 'shared não pode importar features.');
  } else if (src.layer === 'features' && tgt.layer === 'features' && src.ctx !== tgt.ctx) {
    if (isAncestor(tgt.ctx, src.ctx)) {
      if (!PUBLIC_KINDS.has(tgt.kind)) {
        report(warns, e, `filho importando ${tgt.kind}/ do ancestral ${tgt.ctx}: prefira services/models (ou mova para shared).`);
      }
    } else if (isAncestor(src.ctx, tgt.ctx)) {
      const isRoutesFile = e.file.endsWith('.routes.ts');
      if (!(e.dynamic && isRoutesFile)) {
        report(errors, e, `pai (${src.ctx}) importando filho (${tgt.ctx}) fora do arquivo de rotas: promova o artefato para o pai.`);
      }
    } else {
      if (PUBLIC_KINDS.has(tgt.kind)) {
        report(warns, e, `dependência entre contextos (${src.ctx} -> ${tgt.ctx}): avalie a regra de promoção.`);
      } else {
        report(errors, e, `importa ${tgt.kind}/ de outro contexto (${tgt.ctx}): mova para shared/.`);
      }
      // nós do grafo: filhos do ancestral comum mais baixo
      const a = src.ctx.split('/');
      const b = tgt.ctx.split('/');
      let k = 0;
      while (k < a.length && k < b.length && a[k] === b[k]) k++;
      k = k - (k % 2); // alinhar em pares "features/<nome>"
      addGraphEdge(a.slice(0, k + 2).join('/'), b.slice(0, k + 2).join('/'));
    }
  }
}

// Ciclos entre contextos (DFS).
const cycles = new Set();
const state = new Map();
const stack = [];
function dfs(n) {
  state.set(n, 1);
  stack.push(n);
  for (const m of featureGraph.get(n) ?? []) {
    if (state.get(m) === 1) {
      const cyc = stack.slice(stack.indexOf(m)).concat(m);
      cycles.add(cyc.join(' -> '));
    } else if (!state.has(m)) dfs(m);
  }
  stack.pop();
  state.set(n, 2);
}
for (const n of featureGraph.keys()) if (!state.has(n)) dfs(n);
for (const c of cycles) errors.push(`ciclo entre contextos: ${c}`);

for (const w of warns) console.log(`WARN  ${w}`);
for (const er of errors) console.log(`ERROR ${er}`);
console.log(`\n${files.length} arquivos analisados · ${errors.length} erro(s) · ${warns.length} aviso(s)`);
process.exit(errors.length ? 1 : 0);
