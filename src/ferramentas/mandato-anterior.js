// Raio-X de um mandato encerrado (piloto: 2021 a 2024). Junta, das mesmas fontes oficiais do site:
//   - quem governou e quem foi vereador: eleitos de 2020 no TSE (DivulgaCandContas), com os bens só por tipo e valor;
//   - a Câmara: propostas por vereador no portal de proposituras;
//   - o dinheiro: receitas e despesas pagas, mês a mês, no TCE-SP.
// Grava data/referencia/mandato-2021-2024.json. Uso: node src/ferramentas/mandato-anterior.js
// As cópias brutas ficam fora do repositório (data/bruto/proposituras-<ano>.json e data/bruto/historico/) e são
// reaproveitadas; para ler tudo de novo, apague esses arquivos antes de rodar.
import { writeFile } from 'node:fs/promises';
import { UA, APEX, CAMARA, TCE_RECEITAS, TCE_DESPESAS } from '../config.js';
import { coletarProposituras } from '../coleta/proposituras.js';
import { baixar, baixarComCache } from '../coleta/http.js';
import { itensDoPdf } from '../pdf.js';
import { lerCard } from '../regras/apex.js';
import { criarCasador } from '../regras/nomes.js';
import { linkCategoriaAno, linksPdfPresenca } from '../regras/presenca-html.js';
import { lerPresenca } from '../regras/presenca-pdf.js';
import { resumirLegislatura, resumirPresencas } from '../regras/mandato.js';
import { resumirEleicao, nomeProprio } from '../regras/tse.js';
import { resumirReceitas } from '../regras/receitas.js';
import { resumirDespesas, grupoFornecedor } from '../regras/despesas.js';
import { normalizar } from '../util/texto.js';

const MANDATO = { inicio: 2021, fim: 2024, eleicao: { nrAno: 2020, idEleicao: '2030402020', sgUe: '70050' } };
// Suplentes de 2020 que aparecem como autores de propostas no período (conferido no portal em 11/12/2026).
const SUPLENTES = ['Gideon Tavares', 'Michel Oliveira Rodrigues da Silva'];
// Grafias do portal que a regra de nomes não casa sozinha: pedaço do nome de urna no TSE ou abreviação da própria ficha.
const OUTROS_NOMES = {
  'vinicius-saudino-de-moraes': ['Saudino'],
  'edival-pereira-rosa': ['Preto'],
  'marcio-conrado': ['Conrado'],
  'ezequiel-de-souza-damasceno': ['Ezequiel de S. Damaceno (Kiel'],
  'jose-benedito-de-carvalho': ['Macia'], // erro de digitação de "Macaia" na ficha 28540
  // Grafias do PDF de votações: sobrenome ou apelido sozinho e um erro de digitação ("Fabio Joge", 06/04/2021).
  'daniel-fraga-moreira-bertani': ['Bertani'],
  'michel-oliveira-rodrigues-da-silva': ['Chell'],
  'fabio-jorge-rodrigues': ['Fabio Joge'],
};
const SAIDA = `data/referencia/mandato-${MANDATO.inicio}-${MANDATO.fim}.json`;
const ANOS = Array.from({ length: MANDATO.fim - MANDATO.inicio + 1 }, (_, i) => MANDATO.inicio + i);

const TSE = 'https://divulgacandcontas.tse.jus.br/divulga/rest/v1/candidatura';
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
async function tse(caminho) {
  const r = await fetch(`${TSE}/${caminho}`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`TSE respondeu HTTP ${r.status} em ${caminho}.`);
  await pausa(400);
  return r.json();
}
const { nrAno, idEleicao, sgUe } = MANDATO.eleicao;
const listar = async (cargo) => (await tse(`listar/${nrAno}/${sgUe}/${idEleicao}/${cargo}/candidatos`)).candidatos || [];
const slug = (nome) => normalizar(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ehEleito = (c) => /^Eleito/.test(c.descricaoTotalizacao || '');

// Só o que resumirEleicao devolve: sem CPF, título, e-mail, nascimento nem a descrição dos bens.
async function pessoa(c, cargo) {
  const j = await tse(`buscar/${nrAno}/${sgUe}/${idEleicao}/candidato/${c.id}`);
  const e = resumirEleicao(j, { nrAno, idEleicao, sgUe, id: c.id, cargo, local: 'Salto' });
  return { id: slug(c.nomeCompleto), nome: nomeProprio(c.nomeCompleto), apelido: nomeProprio(c.nomeUrna), partido: e.partido, coligacao: e.coligacao, resultado: e.resultado, registro: e.registro, link: e.link, bens: e.bens };
}

// 1. Quem governou e quem foi vereador (TSE, eleição de 2020).
const [prefeitos, vices, candidatosVereador] = [await listar(11), await listar(12), await listar(13)];
const umEleito = (lista, cargo) => {
  const eleitos = lista.filter(ehEleito);
  if (eleitos.length !== 1) throw new Error(`TSE ${nrAno}: esperava 1 eleito para ${cargo}, vieram ${eleitos.length}.`);
  return eleitos[0];
};
const governo = { prefeito: await pessoa(umEleito(prefeitos, 'prefeito'), 'Prefeito'), vice: await pessoa(umEleito(vices, 'vice-prefeito'), 'Vice-prefeito') };
const vereadores = [];
for (const c of candidatosVereador.filter(ehEleito)) vereadores.push({ ...(await pessoa(c, 'Vereador')), suplente: false });
for (const nome of SUPLENTES) {
  const c = candidatosVereador.find((x) => normalizar(x.nomeCompleto) === normalizar(nome));
  if (!c) throw new Error(`Suplente "${nome}" não está na lista de candidatos a vereador de ${nrAno} no TSE.`);
  vereadores.push({ ...(await pessoa(c, 'Vereador')), suplente: true });
}

// 2. A Câmara: propostas do período, por vereador.
const brutos = await coletarProposituras(ANOS, new Date().getFullYear());
const vistos = new Set();
const props = [];
for (const ano of ANOS) {
  for (const c of brutos[ano] || []) {
    if (vistos.has(String(c.id))) continue;
    vistos.add(String(c.id));
    const p = lerCard(c);
    // A ficha 33025 junta dois autores com "E" maiúsculo ("CÍCERO E SAUDINO"), que a regra diária de nomes não separa.
    p.autores = (p.autores || []).flatMap((a) => a.split(/\s+E\s+/));
    if (p.data >=`${MANDATO.inicio}-01-01` && p.data <= `${MANDATO.fim}-12-31`) props.push(p);
  }
}
const camara = resumirLegislatura(props, vereadores, OUTROS_NOMES);
for (const v of vereadores) Object.assign(v, { propostas: camara.porVereador[v.id] });
const { porVereador, semDono, ...resumoCamara } = camara;

// 2b. Plenário: presença (PDFs por mês ou bimestre) e votações (um PDF por ano), com a cópia bruta fora do repositório.
const casar = criarCasador(vereadores, OUTROS_NOMES);
const PAGINA_PRESENCA = `${CAMARA}/sessoes/presenca-dos-vereadores`;
const indicePresenca = (await baixar(PAGINA_PRESENCA)).toString('utf8');
const arquivosPresenca = [];
const pdfsPresenca = [];
for (const ano of ANOS) {
  const urlAno = linkCategoriaAno(indicePresenca, ano, CAMARA);
  if (!urlAno) throw new Error(`Não achei a página de presença de ${ano}.`);
  const links = linksPdfPresenca((await baixar(urlAno)).toString('utf8'), CAMARA);
  if (!links.length) throw new Error(`Nenhum PDF de presença em ${ano}.`);
  for (const url of links) {
    const arquivo = decodeURIComponent(url.split('/').pop());
    const buf = await baixarComCache(url, `data/bruto/historico/presenca/${ano}/${arquivo}`);
    let sessoes = 0;
    for (const itens of await itensDoPdf(buf)) {
      const r = lerPresenca(itens);
      if (!r.sessoes.length) continue;
      sessoes += r.sessoes.length;
      arquivosPresenca.push({ ano, arquivo, ...r });
    }
    if (!sessoes) throw new Error(`PDF de presença sem tabela reconhecida: ${ano}/${arquivo}.`);
    pdfsPresenca.push({ ano, url });
  }
}
const presenca = resumirPresencas(arquivosPresenca, casar);
// Votações: os PDFs de 2021 a 2024 têm datas e rótulos com erros de digitação que a leitura automática ainda não resolve
// (conferido em 11/12/2026); por enquanto a página só aponta para os PDFs oficiais.
const pdfsVotacoes = ANOS.map((ano) => ({ ano, url: `${CAMARA}/pdf/tramitacao-votacao-dos-projetos/votacao-dos-projetos-${ano}.pdf` }));
for (const v of vereadores) Object.assign(v, { presenca: presenca.porVereador[v.id] || null });
const plenario = {
  presenca: { pagina: PAGINA_PRESENCA, pdfs: pdfsPresenca.length, sessoes: presenca.sessoes, dias: presenca.dias, primeira: presenca.primeira, ultima: presenca.ultima, nomesSemDono: presenca.semDono.reduce((s, x) => s + x.n, 0) },
  votacoes: { pdfs: pdfsVotacoes },
};

// 3. O dinheiro: receitas e despesas pagas no TCE-SP, mês a mês.
async function tce(base, tipo) {
  const porMes = {};
  for (const ano of ANOS) {
    for (let mes = 1; mes <= 12; mes++) {
      const chave = `${ano}-${String(mes).padStart(2, '0')}`;
      const linhas = JSON.parse((await baixarComCache(`${base}/${ano}/${mes}`, `data/bruto/historico/${tipo}-${chave}.json`)).toString('utf8'));
      if (!Array.isArray(linhas)) throw new Error(`${tipo} ${chave}: formato inesperado da API do TCE-SP.`);
      if (linhas.length) porMes[chave] = linhas;
    }
  }
  return porMes;
}
const centavos = (v) => Math.round(v * 100) / 100;
const mesesReceita = resumirReceitas(await tce(TCE_RECEITAS, 'receitas')).meses;
const receitas = {};
for (const [mes, m] of Object.entries(mesesReceita)) {
  const a = receitas[mes.slice(0, 4)] ??= { meses: 0, total: 0, impostos: 0, grupos: {} };
  a.meses += 1;
  a.impostos = centavos(a.impostos + m.impostos);
  for (const [g, v] of Object.entries(m.grupos)) { a.grupos[g] = centavos((a.grupos[g] || 0) + v); a.total = centavos(a.total + v); }
}
const resumoDespesas = resumirDespesas(await tce(TCE_DESPESAS, 'despesas'));
const despesas = {};
for (const [ano, a] of Object.entries(resumoDespesas.anos)) despesas[ano] = { meses: a.mesesPublicados, total: a.total, porOrgao: a.porOrgao, porGrupo: a.porGrupo };
// Só empresas e entidades com CNPJ; pessoa física nunca entra pelo nome.
const topEmpresas = resumoDespesas.empresas
  .filter((e) => grupoFornecedor({ id_fornecedor: `CNPJ ${e.cnpj}`, nm_fornecedor: e.nome }) === 'empresas')
  .map((e) => ({ cnpj: e.cnpj, nome: e.nome, total: centavos(Object.values(e.porMes).reduce((s, v) => s + v, 0)) }))
  .sort((a, b) => b.total - a.total).slice(0, 15);

const saida = {
  periodo: { inicio: MANDATO.inicio, fim: MANDATO.fim },
  eleicao: nrAno,
  coletadoEm: new Date().toISOString(),
  fontes: { tse: 'https://divulgacandcontas.tse.jus.br/divulga/', camara: `${APEX}?p=742:92`, tce: 'https://transparencia.tce.sp.gov.br/' },
  governo,
  vereadores,
  camara: { ...resumoCamara, assinaturasSemDono: semDono.reduce((s, x) => s + x.n, 0) },
  plenario,
  dinheiro: { receitas, despesas, topEmpresas },
};
await writeFile(SAIDA, `${JSON.stringify(saida, null, 2)}\n`);

console.log(`Governo: ${governo.prefeito.nome} (${governo.prefeito.partido}) e ${governo.vice.nome} (${governo.vice.partido}).`);
for (const v of vereadores) console.log(`  ${v.suplente ? 'suplente' : 'eleito  '} ${v.nome} | ${v.apelido} | ${v.partido} | ${v.propostas.total} propostas`);
console.log(`Câmara: ${props.length} lidas, ${camara.total} com vereador (${JSON.stringify(camara.porGrupo)}), ${camara.executivo} da Prefeitura.`);
console.log(`Assinaturas sem dono: ${semDono.map((x) => `${x.nome} (${x.n})`).join('; ') || 'nenhuma'}`);
console.log(`Presença: ${pdfsPresenca.length} PDFs, ${presenca.sessoes} sessões em ${presenca.dias} dias (${presenca.primeira} a ${presenca.ultima}); sem dono: ${presenca.semDono.map((x) => `${x.nome} (${x.n})`).join('; ') || 'nenhum'}`);
for (const v of vereadores) console.log(`  ${v.nome}: ${v.presenca ? `P ${v.presenca.P}, A ${v.presenca.A}, AJ ${v.presenca.AJ}, total ${v.presenca.total}` : 'sem marca'}`);
for (const ano of ANOS) console.log(`  ${ano}: receita ${receitas[ano] ? receitas[ano].total : '—'} em ${receitas[ano] ? receitas[ano].meses : 0} meses; despesa paga ${despesas[ano] ? despesas[ano].total : '—'} em ${despesas[ano] ? despesas[ano].meses : 0} meses`);
