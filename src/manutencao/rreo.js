// Verificação mensal: os totais de dinheiro do site batem com o RREO que a Prefeitura entrega ao Tesouro Nacional?
// É um caminho diferente do robô (que soma a API do TCE-SP e a matriz MSC): o RREO é o relatório fiscal bimestral.
// Compara só quando o período é o mesmo (último mês do site = fim do bimestre do RREO); fora disso, só registra.
// Ver OPERACAO.md, seção 11. Não mexe no site: só abre, comenta ou fecha o issue "manutencao-rreo".
import { fileURLToPath } from 'node:url';
import { SICONFI_RREO, IBGE_SALTO } from '../config.js';
import { buscarJson, montarCorpo, publicar, lerJson, agoraIso } from './comum.js';

// Tolerâncias: impostos batem ao centavo (até R$ 10 por arredondamento); totais até 1% (o próprio RREO às vezes
// conta duas vezes receitas entre órgãos, como em 2026, 5º bimestre, R$ 1,1 milhão).
export const TOLERANCIA_IMPOSTO = 10;
export const TOLERANCIA_TOTAL = 0.01;
const A3 = { IPTULiquidoExcetoTransferenciasEFUNDEB: 'iptu', ISSLiquidoExcetoTransferenciasEFUNDEB: 'iss', ITBILiquidoExcetoTransferenciasEFUNDEB: 'itbi', IRRFLiquidoExcetoTransferenciasEFUNDEB: 'ir' };
const NOMES = { iptu: 'IPTU', iss: 'ISS', itbi: 'ITBI', ir: 'Imposto de Renda retido', receita: 'Receita total (com intraorçamentárias)', empenhada: 'Despesa empenhada', liquidada: 'Despesa liquidada', paga: 'Despesa paga' };
const reais = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const urlRreo = (ano, bimestre, anexo) => `${SICONFI_RREO}?an_exercicio=${ano}&nr_periodo=${bimestre}&co_tipo_demonstrativo=RREO&no_anexo=RREO-Anexo%20${anexo}&id_ente=${IBGE_SALTO}`;

// Anexo 3 (RCL): colunas <MR> (mês do fim do bimestre), <MR-1>, ... -> soma de janeiro até `mesFinal` do ano.
export function impostosAnexo3(itens, ano, mesFinal) {
  const soma = { iptu: 0, iss: 0, itbi: 0, ir: 0 };
  for (const i of itens || []) {
    const k = A3[i.cod_conta];
    const m = String(i.coluna || '').match(/^<MR(?:-(\d+))?>$/);
    if (!k || !m) continue;
    const mes = mesFinal - Number(m[1] || 0);
    if (mes >= 1) soma[k] += Number(i.valor) || 0; // mês <= 0 é do ano anterior
  }
  return soma;
}

// Anexo 1: totais acumulados até o bimestre.
export function totaisAnexo1(itens) {
  const achar = (conta, coluna) => (itens || []).find((i) => i.cod_conta === conta && coluna.test(String(i.coluna)));
  const v = (x) => (x ? Number(x.valor) : null);
  return {
    receita: v(achar('TotalReceitas', /^Até o Bimestre/)),
    empenhada: v(achar('TotalDespesas', /EMPENHADAS ATÉ O BIMESTRE/)),
    liquidada: v(achar('TotalDespesas', /LIQUIDADAS ATÉ O BIMESTRE/)),
    paga: v(achar('TotalDespesas', /PAGAS ATÉ O BIMESTRE/)),
  };
}

// dados: data/processado/dados.json; rreo: { ano, bimestre, anexo1, anexo3 } (itens). Devolve { precisa, linhas }.
export function avaliarRreo(dados, rreo) {
  const mesFinal = rreo.bimestre * 2;
  const periodo = `janeiro a ${['', 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][mesFinal]} de ${rreo.ano}`;
  const fim = `${rreo.ano}-${String(mesFinal).padStart(2, '0')}`;
  const comparacoes = [];
  const r = dados.receitas;
  if (r && r.ultimoMesOficial === fim) {
    const a3 = impostosAnexo3(rreo.anexo3, rreo.ano, mesFinal);
    for (const k of ['iptu', 'iss', 'itbi', 'ir']) comparacoes.push({ k, site: (r.tiposAno || {})[k] || 0, rreo: a3[k], tol: TOLERANCIA_IMPOSTO });
    const t = totaisAnexo1(rreo.anexo1);
    const receitaSite = Object.values(r.gruposAno || {}).reduce((s, x) => s + x, 0) + (r.foraAno || 0);
    if (t.receita !== null) comparacoes.push({ k: 'receita', site: receitaSite, rreo: t.receita, rel: true });
  }
  const o = dados.origem && dados.origem.anos && dados.origem.anos[rreo.ano];
  if (o && Number(o.mes) === mesFinal && o.despesa) {
    const t = totaisAnexo1(rreo.anexo1);
    for (const k of ['empenhada', 'liquidada', 'paga']) if (t[k] !== null && o.despesa[k] != null) comparacoes.push({ k, site: o.despesa[k], rreo: t[k], rel: true });
  }
  const fonte = `Consulta: ${urlRreo(rreo.ano, rreo.bimestre, '01')} e ${urlRreo(rreo.ano, rreo.bimestre, '03')}`;
  if (!comparacoes.length) {
    return { precisa: false, comparou: false, linhas: [`ℹ Sem período em comum: o RREO mais novo é de ${periodo}; o site está em ${(r && r.ultimoMesOficial) || '?'} (receitas) e ${o ? `${rreo.ano}-${String(o.mes).padStart(2, '0')}` : '?'} (despesas). Nada a comparar neste mês.`, `- ${fonte}`] };
  }
  const fora = comparacoes.filter((c) => {
    const dif = Math.abs(c.site - c.rreo);
    return c.rel ? dif > TOLERANCIA_TOTAL * Math.abs(c.rreo) : dif > c.tol;
  });
  const linha = (c) => `- ${NOMES[c.k]}: site ${reais(c.site)}; RREO ${reais(c.rreo)}; diferença ${reais(Math.abs(c.site - c.rreo))}${c.rreo ? ` (${((Math.abs(c.site - c.rreo) / Math.abs(c.rreo)) * 100).toFixed(2).replace('.', ',')}%)` : ''}`;
  if (!fora.length) return { precisa: false, linhas: [`✅ Os números de ${periodo} batem com o RREO.`, ...comparacoes.map(linha), `- ${fonte}`] };
  return {
    precisa: true,
    linhas: [
      `⚠️ **Números de ${periodo} diferentes do RREO entregue ao Tesouro Nacional.**`,
      '',
      ...fora.map(linha),
      '',
      'Dentro da tolerância:',
      ...comparacoes.filter((c) => !fora.includes(c)).map(linha),
      '',
      `- ${fonte}`,
      '',
      '**O que fazer:** abrir as duas fontes (TCE-SP e RREO) do mesmo período. Se a Prefeitura reenviou um dos relatórios, a diferença some sozinha. Se for regra do site, corrigir a regra e explicar na página. Tolerâncias: impostos até R$ 10; totais até 1%.',
    ],
  };
}

// Bimestre mais novo do ano com Anexo 1 publicado (6 a 1); se o ano ainda não tem, o do ano anterior.
async function rreoMaisNovo(ano) {
  for (const a of [ano, ano - 1]) {
    for (let b = 6; b >= 1; b--) {
      const anexo1 = (await buscarJson(urlRreo(a, b, '01'))).items || [];
      if (!anexo1.length) continue;
      const anexo3 = (await buscarJson(urlRreo(a, b, '03'))).items || [];
      return { ano: a, bimestre: b, anexo1, anexo3 };
    }
  }
  throw new Error('nenhum RREO de Salto encontrado no SICONFI para este ano nem para o anterior');
}

async function principal() {
  const agora = agoraIso();
  const dados = await lerJson('data/processado/dados.json');
  const ano = Number((dados.receitas && dados.receitas.anoAtual) || new Date(agora).getUTCFullYear());
  const rreo = await rreoMaisNovo(ano);
  const { precisa, linhas, comparou } = avaliarRreo(dados, rreo);
  const corpo = montarCorpo(agora, linhas);
  console.log(corpo);
  // Sem período em comum nada foi comparado: o issue aberto (se houver) fica como está.
  if (comparou === false) return;
  await publicar({ nome: 'rreo', titulo: `Manutenção: números do site diferentes do RREO (${rreo.bimestre}º bimestre de ${rreo.ano})`, texto: corpo, precisa, agora });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await principal();
