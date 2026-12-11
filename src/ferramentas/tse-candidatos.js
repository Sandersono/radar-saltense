// Gera data/referencia/tse-candidatos.json: candidaturas e bens declarados ao TSE (DivulgaCandContas) do prefeito,
// do vice-prefeito e dos vereadores, em cada eleição que o TSE lista. Só tipo e valor dos bens; CPF, título, e-mail,
// nascimento e a descrição de cada bem não são gravados. Rodar à mão: node src/ferramentas/tse-candidatos.js
import { readFile, writeFile } from 'node:fs/promises';
import { UA } from '../config.js';
import { resumirEleicao, resumirVotos, nomeProprio } from '../regras/tse.js';

const FONTE = 'https://divulgacandcontas.tse.jus.br/divulga/';
const API = `${FONTE}rest/v1/candidatura/buscar`;
const ELEICAO_2024 = { nrAno: 2024, idEleicao: '2045202024', sgUe: '70050' };
// SQ_CANDIDATO de 2024. Os dos vereadores vêm de data/referencia/campanha-2024.json.
const FIXOS = { prefeito: '250001985008', vice: '250001985009' };

// Grafia do nome quando a página oficial do governo (https://salto.sp.gov.br/prefeito/) escreve com acento e o TSE, sem.
const GRAFIAS = { vice: 'Fábio Jorge Rodrigues' };

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
async function buscar({ nrAno, sgUe, idEleicao }, id) {
  const r = await fetch(`${API}/${nrAno}/${sgUe}/${idEleicao}/candidato/${id}`, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`TSE respondeu HTTP ${r.status} para a candidatura ${id} de ${nrAno}.`);
  await pausa(400);
  return r.json();
}

// Apuração de 2024 em Salto (arquivo de resultados do TSE): 0011 = prefeito, 0013 = vereador.
const RESULTADOS = (cargo) => `https://resultados.tse.jus.br/oficial/ele2024/619/dados/sp/sp70050-c${cargo}-e000619-u.json`;
async function votosDoCargo(cargo) {
  const r = await fetch(RESULTADOS(cargo), { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`TSE respondeu HTTP ${r.status} para os resultados do cargo ${cargo}.`);
  const j = await r.json();
  return resumirVotos(j.carg[0].agr.flatMap((a) => a.par.flatMap((p) => p.cand)));
}
const votosPrefeito = await votosDoCargo('0011');
const votosVereador = await votosDoCargo('0013');

const campanha = JSON.parse(await readFile('data/referencia/campanha-2024.json', 'utf8'));
const alvos = { ...FIXOS };
for (const [id, c] of Object.entries(campanha.candidatos)) if (id !== 'prefeito') alvos[id] = c.sq;

const pessoas = {};
for (const [chave, sq] of Object.entries(alvos)) {
  const atual = await buscar(ELEICAO_2024, sq);
  const anteriores = atual.eleicoesAnteriores || [];
  const ehAtual = (e) => String(e.id) === String(sq) && Number(e.nrAno) === 2024;
  const lista = anteriores.some(ehAtual)
    ? anteriores
    : [{ ...ELEICAO_2024, id: sq, cargo: atual.cargo && atual.cargo.nome, local: atual.localCandidatura, partido: atual.partido && atual.partido.sigla }, ...anteriores];
  const eleicoes = [];
  for (const e of lista) {
    try {
      eleicoes.push(resumirEleicao(ehAtual(e) ? atual : await buscar(e, e.id), e));
    } catch (erro) {
      // Eleição antiga que o TSE não devolve: a candidatura continua na lista, sem os bens.
      console.warn(`${chave} ${e.nrAno}: ${erro.message}`);
      eleicoes.push({ ...resumirEleicao({}, e), bens: null });
    }
  }
  eleicoes.sort((a, b) => b.ano - a.ano);
  // O vice não tem votos próprios: valem os da chapa, que o TSE registra na candidatura a prefeito.
  const v = chave === 'vice' ? votosPrefeito.get(FIXOS.prefeito) : (chave === 'prefeito' ? votosPrefeito : votosVereador).get(String(sq));
  if (!v) throw new Error(`${chave}: sem votos de 2024 no arquivo de resultados do TSE.`);
  const votos2024 = { ...v, cargo: chave in FIXOS ? 'prefeito' : 'vereador', ...(chave === 'vice' ? { chapa: true } : {}) };
  pessoas[chave] = { nome: GRAFIAS[chave] || nomeProprio(atual.nomeCompleto), nomeUrna: nomeProprio(atual.nomeUrna), sq, votos2024, eleicoes };
  console.log(chave, '|', pessoas[chave].nome, '|', `${votos2024.votos} votos ${votos2024.pct}% ${votos2024.posicao}º de ${votos2024.candidaturas}`, '|', eleicoes.map((e) => `${e.ano} ${e.cargo} ${e.resultado} ${e.bens ? `${e.bens.itens} bens ${e.bens.total}` : 'sem bens'}`).join('; '));
}

await writeFile('data/referencia/tse-candidatos.json', `${JSON.stringify({ fonte: FONTE, coletadoEm: new Date().toISOString(), pessoas }, null, 2)}\n`);
