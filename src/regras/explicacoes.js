// Explicação curada de cada projeto votado (data/referencia/votacoes-explicadas.json). Fato, não opinião.
import { chaveProjeto } from './votos.js';
import { normalizar } from '../util/texto.js';

export const TEMAS = {
  saude: 'Saúde', educacao: 'Educação', transito: 'Trânsito e mobilidade', obras: 'Obras e urbanismo',
  'meio-ambiente': 'Meio ambiente', seguranca: 'Segurança', assistencia: 'Assistência social',
  'cultura-esporte': 'Cultura, esporte e lazer', financas: 'Finanças e impostos', administracao: 'Administração e servidores',
  homenagem: 'Homenagem', outros: 'Outros',
};
const ADJETIVO = /\b(importante|polemic|polêmic|excelente|brilhante|absurd|vergonh)/i;
const MAX_RESUMO = 320;

export function validarExplicacoes(arq) {
  const erros = [];
  for (const [chave, x] of Object.entries((arq && arq.projetos) || {})) {
    if (!x || !String(x.resumo || '').trim()) { erros.push(`${chave}: resumo vazio.`); continue; }
    if (x.resumo.length > MAX_RESUMO) erros.push(`${chave}: resumo com mais de ${MAX_RESUMO} caracteres.`);
    if (ADJETIVO.test(x.resumo)) erros.push(`${chave}: resumo com adjetivo de valor.`);
    if (!TEMAS[x.tema]) erros.push(`${chave}: tema "${x.tema}" fora da lista.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.conferidoEm || ''))) erros.push(`${chave}: conferidoEm deve ser AAAA-MM-DD.`);
  }
  return erros;
}

// Dois projetos podem ter o mesmo rótulo no PDF (ex.: duas "Emenda Modificativa nº 01/2026"): para eles a chave leva
// também o começo da ementa ("<rótulo> | <ementa>"), que vale antes da chave só pelo rótulo.
export const chaveComEmenta = (rotulo, ementa) => `${chaveProjeto(rotulo)} | ${normalizar(ementa).slice(0, 50)}`;
export function explicacaoDe(arq, rotulo, ementa = '') {
  const p = arq && arq.projetos;
  if (!p) return null;
  return (ementa && p[chaveComEmenta(rotulo, ementa)]) || p[chaveProjeto(rotulo)] || null;
}
export const semExplicacao = (arq, projetos) => projetos.filter((p) => !explicacaoDe(arq, p.rotulo, p.ementa)).map((p) => p.rotulo);
