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

// Valor lançado errado no PNCP (dossiê do auditor de 24/12/2026, B-C4). O número da fonte não é trocado por outro:
// o registro sai da soma e do ranking, e o site mostra o valor publicado, o motivo e os links. A regra só vale enquanto
// o PNCP mostrar exatamente esse valor; corrigido lá, o contrato volta sozinho para a conta.
export const VALORES_ERRADOS = [
  {
    id: '46634507000106-2-000697/2024', numero: '697/2024', ano: '2025', cnpj: '24281268000107', empresa: 'AUTO MECANICA BARROS LTDA',
    objeto: 'manutenção de um Fiat Uno 2012', valorPublicado: 18112024, assinatura: '2024-11-18', conferidoEm: '2026-12-24',
    compra: { numero: '759/2024', estimado: 1581.85, url: 'https://pncp.gov.br/app/editais/46634507000106/2024/759' },
    url: 'https://pncp.gov.br/app/contratos/46634507000106/2024/697',
  },
];
export const valorErrado = (id, valor) => VALORES_ERRADOS.find((e) => e.id === id && Math.abs((Number(valor) || 0) - e.valorPublicado) < 0.005) || null;

// Ranking só com CNPJ; fornecedor com CPF entra apenas nos totais.
export function resumirContratos(lista, n = 10) {
  const por = new Map();
  let valor = 0;
  let quantidade = 0;
  const empenhos = { quantidade: 0, valor: 0 };
  // Tipos como o PNCP traz (termo inicial, comodato, arrendamento...). O site não mostra: o tipo vem lançado errado
  // em parte dos registros (dossiê de 24/12/2026, B-C5).
  const porTipo = {};
  const foraDaConta = [];
  for (const c of lista) {
    const v = Number(c.valorGlobal) || 0;
    // Empenho não é contrato: fica fora do total e do ranking, em campo próprio.
    if (c.tipoContrato?.nome === 'Empenho') { empenhos.quantidade++; empenhos.valor += v; continue; }
    if (valorErrado(c.numeroControlePNCP, v)) { foraDaConta.push(c.numeroControlePNCP); continue; }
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
  return { quantidade, valor: centavos(valor), porTipo, empenhos: { quantidade: empenhos.quantidade, valor: centavos(empenhos.valor) }, top, foraDaConta };
}

// Resumo já salvo sem os números de controle (ex.: 2025, que não é mais recoletado): desconta o registro de valor errado
// da soma e do ranking uma vez só (foraDaConta marca). A empresa sai do ranking se, sem esse valor, ficar abaixo das
// outras listadas (a posição dela entre as não listadas é desconhecida). Não mexe no arquivo salvo: só no que o site mostra.
export function descontarValoresErrados(porAno) {
  const saida = { ...(porAno || {}) };
  for (const e of VALORES_ERRADOS) {
    const x = saida[e.ano];
    const ct = x && x.contratos;
    if (!ct || (ct.foraDaConta || []).includes(e.id)) continue;
    const alvo = (ct.top || []).find((t) => t.cnpj === e.cnpj);
    if (!alvo || alvo.valor < e.valorPublicado) continue;
    const resto = ct.top.filter((t) => t !== alvo);
    const novo = { ...alvo, valor: centavos(alvo.valor - e.valorPublicado), contratos: alvo.contratos - 1 };
    const fica = novo.contratos > 0 && (!resto.length || novo.valor >= Math.min(...resto.map((t) => t.valor)));
    saida[e.ano] = {
      ...x,
      contratos: {
        ...ct, quantidade: ct.quantidade - 1, valor: centavos(ct.valor - e.valorPublicado),
        top: [...resto, ...(fica ? [novo] : [])].sort((a, b) => b.valor - a.valor), foraDaConta: [...(ct.foraDaConta || []), e.id],
      },
    };
  }
  return saida;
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
  const ct = Object.entries(r.contratos || {}).map(([numeroControlePNCP, [nome, valorGlobal, niFornecedor, nomeRazaoSocialFornecedor]]) => ({ numeroControlePNCP, tipoContrato: nome ? { nome } : null, valorGlobal, niFornecedor, nomeRazaoSocialFornecedor }));
  return { contratacoes: resumirContratacoes(cd), contratos: resumirContratos(ct), coletadoEm, ate: r.ate || null };
}

export function diaAnterior(dia) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Próxima janela de coleta de um ano (datas aaaa-mm-dd, até ontem: dia fechado, a paginação não muda no meio).
// Sem registros: carga do ano pela data de publicação. Com registros: o que foi publicado ou alterado desde 2 dias antes
// do último dia coletado, para pegar também homologações e aditivos. A busca do PNCP demora a mostrar o que entrou:
// o contrato 1194/2026, publicado em 23/12/2026 às 12:04, não aparecia na busca às 3h do dia 24. null = nada a fazer hoje.
export const REVER_DIAS = 2;
export function novaJanela(r, ano, ontem) {
  if (r && r.ate) {
    if (r.ate >= ontem) return null;
    let desde = r.ate;
    for (let i = 0; i < REVER_DIAS; i++) desde = diaAnterior(desde);
    return { modo: 'atualizacao', desde, fim: ontem, feitas: [], parte: null };
  }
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
