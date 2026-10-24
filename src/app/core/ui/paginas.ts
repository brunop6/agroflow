/**
 * Cada tela tem cor + ícone próprios (sempre juntos, nunca só a cor) para a
 * pessoa memorizar onde está. "dica" aparece embaixo do nome no menu e
 * diferencia telas parecidas (Água gasta × Histórico).
 */
export interface Pagina {
  id: string;
  icone: string;
  cor: string;
  titulo: string;
  dica: string;
  sub: string;
  rota: string;
}

export const PAGINAS = {
  inicio: { id: 'inicio', icone: 'home', cor: '#365231', titulo: 'Início', dica: 'O que fazer hoje', sub: 'O que precisa da sua atenção hoje', rota: '/dashboard' },
  lavouras: { id: 'lavouras', icone: 'grass', cor: '#5f8f1c', titulo: 'Lavouras', dica: 'Áreas no mapa', sub: 'Suas áreas plantadas, no mapa', rota: '/plantations' },
  irrigacao: { id: 'irrigacao', icone: 'shower', cor: '#0f8f86', titulo: 'Quanto regar', dica: 'Tempo de ligar hoje', sub: 'Quanto tempo ligar cada sistema hoje', rota: '/plantations/irrigation-control' },
  sensores: { id: 'sensores', icone: 'sensors', cor: '#7b4fa0', titulo: 'Sensores de solo', dica: 'Umidade da terra', sub: 'Antenas e sensores instalados nas lavouras', rota: '/plantations/sensors' },
  agua: { id: 'agua', icone: 'water_drop', cor: '#2563b0', titulo: 'Água gasta', dica: 'O que o relógio de água marcou', sub: 'Água medida pelos relógios (hidrômetros)', rota: '/plantations/readers' },
  historico: { id: 'historico', icone: 'bar_chart', cor: '#b4532a', titulo: 'Histórico', dica: 'Água que cada lavoura precisou', sub: 'Quanta água cada lavoura precisou, dia a dia', rota: '/history' },
  lixeira: { id: 'lixeira', icone: 'delete', cor: '#5f6b75', titulo: 'Lixeira', dica: 'Itens excluídos', sub: 'Itens excluídos — dá para restaurar por 30 dias', rota: '/trash' },
  ajuda: { id: 'ajuda', icone: 'help', cor: '#8a6d1d', titulo: 'Ajuda e ajustes', dica: 'Explicações e ajustes', sub: 'Assistente, instalação dos aparelhos e explicações', rota: '/settings' },
  perfil: { id: 'perfil', icone: 'person', cor: '#4a7043', titulo: 'Seu perfil', dica: 'Nome, foto e aparência', sub: 'Seus dados, senha e aparência', rota: '/profile' },
  admin: { id: 'admin', icone: 'admin_panel_settings', cor: '#a61e4d', titulo: 'Admin', dica: 'Chamados e atendimentos', sub: 'Chamados abertos pelo assistente', rota: '/admin' },
} satisfies Record<string, Pagina>;

export type PaginaId = keyof typeof PAGINAS;

/** Qual tela é esta URL (para colorir a casca e o título). */
export function paginaDaUrl(url: string): Pagina {
  const u = url.split(/[?#]/)[0];
  if (u.startsWith('/dashboard')) return PAGINAS.inicio;
  if (u.startsWith('/plantations/sensors')) return PAGINAS.sensores;
  if (u.startsWith('/plantations/readers')) return PAGINAS.agua;
  if (/^\/plantations\/([^/]+\/)?irrigation-control/.test(u)) return PAGINAS.irrigacao;
  if (u.startsWith('/plantations')) return PAGINAS.lavouras;
  if (u.startsWith('/history')) return PAGINAS.historico;
  if (u.startsWith('/trash')) return PAGINAS.lixeira;
  if (u.startsWith('/settings')) return PAGINAS.ajuda;
  if (u.startsWith('/profile')) return PAGINAS.perfil;
  if (u.startsWith('/admin')) return PAGINAS.admin;
  return PAGINAS.inicio;
}

/* Identidade de cada lavoura: a mesma cor em todas as telas. */
const CORES_LAVOURA = ['#e07a1f', '#d6336c', '#7048e8', '#2f9e44', '#1c7ed6', '#a61e4d', '#0c8599', '#e8590c'];

/** Cor fixa pelo ID (não muda quando outra lavoura é excluída). */
export function corLavoura(id: string | null | undefined): string {
  let h = 0;
  for (const c of String(id ?? '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CORES_LAVOURA[h % CORES_LAVOURA.length];
}

/* ---------- formatação em linguagem simples ---------- */
const nf = (v: number, max = 1) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: max }).format(v);

export function fmtLitros(l: number): string {
  l = Number(l) || 0;
  if (l >= 1e6) return `${nf(l / 1e6)} ${l >= 2e6 ? 'milhões' : 'milhão'} de litros`;
  if (l >= 1e3) return `${nf(l / 1e3, 0)} mil litros`;
  return `${nf(l, 0)} litros`;
}

export function haQuanto(data: Date | number | null | undefined): string {
  if (!data || new Date(data).getTime() <= 0) return 'há muito tempo';
  const s = (Date.now() - new Date(data).getTime()) / 1000;
  if (s < 90) return 'agora há pouco';
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'ontem' : `há ${d} dias`;
}

export function saudacao(): string {
  const h = new Date().getHours();
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
