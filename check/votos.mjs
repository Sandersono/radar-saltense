import assert from 'node:assert/strict';
import { tipoProjeto, chaveProjeto, slugsDosProjetos, marcasDoDia, presidenteEm, votosDoEvento, TIPOS } from '../src/regras/votos.js';

// Tipo pelo rótulo oficial
assert.equal(tipoProjeto('Veto Parcial ao Autógrafo nº 12/2025'), 'veto');
assert.equal(tipoProjeto('Moção de Congratulações nº 3/2026'), 'mocao');
assert.equal(tipoProjeto('Emenda Modificativa nº 01 ao Projeto de Lei nº 84/2025'), 'emenda');
assert.equal(tipoProjeto('Projeto de Emenda à Lei Orgânica nº 01/2025'), 'organica');
assert.equal(tipoProjeto('Projeto de Lei Complementar nº 2/2026'), 'complementar');
assert.equal(tipoProjeto('Projeto de Lei nº 50/2026'), 'lei');
assert.equal(tipoProjeto('Projeto de decreto Legislativo nº 11/2025'), 'decreto');
assert.equal(tipoProjeto('Projeto de Resolução nº 03/2025'), 'resolucao');
assert.equal(tipoProjeto('Algo novo'), 'outros');
assert.equal(tipoProjeto('Projeto de Lei 11/2025 Subemenda'), 'emenda');
assert.equal(tipoProjeto('Projeto de Lei n º 39/2026'), 'lei');
assert.equal(tipoProjeto('Veto ai Autógrafo'), 'veto');
assert.equal(tipoProjeto('Emendas de números 04 a 17 ao PL 95/2025'), 'emenda');
assert.equal(tipoProjeto('Moções de Aplauso'), 'mocao');
assert.equal(TIPOS.organica.grupo, 'lei');

// Chave estável (sem acento, minúscula, espaços únicos)
assert.equal(chaveProjeto('  Moção  nº 11/2026 '), 'mocao nº 11/2026');

// Slug: curto, único e estável pela data da primeira votação
const pA = { rotulo: 'Projeto de Lei nº 5/2025', eventos: [{ data: '2025-03-01' }] };
const pB = { rotulo: 'Projeto de Lei n º 5/2025', eventos: [{ data: '2025-02-01' }] };
const pX = { rotulo: 'X'.repeat(200), eventos: [{ data: '2025-01-01' }] };
const s = slugsDosProjetos([pA, pB, pX]);
assert.equal(s.get(pB), 'projeto-de-lei-n-5-2025');
assert.equal(s.get(pA), 'projeto-de-lei-n-5-2025-2');
assert.ok(s.get(pX).length <= 80);
// Rótulos longos que viram o mesmo slug (só diferem na pontuação final) não colidem
const l1 = 'W'.repeat(200);
const l2 = 'W'.repeat(200) + '.';
const q1 = { rotulo: l1, eventos: [{ data: '2025-01-01' }] };
const q2 = { rotulo: l2, eventos: [{ data: '2025-01-02' }] };
const s3 = slugsDosProjetos([q1, q2]);
assert.notEqual(s3.get(q1), s3.get(q2));
assert.ok(s3.get(q1).length <= 80 && s3.get(q2).length <= 80);
// Mesmo rótulo, ementas diferentes: cada projeto ganha o seu slug
const r1 = { rotulo: 'Emenda Modificativa nº 01/2026', ementa: 'Acrescenta a redação do Projeto de Lei nº 01/2026', eventos: [{ data: '2026-02-01' }] };
const r2 = { rotulo: 'Emenda Modificativa nº 01/2026', ementa: 'Altera a Redação do PL nº 102/2025', eventos: [{ data: '2026-03-01' }] };
const s4 = slugsDosProjetos([r1, r2]);
assert.notEqual(s4.get(r1), s4.get(r2));
assert.equal(s4.size, 2);

// Presença do dia
const presenca = {
  ana: { sessoes: [{ data: '2026-05-05', marca: 'P' }] },
  bia: { sessoes: [{ data: '2026-05-05', marca: 'P' }] },
  caio: { sessoes: [{ data: '2026-05-05', marca: 'A' }] },
  davi: { sessoes: [{ data: '2026-05-05', marca: 'P' }] },
  eva: { sessoes: [{ data: '2026-05-05', marca: '' }] },
};
assert.deepEqual([...marcasDoDia(presenca, '2026-05-05')], [['ana', 'P'], ['bia', 'P'], ['caio', 'A'], ['davi', 'P']]);

// Presidente: só quando o Regimento restringe o voto
const mesa = { presidenteVotaSoEmEmpate: true, presidentes: [{ id: 'davi', de: '2025-01-01', ate: '2026-12-31' }] };
assert.equal(presidenteEm(mesa, '2026-05-05'), 'davi');
assert.equal(presidenteEm({ ...mesa, presidenteVotaSoEmEmpate: false }, '2026-05-05'), null);
assert.equal(presidenteEm(mesa, '2027-01-02'), null);

// Situação completa: a favor = presentes − contra − ausentes − presidente
const ev = { data: '2026-05-05', resultado: 'Projeto aprovado', contra: ['bia'], ausentes: [] };
const v = votosDoEvento(ev, presenca, mesa);
assert.equal(v.situacao, 'completa');
assert.deepEqual(v.aFavor, ['ana']);
assert.deepEqual(v.contra, ['bia']);
assert.deepEqual(v.faltaramSessao, ['caio']);
assert.equal(v.presidiu, 'davi');
// Presidente que votou contra (empate) não aparece como "presidiu"
assert.equal(votosDoEvento({ ...ev, contra: ['davi'] }, presenca, mesa).presidiu, null);
// Unanimidade
assert.equal(votosDoEvento({ ...ev, contra: [], resultado: 'Aprovado por unanimidade de votos' }, presenca, mesa).unanimidade, true);
// Unanimidade exige ausência de voto contra
assert.equal(votosDoEvento({ ...ev, contra: ['bia'], resultado: 'Aprovado por unanimidade' }, presenca, mesa).unanimidade, false);
// Comissão: sem dedução
const c = votosDoEvento({ ...ev, resultado: 'Aprovado na Comissão de Constituição' }, presenca, mesa);
assert.equal(c.situacao, 'comissao');
assert.deepEqual(c.aFavor, []);
// Dia sem presença registrada: sem dedução
const sp = votosDoEvento({ ...ev, data: '2026-05-06' }, presenca, mesa);
assert.equal(sp.situacao, 'sem-presenca');
assert.deepEqual(sp.aFavor, []);
// Sem arquivo da Mesa: presidente conta como os demais
assert.deepEqual(votosDoEvento(ev, presenca, null).aFavor, ['ana', 'davi']);
// Matéria de dois terços (ex.: emenda à Lei Orgânica): o presidente vota
const doisTercos = votosDoEvento(ev, presenca, mesa, { exigeDoisTercos: true });
assert.deepEqual(doisTercos.aFavor, ['ana', 'davi']);
assert.equal(doisTercos.presidiu, null);

// Explicações curadas: validação e busca pela chave do projeto
const { TEMAS, validarExplicacoes, explicacaoDe, semExplicacao } = await import('../src/regras/explicacoes.js');
const arq = { projetos: { 'mocao nº 11/2026': { resumo: 'A Câmara parabeniza o atleta Leandro Dias pelo desempenho no kickboxing.', tema: 'homenagem', conferidoEm: '2026-12-01' } } };
assert.deepEqual(validarExplicacoes(arq), []);
assert.equal(explicacaoDe(arq, 'Moção nº 11/2026').tema, 'homenagem');
assert.equal(explicacaoDe(arq, 'Moção nº 12/2026'), null);
// Rótulo repetido: a chave com o começo da ementa vence a chave só pelo rótulo
const { chaveComEmenta } = await import('../src/regras/explicacoes.js');
const rep = { projetos: { 'emenda nº 1/2026': { resumo: 'Geral.', tema: 'outros', conferidoEm: '2026-12-01' }, [chaveComEmenta('Emenda nº 1/2026', 'Altera o PL 9')]: { resumo: 'Específica.', tema: 'outros', conferidoEm: '2026-12-01' } } };
assert.equal(explicacaoDe(rep, 'Emenda nº 1/2026', 'Altera o PL 9').resumo, 'Específica.');
assert.equal(explicacaoDe(rep, 'Emenda nº 1/2026', 'Outra ementa').resumo, 'Geral.');
assert.deepEqual(semExplicacao(arq, [{ rotulo: 'Moção nº 11/2026' }, { rotulo: 'Moção nº 12/2026' }]), ['Moção nº 12/2026']);
assert.ok(TEMAS.saude);
const ruim = { projetos: { a: { resumo: 'Projeto importante.', tema: 'xyz', conferidoEm: 'ontem' }, b: { resumo: '', tema: 'saude', conferidoEm: '2026-12-01' } } };
assert.equal(validarExplicacoes(ruim).length, 4); // adjetivo, tema, data, resumo vazio
assert.deepEqual(validarExplicacoes(null), []);

const { paginaVotacoes, paginaVotacao } = await import('../src/site/votacoes.js');
const dPag = {
  meta: { atualizadoEm: '2026-12-01T06:00:00Z' },
  vereadores: [{ id: 'ana', nome: 'Ana' }, { id: 'bia', nome: 'Bia' }],
  presenca: { ana: { sessoes: [{ data: '2026-05-05', marca: 'P' }] }, bia: { sessoes: [{ data: '2026-05-05', marca: 'P' }] } },
  votacoes: [
    { rotulo: 'Moção nº 11/2026', ementa: 'Moção de Congratulações ao atleta', autor: 'Ana', url: 'https://x', eventos: [{ data: '2026-05-05', turno: '', resultado: 'Aprovado', contra: ['bia'], ausentes: [], url: 'https://pdf' }] },
    { rotulo: 'Veto Total nº 2/2026', ementa: 'Veto ao PL 9', autor: 'Prefeito', url: '', eventos: [{ data: '2026-05-06', turno: '', resultado: 'Veto mantido', contra: [], ausentes: [], url: 'https://pdf' }] },
  ],
};
const ctxPag = { explicacoes: arq, mesa: null, slugs: slugsDosProjetos(dPag.votacoes) };
const lista = paginaVotacoes(dPag, ctxPag);
assert.ok(lista.includes('A Câmara parabeniza o atleta'), 'resumo na lista');
assert.ok(lista.includes('1 a favor · 1 contra'), 'contagem completa');
assert.ok(lista.includes('Sem registro de presença nesta sessão.'), 'situação sem presença');
assert.ok(lista.includes('href="votacao/mocao-n-11-2026.html"'));
const pagMocao = paginaVotacao(dPag.votacoes[0], dPag, ctxPag);
const tit = pagMocao.match(/<title>([^<]*)<\/title>/)[1];
assert.ok(tit.includes('A Câmara parabeniza o atleta') && tit.endsWith(' | Radar Saltense'), tit);
const pag = paginaVotacao(dPag.votacoes[1], dPag, ctxPag);
assert.ok(pag.includes('Explicação em preparação'), 'sem explicação: texto oficial');
assert.ok(pag.includes('Não houve registro de presença publicado para esta sessão'));
assert.ok(pag.includes('Veto: o que é'));

console.log('ok: votos');
