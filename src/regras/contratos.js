import { limparNomeEmpresa } from '../util/texto.js';

export const MODALIDADES = {
  1: 'Leilão eletrônico', 2: 'Diálogo competitivo', 3: 'Concurso', 4: 'Concorrência eletrônica', 5: 'Concorrência presencial',
  6: 'Pregão eletrônico', 7: 'Pregão presencial', 8: 'Dispensa', 9: 'Inexigibilidade', 10: 'Manifestação de interesse',
  11: 'Pré-qualificação', 12: 'Credenciamento', 13: 'Leilão presencial',
};
export const SEM_DISPUTA = [8, 9];
const centavos = (v) => Math.round(v * 100) / 100;
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function resumirContratacoes(lista) {
  const porModalidade = {};
  const total = { quantidade: 0, valor: 0 };
  const semDisputa = { quantidade: 0, valor: 0 };
  let semHomologado = 0;
  for (const c of lista) {
    const id = Number(c.modalidadeId);
    // Só o valor homologado entra nos valores; sem homologação conta apenas na quantidade.
    const homologado = Number(c.valorTotalHomologado) > 0;
    const valor = homologado ? Number(c.valorTotalHomologado) : 0;
    if (!homologado) semHomologado++;
    const m = (porModalidade[id] ??= { nome: MODALIDADES[id] || c.modalidadeNome || `Modalidade ${id}`, quantidade: 0, valor: 0 });
    m.quantidade++; m.valor += valor;
    total.quantidade++; total.valor += valor;
    if (SEM_DISPUTA.includes(id)) { semDisputa.quantidade++; semDisputa.valor += valor; }
  }
  for (const m of Object.values(porModalidade)) m.valor = centavos(m.valor);
  return {
    porModalidade,
    total: { quantidade: total.quantidade, valor: centavos(total.valor) },
    semDisputa: { quantidade: semDisputa.quantidade, valor: centavos(semDisputa.valor), pctQuantidade: pct(semDisputa.quantidade, total.quantidade), pctValor: pct(semDisputa.valor, total.valor) },
    semHomologado: { quantidade: semHomologado },
  };
}

// Ranking só com CNPJ; fornecedor com CPF entra apenas nos totais.
export function resumirContratos(lista, n = 10) {
  const por = new Map();
  let valor = 0;
  let quantidade = 0;
  const empenhos = { quantidade: 0, valor: 0 };
  // Tipos que entram como "contrato" (termo inicial, comodato, arrendamento...): o site explica a conta.
  const porTipo = {};
  for (const c of lista) {
    const v = Number(c.valorGlobal) || 0;
    // Empenho não é contrato: fica fora do total e do ranking, em campo próprio.
    if (c.tipoContrato?.nome === 'Empenho') { empenhos.quantidade++; empenhos.valor += v; continue; }
    quantidade++;
    valor += v;
    const tipo = c.tipoContrato?.nome || 'Sem tipo';
    porTipo[tipo] = (porTipo[tipo] || 0) + 1;
    const doc = String(c.niFornecedor ?? '').replace(/\D/g, '');
    if (doc.length !== 14) continue;
    const e = por.get(doc) ?? { cnpj: doc, nome: limparNomeEmpresa(c.nomeRazaoSocialFornecedor), valor: 0, contratos: 0 };
    e.valor += v; e.contratos++;
    por.set(doc, e);
  }
  const top = [...por.values()].sort((a, b) => b.valor - a.valor).slice(0, n).map((e) => ({ ...e, valor: centavos(e.valor) }));
  return { quantidade, valor: centavos(valor), porTipo, empenhos: { quantidade: empenhos.quantidade, valor: centavos(empenhos.valor) }, top };
}

// Coleta incremental: entre uma coleta e outra fica guardado só o que os resumos usam, por número de controle do PNCP.
// Contratação: [modalidade, valor homologado]. Contrato: [tipo, valor global, CNPJ, nome]; pessoa física sem nome nem documento.
export const registroContratacao = (c) => [Number(c.modalidadeId), Number(c.valorTotalHomologado) || 0];
export function registroContrato(c) {
  const doc = String(c.niFornecedor ?? '').replace(/\D/g, '');
  const pj = doc.length === 14;
  return [c.tipoContrato?.nome || '', Number(c.valorGlobal) || 0, pj ? doc : '', pj ? limparNomeEmpresa(c.nomeRazaoSocialFornecedor) : ''];
}

// Resumo de um ano (o que o site mostra) a partir dos registros guardados. `ate`: último dia completo.
export function resumirRegistros(r, coletadoEm) {
  const cd = Object.values(r.contratacoes || {}).map(([modalidadeId, valorTotalHomologado]) => ({ modalidadeId, valorTotalHomologado }));
  const ct = Object.values(r.contratos || {}).map(([nome, valorGlobal, niFornecedor, nomeRazaoSocialFornecedor]) => ({ tipoContrato: nome ? { nome } : null, valorGlobal, niFornecedor, nomeRazaoSocialFornecedor }));
  return { contratacoes: resumirContratacoes(cd), contratos: resumirContratos(ct), coletadoEm, ate: r.ate || null };
}

export function diaAnterior(dia) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Próxima janela de coleta de um ano (datas aaaa-mm-dd, até ontem: dia fechado, a paginação não muda no meio).
// Sem registros: carga do ano pela data de publicação. Com registros: o que foi publicado ou alterado desde o último
// dia coletado (inclusive), para pegar também homologações e aditivos. null = nada a fazer hoje.
export function novaJanela(r, ano, ontem) {
  if (r && r.ate) return r.ate >= ontem ? null : { modo: 'atualizacao', desde: r.ate, fim: ontem, feitas: [], parte: null };
  const fim = ontem < `${ano}-12-31` ? ontem : `${ano}-12-31`;
  return fim < `${ano}-01-01` ? null : { modo: 'publicacao', desde: `${ano}-01-01`, fim, feitas: [], parte: null };
}

// Um registro por linha: o arquivo muda pouco de uma coleta para outra (diff pequeno no repositório).
export function serializarRegistros(reg) {
  const par = ([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`;
  const mapa = (m) => `{\n${Object.entries(m || {}).map(par).join(',\n')}\n}`;
  const anos = Object.entries(reg || {}).map(([ano, { contratacoes, contratos, ...resto }]) =>
    `${JSON.stringify(ano)}:{${[...Object.entries(resto).map(par), `"contratacoes":${mapa(contratacoes)}`, `"contratos":${mapa(contratos)}`].join(',')}}`);
  return `{${anos.join(',\n')}}\n`;
}
