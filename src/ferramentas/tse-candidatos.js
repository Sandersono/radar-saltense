// Gera data/referencia/tse-candidatos.json: candidaturas e bens declarados ao TSE (DivulgaCandContas) do prefeito,
// do vice-prefeito e dos vereadores, em cada eleição que o TSE lista. Só tipo e valor dos bens; CPF, título, e-mail,
// nascimento e a descrição de cada bem não são gravados. Rodar à mão: node src/ferramentas/tse-candidatos.js
import { readFile, writeFile } from 'node:fs/promises';
import { UA } from '../config.js';
import { resumirEleicao, nomeProprio } from '../regras/tse.js';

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
  pessoas[chave] = { nome: GRAFIAS[chave] || nomeProprio(atual.nomeCompleto), nomeUrna: nomeProprio(atual.nomeUrna), sq, eleicoes };
  console.log(chave, '|', pessoas[chave].nome, '|', eleicoes.map((e) => `${e.ano} ${e.cargo} ${e.resultado} ${e.bens ? `${e.bens.itens} bens ${e.bens.total}` : 'sem bens'}`).join('; '));
}

await writeFile('data/referencia/tse-candidatos.json', `${JSON.stringify({ fonte: FONTE, coletadoEm: new Date().toISOString(), pessoas }, null, 2)}\n`);
