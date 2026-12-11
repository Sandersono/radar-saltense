import assert from 'node:assert/strict';
import { resumirMandato, resumirLegislatura, resumirPresencas } from '../src/regras/mandato.js';
import { criarCasador } from '../src/regras/nomes.js';
import { nomeProprio, resumirBens, resumirEleicao, resumirVotos, resultadoProjeto, resultadoNeutro, resultadoVeto, atosDoExecutivo } from '../src/regras/tse.js';

assert.equal(nomeProprio('JOSÉ DA SILVA E SOUZA'), 'José da Silva e Souza');

const bens = resumirBens([
  { descricaoDeTipoDeBem: 'Casa', valor: 100.1, descricao: 'RUA SECRETA, 10' },
  { descricaoDeTipoDeBem: 'Casa', valor: 50 },
  { descricaoDeTipoDeBem: 'OUTROS BENS E DIREITOS', valor: 500 },
]);
assert.deepEqual(bens, { total: 650.1, itens: 3, porTipo: [{ tipo: 'Outros bens e direitos', valor: 500 }, { tipo: 'Casa', valor: 150.1 }] });
assert.deepEqual(resumirBens([]), { total: 0, itens: 0, porTipo: [] });

const e = resumirEleicao(
  { cpf: '12345678901', tituloEleitor: '998877', emails: ['a@b.c'], dataDeNascimento: '1970-01-01', descricaoTotalizacao: 'Eleito', descricaoSituacao: 'Deferido', nomeColigacao: 'SALTO X', bens: [{ descricaoDeTipoDeBem: 'Casa', valor: 1, descricao: 'RUA SECRETA' }] },
  { nrAno: 2024, id: '7', idEleicao: '2045202024', sgUe: '70050', local: 'SALTO', cargo: 'Prefeito', partido: 'PP' },
);
assert.equal(e.ano, 2024);
assert.equal(e.local, 'Salto');
assert.equal(e.coligacao, 'Salto X');
assert.equal(e.link, 'https://divulgacandcontas.tse.jus.br/divulga/#/candidato/SUDESTE/SP/2045202024/7/2024/70050');
assert.ok(!/12345678901|998877|a@b\.c|1970|SECRETA/.test(JSON.stringify(e)));

const votos = resumirVotos([{ sqcand: '1', vap: '100', pvap: '10,50' }, { sqcand: '2', vap: '300', pvap: '31,50' }, { sqcand: '3', vap: '100', pvap: '10,50' }]);
assert.deepEqual(votos.get('2'), { votos: 300, pct: 31.5, posicao: 1, candidaturas: 3 });
assert.deepEqual(votos.get('3'), { votos: 100, pct: 10.5, posicao: 2, candidaturas: 3 });

const mandato = resumirMandato([
  { id: '1', categoria: 'Indicação', numero: '10', autores: ['Fábio Jorge Rodrigues'], data: '2021-03-01', ementa: 'Tapa-buraco', solucao: '' },
  { id: '2', categoria: 'Lei Ordinária', numero: '5', autores: ['Fabio Jorge', 'Outra Pessoa'], data: '2022-05-02', ementa: 'Dispõe sobre algo. SOLUÇÃO FINAL: Aprovado', solucao: 'Aprovado' },
  { id: '3', categoria: 'Requerimento', numero: '7', autores: ['Fabio'], data: '2022-06-01', ementa: 'Pergunta', solucao: '' },
  { id: '4', categoria: 'Indicação', numero: '11', autores: ['Fabio Jorge Rodrigues'], data: '', ementa: 'Sem data', solucao: '' },
], ['Fabio Jorge Rodrigues', 'Fabio Jorge']);
assert.equal(mandato.total, 2);
assert.deepEqual([mandato.porGrupo.melhoria, mandato.porGrupo.lei, mandato.porGrupo.cobranca], [1, 1, 0]);
assert.deepEqual([mandato.emCoautoria, mandato.primeira, mandato.ultima, mandato.porAno['2022'].total], [1, '2021-03-01', '2022-05-02', 1]);
assert.deepEqual(mandato.leis.map((l) => [l.id, l.autores, l.ementa]), [['2', 2, 'Dispõe sobre algo.']]);

const leg = resumirLegislatura([
  { categoria: 'Indicação', autores: ['Ana Lima', 'Beto'], data: '2021-03-01', ementa: 'Tapa-buraco' },
  { categoria: 'Requerimento', autores: ['Souza'], data: '2022-04-01', ementa: 'Pergunta' },
  { categoria: 'Lei Ordinária', autores: ['Prefeitura de Salto'], data: '2022-05-01', ementa: 'Dispõe' },
  { categoria: 'Indicação', autores: ['Fulano de Tal'], data: '2022-06-01', ementa: 'Poda' },
], [{ id: 'ana', nome: 'Ana Lima', apelido: 'Ana' }, { id: 'beto', nome: 'Roberto Souza', apelido: 'Beto' }], { beto: ['Souza'] });
assert.deepEqual([leg.total, leg.executivo, leg.porGrupo.melhoria, leg.porGrupo.cobranca, leg.porAno['2022'].total], [2, 1, 1, 1, 1]);
assert.deepEqual([leg.porVereador.ana.total, leg.porVereador.ana.emCoautoria, leg.porVereador.beto.total, leg.porVereador.beto.cobranca], [1, 1, 2, 1]);
assert.deepEqual(leg.semDono, [{ nome: 'Fulano de Tal', n: 1 }]);

const casarAntigo = criarCasador([{ id: 'ana', nome: 'Ana Lima', apelido: 'Ana' }, { id: 'beto', nome: 'Roberto Souza', apelido: 'Beto' }]);
const pres = resumirPresencas([
  { ano: 2021, arquivo: 'a.pdf', sessoes: ['02/02', '09/02', '16/02'], linhas: [{ nome: 'Ana Lima', marcas: ['P', 'A', null] }, { nome: 'Roberto Souza* –', marcas: [null, 'AJ', null] }, { nome: 'Fulano de Tal', marcas: ['P', null, null] }] },
  { ano: 2021, arquivo: 'b.pdf', sessoes: ['09/02'], linhas: [{ nome: 'Ana Lima', marcas: ['P'] }] },
], casarAntigo);
assert.deepEqual([pres.sessoes, pres.primeira, pres.ultima], [2, '2021-02-02', '2021-02-09']); // 16/02 sem marca e 09/02 repetido em outro arquivo não contam
assert.deepEqual([pres.porVereador.ana, pres.porVereador.beto], [{ P: 1, A: 1, AJ: 0, total: 2 }, { P: 0, A: 0, AJ: 1, total: 1 }]);
assert.deepEqual(pres.semDono, [{ nome: 'Fulano de Tal', n: 1 }]);

assert.equal(resultadoProjeto(''), 'sem');
assert.equal(resultadoProjeto('Emenda rejeitada. Projeto aprovado por unanimidade de votos na 30ª Reunião.'), 'aprovado');
assert.equal(resultadoProjeto('Projeto aprovado por unanimidade de votos na 10ª Reunião de Comissão Mista de Constituição, Justiça e Redação realizada no dia 16.07.2026.'), 'comissao');
assert.equal(resultadoProjeto('Projeto aprovado por unanimidade de votos na 2ª Reunião de Comissão Mista realizada no dia 09.04.2025. Emenda Supressiva n° 01 - Aprovada por unanimidade de votos.'), 'comissao');
assert.equal(resultadoProjeto('Projeto aprovado por unanimidade de votos na 03ª Reunião Extraordinária realizada no dia 15.12.2025. Veto mantido por maioria de votos na 05ª Reunião Ordinária.'), 'aprovado');
assert.equal(resultadoProjeto('Emenda aprovada. Projeto rejeitado por maioria de votos.'), 'rejeitado');
assert.equal(resultadoNeutro('Eleito'), 'se elegeu');
assert.equal(resultadoNeutro('Eleito por QP'), 'se elegeu por quociente partidário');
assert.equal(resultadoNeutro('Eleito por média'), 'se elegeu por média');
assert.equal(resultadoNeutro('Não eleito'), 'não se elegeu');
assert.equal(resultadoNeutro('Suplente'), 'Suplente');
assert.equal(resultadoNeutro('Concorrendo'), '');
assert.equal(resultadoProjeto('Projeto retirado a pedido do autor através do Ofício n° 87/2026.'), 'retirado');
assert.equal(resultadoProjeto('Votação em Destaque: - Art. 1º - Rejeitado por unanimidade de votos.'), 'outro');

assert.equal(resultadoVeto('Projeto aprovado por unanimidade de votos.'), null);
assert.equal(resultadoVeto('Projeto aprovado. Veto mantido por maioria de votos, sendo contrário ao veto os vereadores A e B.'), 'mantido');
assert.equal(resultadoVeto('Veto aprovado por maioria de votos, votando contrário ao veto o vereador A.'), 'mantido');
assert.equal(resultadoVeto('Veto rejeitado por unanimidade de votos.'), 'derrubado');
assert.equal(resultadoVeto('Art 20, IV : veto aprovado (contra : A) Art 20, V: veto rejeitado (contra : B)'), 'parte');

const atos = atosDoExecutivo([
  { id: '1', data: '2025-02-01', autores: ['Prefeitura da Estância Turística de Salto'], solucao: 'Projeto aprovado por unanimidade de votos.' },
  { id: '2', data: '2026-03-01', autores: ['Fulano de Tal'], solucao: 'Projeto aprovado. Veto rejeitado por unanimidade de votos.' },
  { id: '3', data: '2026-05-01', autores: ['Prefeitura da Estância Turística de Salto'], solucao: '' },
]);
assert.deepEqual(atos.projetos.map((x) => [x.p.id, x.resultado]), [['3', 'sem'], ['1', 'aprovado']]);
assert.deepEqual(atos.vetos.map((x) => [x.p.id, x.resultado]), [['2', 'derrubado']]);
console.log('ok: mandatarios');
