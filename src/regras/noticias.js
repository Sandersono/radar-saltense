import { limparHtml, ocultarDocumentos } from '../util/texto.js';

// Notícias da Prefeitura: só título, dia e link do que ela publica no próprio site. É aviso do que aconteceu,
// nunca fonte de número: os números do Radar vêm do TCE-SP, do Tesouro Nacional e do PNCP.
export const SITE_PREFEITURA = 'https://salto.sp.gov.br/';
export const MAX_NOTICIAS = 40;

const LICITACAO = /^(edital|preg[ãa]o|concorr[êe]ncia|comunicado de|aviso de|chamamento|dispensa|leil[ãa]o|retifica[çc][ãa]o|errata)/i;

// O WordPress manda o título com entidades numéricas (&#8211; é o travessão).
const decodificar = (s) => String(s ?? '').replace(/&#(?:x([0-9a-f]+)|(\d+));/gi, (tudo, hex, dec) => {
  const n = hex ? parseInt(hex, 16) : Number(dec);
  return n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
});

export function lerNoticias(posts) {
  if (!Array.isArray(posts)) return [];
  const vistos = new Set();
  return posts
    .map((p) => ({ data: String((p && p.date) || '').slice(0, 10), titulo: ocultarDocumentos(limparHtml(decodificar(p && p.title && p.title.rendered))), url: String((p && p.link) || '') }))
    .filter((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.data) && n.titulo && n.url.startsWith(SITE_PREFEITURA) && !vistos.has(n.url) && vistos.add(n.url))
    .map((n) => ({ ...n, tipo: LICITACAO.test(n.titulo) ? 'licitacao' : 'noticia' }))
    .sort((a, b) => b.data.localeCompare(a.data))
    .slice(0, MAX_NOTICIAS);
}

// Fica com a leitura mais nova; em empate, vale o segundo argumento.
export function escolherNoticias(a, b) {
  if (!a || !a.itens) return b && b.itens ? b : null;
  if (!b || !b.itens) return a;
  return String(b.coletadoEm) >= String(a.coletadoEm) ? b : a;
}
