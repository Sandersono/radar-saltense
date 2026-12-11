// Regras puras sobre o que o TSE publica de cada candidatura (DivulgaCandContas) e sobre os atos do Executivo na Câmara.
// Nada daqui guarda CPF, título de eleitor, e-mail, data de nascimento nem a descrição dos bens (pode trazer endereço e placa).

const MINUSCULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
// "JOSÉ DA SILVA" -> "José da Silva" (o TSE publica os nomes em maiúsculas).
export const nomeProprio = (t) => String(t || '').toLowerCase().split(/\s+/).filter(Boolean)
  .map((w, i) => (i > 0 && MINUSCULAS.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');

const centavos = (v) => Math.round(v * 100) / 100;
const rotuloTipo = (t) => {
  const s = String(t || 'Sem tipo informado').trim();
  return s === s.toUpperCase() ? s[0] + s.slice(1).toLowerCase() : s;
};

// Bens de uma candidatura: total, quantidade e soma por tipo. A descrição de cada bem fica de fora.
export function resumirBens(bens = []) {
  const porTipo = new Map();
  for (const b of bens) {
    const t = rotuloTipo(b.descricaoDeTipoDeBem);
    porTipo.set(t, (porTipo.get(t) || 0) + (Number(b.valor) || 0));
  }
  return {
    total: centavos(bens.reduce((s, b) => s + (Number(b.valor) || 0), 0)),
    itens: bens.length,
    porTipo: [...porTipo].map(([tipo, valor]) => ({ tipo, valor: centavos(valor) })).sort((a, b) => b.valor - a.valor || a.tipo.localeCompare(b.tipo, 'pt-BR')),
  };
}

// Página da candidatura no DivulgaCandContas (padrão conferido no navegador).
export const linkCandidato = ({ ano, idEleicao, sgUe, id }) => `https://divulgacandcontas.tse.jus.br/divulga/#/candidato/SUDESTE/SP/${idEleicao}/${id}/${ano}/${sgUe}`;

// j: resposta de candidatura/buscar; e: item de eleicoesAnteriores (ano, eleição, local, cargo e partido).
export function resumirEleicao(j = {}, e = {}) {
  const ano = Number(e.nrAno);
  return {
    ano,
    cargo: e.cargo || (j.cargo && j.cargo.nome) || '',
    local: nomeProprio(e.local || ''),
    partido: e.partido || (j.partido && j.partido.sigla) || '',
    coligacao: nomeProprio(j.nomeColigacao || ''),
    resultado: j.descricaoTotalizacao || e.situacaoTotalizacao || '',
    registro: j.descricaoSituacao || '',
    link: linkCandidato({ ano, idEleicao: e.idEleicao, sgUe: e.sgUe, id: e.id }),
    bens: resumirBens(j.bens || []),
  };
}

// Votos de um cargo na apuração do TSE (lista `cand` do arquivo de resultados): por SQ_CANDIDATO, os votos, o
// percentual dos votos válidos, a posição pela votação (empate divide a posição) e quantas candidaturas havia.
export function resumirVotos(cands = []) {
  const lista = cands.map((c) => ({ sq: String(c.sqcand), votos: Number(c.vap), pct: Number(String(c.pvap).replace(',', '.')) })).filter((c) => Number.isFinite(c.votos));
  return new Map(lista.map((c) => [c.sq, { votos: c.votos, pct: c.pct, posicao: 1 + lista.filter((o) => o.votos > c.votos).length, candidaturas: lista.length }]));
}

// Resultado de uma candidatura sem palavra com gênero ("Eleito" vira "se elegeu"). "Concorrendo" não é resultado
// (candidatura que não chegou à apuração) e sai vazio; texto desconhecido passa como o TSE publica.
export function resultadoNeutro(texto) {
  const t = String(texto || '').trim();
  if (/^concorrendo$/i.test(t)) return '';
  if (/^n[ãa]o eleit[oa]$/i.test(t)) return 'não se elegeu';
  const m = t.match(/^eleit[oa](?: por (qp|m[ée]dia))?$/i);
  if (!m) return t;
  return m[1] ? `se elegeu por ${/^qp$/i.test(m[1]) ? 'quociente partidário' : 'média'}` : 'se elegeu';
}

// Resultado de um projeto, lido do campo "solução" da ficha oficial da Câmara (vale a última frase "Projeto ...").
// 'aprovado' = aprovado em reunião do plenário; 'comissao' = a ficha registra a aprovação em reunião de comissão;
// 'sem' = campo vazio; 'outro' = há texto, mas sem "Projeto aprovado/rejeitado/retirado" (ex.: votação artigo a artigo).
export function resultadoProjeto(solucao) {
  const t = String(solucao || '').trim();
  if (!t) return 'sem';
  const m = [...t.matchAll(/Projeto\s+(aprovad|rejeitad|retirad)/gi)];
  if (!m.length) return 'outro';
  const ultimo = m[m.length - 1];
  const tipo = { aprovad: 'aprovado', rejeitad: 'rejeitado', retirad: 'retirado' }[ultimo[1].toLowerCase()];
  if (tipo !== 'aprovado') return tipo;
  // Só a frase dessa votação: vai até a próxima frase sobre emenda, veto ou outro projeto.
  const resto = t.slice(ultimo.index + ultimo[0].length);
  const fim = resto.search(/\b(Projeto|Veto|Emenda)\b/);
  return /Reuni[ãa]o[^.]*Comiss[ãa]o/i.test(fim < 0 ? resto : resto.slice(0, fim)) ? 'comissao' : 'aprovado';
}

// Veto votado pela Câmara: 'mantido' ("veto mantido" ou "veto aprovado"), 'derrubado' ("veto rejeitado"),
// 'parte' (as duas coisas no mesmo projeto) ou null (a ficha não fala em votação de veto).
export function resultadoVeto(solucao) {
  const m = [...String(solucao || '').matchAll(/veto\s+(mantido|aprovado|rejeitado)/gi)].map((x) => (x[1].toLowerCase() === 'rejeitado' ? 'derrubado' : 'mantido'));
  if (!m.length) return null;
  return m.every((x) => x === m[0]) ? m[0] : 'parte';
}

export const doExecutivo = (p) => (p.autores || []).some((a) => /^Prefeitura\b/i.test(String(a).trim()));

// Projetos que a Prefeitura enviou à Câmara e projetos (de qualquer autor) com veto já votado, do mais novo ao mais velho.
export function atosDoExecutivo(proposituras = []) {
  const porData = (a, b) => String(b.p.data || '').localeCompare(String(a.p.data || ''));
  const projetos = proposituras.filter(doExecutivo).map((p) => ({ p, resultado: resultadoProjeto(p.solucao) })).sort(porData);
  const vetos = proposituras.map((p) => ({ p, resultado: resultadoVeto(p.solucao) })).filter((x) => x.resultado).sort(porData);
  return { projetos, vetos };
}
