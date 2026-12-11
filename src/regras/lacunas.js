import { ANO_INICIO } from '../config.js';

// Dados que faltam na fonte: mês sem dado, mês que a fonte publicou só em parte, ou mês muito abaixo dos vizinhos.
// Regras puras. O registro fica em data/processado/lacunas.json: o robô grava as datas (primeiro registro e resolução);
// a conferência na fonte (origem, data, endereço e o que a fonte mostra) é preenchida à mão.
// Só lacuna conferida, com origem "fonte", aparece no site.

// atraso: meses que a fonte pode levar para publicar. O mês corrente menos `atraso` já é esperado.
export const SERIES = {
  'folha-camara': { orgao: 'Câmara Municipal de Salto', nome: 'Folha de pagamento da Câmara', fonte: 'https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=839:8', atraso: 2 },
  'despesas-tce': { orgao: 'Prefeitura de Salto, Câmara e SAAE', nome: 'Despesas pagas, pela API do TCE-SP', fonte: 'https://transparencia.tce.sp.gov.br/', atraso: 3 },
};
export const ORIGENS = ['fonte', 'coleta', 'a conferir'];

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

export function mesMenos(aaaamm, n) {
  const [a, m] = aaaamm.split('-').map(Number);
  const t = a * 12 + (m - 1) - n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export function mesesEntre(inicio, fim) {
  const lista = [];
  for (let m = inicio; m <= fim; m = mesMenos(m, -1)) lista.push(m);
  return lista;
}

const mediana = (lista) => {
  const o = [...lista].sort((a, b) => a - b);
  const meio = o.length >> 1;
  return o.length % 2 ? o[meio] : (o[meio - 1] + o[meio]) / 2;
};

// valores: { 'AAAA-MM': número }. incompletos: meses que a fonte publicou só em parte (o coletor já sabe quais).
// Devolve [{ mes, tipo }], tipo = 'sem dado' | 'incompleto' | 'abaixo' (menos que `fracao` da mediana dos vizinhos).
export function lacunasDaSerie(valores, { inicio, fim, incompletos = [], fracao = 0.5, janela = 2 } = {}) {
  const parciais = new Set(incompletos);
  const meses = mesesEntre(inicio, fim);
  const bom = (m) => Number.isFinite(valores[m]) && !parciais.has(m);
  const saida = [];
  meses.forEach((m, i) => {
    if (parciais.has(m)) { saida.push({ mes: m, tipo: 'incompleto' }); return; }
    if (!Number.isFinite(valores[m])) { saida.push({ mes: m, tipo: 'sem dado' }); return; }
    const vizinhos = [...meses.slice(Math.max(0, i - janela), i), ...meses.slice(i + 1, i + 1 + janela)].filter(bom).map((x) => valores[x]);
    if (vizinhos.length < 2) return;
    const referencia = mediana(vizinhos);
    if (referencia > 0 && valores[m] < referencia * fracao) saida.push({ mes: m, tipo: 'abaixo', valor: valores[m], referencia });
  });
  return saida;
}

// As séries mensais que o site já coleta, no formato de lacunasDaSerie.
export function seriesDe(d) {
  const folha = (d.camara && d.camara.folha && d.camara.folha.meses) || {};
  const total = (r) => Object.values(r.grupos).reduce((s, g) => s + g.total, 0);
  return {
    'folha-camara': { valores: Object.fromEntries(Object.entries(folha).map(([m, r]) => [m, total(r)])), incompletos: Object.keys(folha).filter((m) => folha[m].parcial) },
    'despesas-tce': { valores: (d.meta && d.meta.despesasMensais) || {}, incompletos: [] },
  };
}

// hoje: 'AAAA-MM-DD'. Série sem nenhum mês completo não é avaliada (nada a afirmar).
// O período vai do início do mandato até o último mês completo ou até o mês esperado pelo atraso, o que for mais novo.
export function detectarLacunas(d, hoje) {
  const avaliadas = [];
  const lacunas = [];
  for (const [serie, { valores, incompletos }] of Object.entries(seriesDe(d))) {
    const completos = Object.keys(valores).filter((m) => !incompletos.includes(m)).sort();
    if (!completos.length) continue;
    avaliadas.push(serie);
    const esperado = mesMenos(hoje.slice(0, 7), SERIES[serie].atraso);
    const ultimo = completos[completos.length - 1];
    for (const l of lacunasDaSerie(valores, { inicio: `${ANO_INICIO}-01`, fim: ultimo > esperado ? ultimo : esperado, incompletos })) lacunas.push({ serie, ...l });
  }
  return { avaliadas, lacunas };
}

const rotulo = (l) => `${SERIES[l.serie] ? SERIES[l.serie].nome : l.serie} de ${l.mes}`;
const ARQUIVO = 'data/processado/lacunas.json';

// Junta o registro salvo com o que foi detectado hoje. Lacuna nova entra "a conferir" com a data de hoje; a que deixou
// de ser detectada ganha resolvidaEm; a conferência feita à mão nunca é apagada. Série não avaliada fica como está.
export function conciliarLacunas(registro, { avaliadas, lacunas: detectadas }, hoje) {
  const salvas = registro && Array.isArray(registro.lacunas) ? registro.lacunas : [];
  const id = (l) => `${l.serie}|${l.mes}`;
  const vistas = new Map(detectadas.map((l) => [id(l), l]));
  const avisos = [];
  const lacunas = salvas.map((l) => {
    if (!avaliadas.includes(l.serie) || l.resolvidaEm) return l; // já resolvida: se voltar a faltar, entra como nova
    const agora = vistas.get(id(l));
    vistas.delete(id(l));
    if (!agora) {
      avisos.push(`Lacuna deixou de ser detectada: ${rotulo(l)}. O item saiu da lista "Dados que faltam"; conferir na fonte se o dado apareceu.`);
      return { ...l, resolvidaEm: hoje };
    }
    // O tipo mudou desde a conferência: o robô só anota em tipoAgora (o que foi preenchido à mão fica como está)
    // e o item sai do site até alguém conferir de novo e acertar o campo tipo.
    if (agora.tipo !== l.tipo) {
      avisos.push(`Lacuna mudou de "${l.tipo}" para "${agora.tipo}": ${rotulo(l)}. Conferir de novo na fonte e atualizar tipo, conferidaEm e oQueAFonteMostra em ${ARQUIVO}.`);
      return { ...l, tipoAgora: agora.tipo };
    }
    if ('tipoAgora' in l) { const { tipoAgora, ...resto } = l; return resto; }
    return l;
  });
  for (const l of vistas.values()) {
    lacunas.push({ serie: l.serie, orgao: SERIES[l.serie].orgao, mes: l.mes, tipo: l.tipo, origem: 'a conferir', primeiroRegistro: hoje, conferidaEm: null, evidencia: null, consulta: null, oQueAFonteMostra: null, resolvidaEm: null });
  }
  for (const l of lacunas) {
    if (!l.resolvidaEm && l.origem === 'a conferir') avisos.push(`Lacuna a conferir: ${rotulo(l)} (${l.tipo}). Conferir em ${SERIES[l.serie] ? SERIES[l.serie].fonte : 'fonte oficial'} e preencher origem, conferidaEm, evidencia e oQueAFonteMostra em ${ARQUIVO}.`);
  }
  lacunas.sort((a, b) => a.serie.localeCompare(b.serie) || a.mes.localeCompare(b.mes) || a.primeiroRegistro.localeCompare(b.primeiroRegistro));
  return { registro: { lacunas }, avisos };
}

const conferida = (l) => DIA.test(l.conferidaEm || '') && /^https:\/\//.test(l.evidencia || '') && Boolean(String(l.oQueAFonteMostra || '').trim());

export function validarLacunas(registro) {
  const lista = registro && Array.isArray(registro.lacunas) ? registro.lacunas : null;
  if (!lista) return ['o arquivo não tem a lista "lacunas"'];
  const erros = [];
  lista.forEach((l, i) => {
    const onde = `item ${i + 1} (${l && l.serie} ${l && l.mes})`;
    if (!l || !SERIES[l.serie]) { erros.push(`${onde}: série desconhecida`); return; }
    if (!MES.test(l.mes || '')) erros.push(`${onde}: mês inválido`);
    if (!ORIGENS.includes(l.origem)) erros.push(`${onde}: origem deve ser uma de: ${ORIGENS.join(', ')}`);
    if (!DIA.test(l.primeiroRegistro || '')) erros.push(`${onde}: primeiroRegistro sem data AAAA-MM-DD`);
    if (l.origem === 'fonte' && !conferida(l)) erros.push(`${onde}: origem "fonte" exige conferidaEm, evidencia (endereço https) e oQueAFonteMostra`);
  });
  return erros;
}

// O arquivo salvo tem a forma que conciliarLacunas espera? (Forma errada nunca é regravada: perderia a conferência.)
export const registroLegivel = (registro) => Boolean(registro) && Array.isArray(registro.lacunas)
  && registro.lacunas.every((l) => l && typeof l === 'object' && typeof l.serie === 'string' && typeof l.mes === 'string' && typeof l.primeiroRegistro === 'string');

// O que vai para o site: em aberto, falha da fonte, com a conferência completa e ainda válida (tipo não mudou).
export const lacunasPublicas = (registro) => (registro && Array.isArray(registro.lacunas) ? registro.lacunas : [])
  .filter((l) => l && SERIES[l.serie] && MES.test(l.mes || '') && l.origem === 'fonte' && !l.resolvidaEm && !l.tipoAgora && conferida(l) && DIA.test(l.primeiroRegistro || ''))
  .sort((a, b) => a.serie.localeCompare(b.serie) || a.mes.localeCompare(b.mes));

export const diasEmAberto = (l, hoje) => Math.round((Date.parse(l.resolvidaEm || hoje) - Date.parse(l.primeiroRegistro)) / 86400000);

// Trecho do conferencia.md: as lacunas em aberto, com os dias desde o primeiro registro (base para as cobranças).
export function relatorioLacunas(registro, hoje) {
  const abertas = (registro && Array.isArray(registro.lacunas) ? registro.lacunas : []).filter((l) => !l.resolvidaEm);
  if (!abertas.length) return '\n## Dados que faltam na fonte\n\nNenhuma lacuna em aberto.\n';
  return `\n## Dados que faltam na fonte\n\n${abertas.map((l) => `- ${rotulo(l)}: ${l.tipo}; origem ${l.origem}; ${diasEmAberto(l, hoje)} dias desde o primeiro registro (${l.primeiroRegistro})${l.conferidaEm ? `; conferida em ${l.conferidaEm}` : ''}`).join('\n')}\n`;
}
