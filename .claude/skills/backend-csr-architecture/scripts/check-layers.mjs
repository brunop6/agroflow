#!/usr/bin/env node
// Verifica as regras de camadas e módulos da skill backend-csr-architecture.
// Uso: node check-layers.mjs [functions/src]   (Node 18+, sem dependências)
// Sai com código 1 se houver ERROR.

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] ?? 'functions/src');
if (!fs.existsSync(root)) {
  console.error(`Diretório não encontrado: ${root}`);
  process.exit(2);
}

// Pacotes de transporte que só controller/index podem conhecer.
const TRANSPORT_PACKAGES = [/^firebase-functions\/(v2\/)?https$/, /^express$/, /^fastify$/];
// SDK de dados que o controller não deveria usar diretamente.
const DATA_PACKAGES = [/^firebase-admin\/firestore$/];

// Para cada camada de origem: camadas de destino permitidas (mesmo módulo).
const ALLOWED = {
  index: new Set(['index', 'controllers', 'services', 'repositories', 'models', 'config']),
  controllers: new Set(['services', 'models', 'config']),
  services: new Set(['services', 'repositories', 'models', 'config']),
  repositories: new Set(['models', 'config']),
  models: new Set(['models']),
  config: new Set(['models', 'config']),
};
// Entre módulos, fora do index.ts, só a API pública.
const CROSS_PUBLIC = new Set(['services', 'models']);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === 'node_modules' ? [] : walk(p);
    return e.name.endsWith('.ts') && !e.name.endsWith('.d.ts') ? [p] : [];
  });
}

const IMPORT_RE = /(?:import|export)\s+(type\s+)?(?:[^'"]*?\sfrom\s*)?['"]([^'"]+)['"]/g;
const REQUIRE_RE = /(?:require|import)\(\s*['"]([^'"]+)['"]\s*\)/g;

function classify(rel) {
  const seg = rel.split(path.sep);
  if (seg.length === 1) return { module: '(root)', layer: 'root' };
  if (seg[0] === 'shared') return { module: 'shared', layer: 'shared' };
  if (seg.length === 2) return { module: seg[0], layer: seg[1] === 'index.ts' ? 'index' : 'config' };
  const layer = ['controllers', 'services', 'repositories', 'models'].includes(seg[1]) ? seg[1] : 'config';
  return { module: seg[0], layer };
}

const errors = [];
const warns = [];
const report = (list, file, spec, msg) => list.push(`${file}\n    -> ${spec}\n    ${msg}`);
const graph = new Map();

const files = walk(root);
for (const abs of files) {
  const file = path.relative(root, abs);
  const src = classify(file);
  const code = fs.readFileSync(abs, 'utf8');
  const imports = [
    ...[...code.matchAll(IMPORT_RE)].map((m) => ({ spec: m[2], typeOnly: Boolean(m[1]) })),
    ...[...code.matchAll(REQUIRE_RE)].map((m) => ({ spec: m[1], typeOnly: false })),
  ];

  for (const { spec, typeOnly } of imports) {
    // pacotes externos: pureza das camadas
    if (!spec.startsWith('.')) {
      if ((src.layer === 'services' || src.layer === 'repositories') && TRANSPORT_PACKAGES.some((r) => r.test(spec))) {
        report(errors, file, spec, `${src.layer} não pode conhecer o transporte (HttpsError/req/res): lance erro de domínio e traduza no controller.`);
      }
      if (src.layer === 'controllers' && !typeOnly && DATA_PACKAGES.some((r) => r.test(spec))) {
        report(warns, file, spec, 'controller usando SDK de dados diretamente: acesso a dados pertence ao repository.');
      }
      continue;
    }

    const relTarget = path.relative(root, path.resolve(path.dirname(abs), spec));
    if (relTarget.startsWith('..')) continue;
    const tgt = classify(relTarget);

    if (src.layer === 'root' || tgt.layer === 'root') continue;

    if (src.module === 'shared') {
      if (tgt.module !== 'shared') report(errors, file, spec, 'shared não pode importar módulos de domínio.');
      continue;
    }
    if (tgt.module === 'shared') {
      if ((src.layer === 'services' || src.layer === 'repositories') && relTarget.startsWith(`shared${path.sep}http`)) {
        report(errors, file, spec, `${src.layer} não pode usar tipos de transporte HTTP.`);
      }
      continue;
    }

    if (!ALLOWED[src.layer]?.has(tgt.layer)) {
      report(errors, file, spec, `camada ${src.layer} não pode depender de ${tgt.layer}.`);
      continue;
    }

    if (src.module !== tgt.module) {
      if (src.layer === 'index') {
        if (tgt.layer === 'controllers' || tgt.layer === 'index') {
          report(errors, file, spec, `composition root não pode usar ${tgt.layer} de outro módulo (${tgt.module}).`);
        }
      } else {
        if (!CROSS_PUBLIC.has(tgt.layer)) {
          report(errors, file, spec, `só services/models de outro módulo podem ser importados fora do index.ts (encontrado: ${tgt.module}/${tgt.layer}).`);
        }
        if (!graph.has(src.module)) graph.set(src.module, new Set());
        graph.get(src.module).add(tgt.module);
      }
    }
  }
}

// Ciclos entre módulos.
const cycles = new Set();
const state = new Map();
const stack = [];
function dfs(n) {
  state.set(n, 1);
  stack.push(n);
  for (const m of graph.get(n) ?? []) {
    if (state.get(m) === 1) cycles.add(stack.slice(stack.indexOf(m)).concat(m).join(' -> '));
    else if (!state.has(m)) dfs(m);
  }
  stack.pop();
  state.set(n, 2);
}
for (const n of graph.keys()) if (!state.has(n)) dfs(n);
for (const c of cycles) errors.push(`ciclo entre módulos: ${c}`);

if (graph.size) {
  console.log('Dependências entre módulos:');
  for (const [a, bs] of graph) console.log(`  ${a} -> ${[...bs].join(', ')}`);
  console.log('');
}
for (const w of warns) console.log(`WARN  ${w}`);
for (const er of errors) console.log(`ERROR ${er}`);
console.log(`\n${files.length} arquivos analisados · ${errors.length} erro(s) · ${warns.length} aviso(s)`);
process.exit(errors.length ? 1 : 0);
