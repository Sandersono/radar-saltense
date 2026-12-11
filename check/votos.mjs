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

// Rejeição unânime sem lista de contra: contra = presentes − ausentes − presidente; ninguém a favor
const ru = votosDoEvento({ data: '2026-05-05', resultado: 'Veto rejeitado por unanimidade de votos', contra: [], ausentes: ['bia'] }, presenca, mesa);
assert.equal(ru.situacao, 'completa');
assert.deepEqual(ru.contra, ['ana']);
assert.deepEqual(ru.aFavor, []);
assert.equal(ru.unanimidade, true);
assert.equal(ru.presidiu, 'davi');
assert.deepEqual(votosDoEvento({ data: '2026-05-05', resultado: 'Art. 1º Rejeitado por unanimidade de votos', contra: [], ausentes: [] }, presenca, mesa, { exigeDoisTercos: true }).contra, ['ana', 'bia', 'davi']);
// Rejeição sem unanimidade e sem lista de contra: não dá para deduzir
const sd = votosDoEvento({ data: '2026-05-05', resultado: 'Projeto rejeitado por maioria de votos', contra: [], ausentes: [] }, presenca, mesa);
assert.equal(sd.situacao, 'sem-detalhe');
assert.deepEqual(sd.aFavor, []);
assert.deepEqual(sd.contra, []);
// Retirada não é votação; ofício de retirada aprovado é
const rt = votosDoEvento({ data: '2026-05-05', resultado: 'Projeto retirado a pedido do autor por meio do ofício nº 240/2025.', contra: [], ausentes: [] }, presenca, mesa);
assert.equal(rt.situacao, 'sem-votacao');
assert.deepEqual(rt.aFavor, []);
assert.equal(votosDoEvento({ data: '2026-05-05', resultado: 'Ofício de retirada votado e aprovado por unanimidade de votos.', contra: [], ausentes: [] }, presenca, mesa).situacao, 'completa');
// Desempate: o presidente votou e entra no a favor
const de = votosDoEvento({ data: '2026-05-05', resultado: 'Veto aprovado por maioria de votos Com voto de desempate a favor do veto do presidente', contra: ['bia'], ausentes: [] }, presenca, mesa);
assert.equal(de.presidiu, null);
assert.deepEqual(de.aFavor, ['ana', 'davi']);
// Dia com duas sessões: marcas diferentes deixam o vereador fora da dedução (sem promover para P)
const duas = { ...presenca, eva: { sessoes: [{ data: '2026-05-05', marca: 'AJ' }, { data: '2026-05-05', marca: 'P' }] }, fabi: { sessoes: [{ data: '2026-05-05', marca: 'P' }, { data: '2026-05-05', marca: 'P' }] } };
assert.equal(marcasDoDia(duas, '2026-05-05').has('eva'), false);
assert.equal(marcasDoDia(duas, '2026-05-05').get('fabi'), 'P');
const vd = votosDoEvento(ev, duas, mesa);
assert.deepEqual(vd.aFavor, ['ana', 'fabi']);
assert.deepEqual(vd.faltaramSessao, ['caio']);
assert.deepEqual(votosDoEvento({ ...ev, contra: ['eva'] }, duas, mesa).contra, ['eva']);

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

// Veto: rótulos "a favor do veto (manter)" e "contra o veto (derrubar)"; situações novas na página e no cartão
const dVeto = {
  meta: { atualizadoEm: '2026-12-01T06:00:00Z' },
  vereadores: [{ id: 'ana', nome: 'Ana' }, { id: 'bia', nome: 'Bia' }],
  presenca: dPag.presenca,
  votacoes: [
    { rotulo: 'Veto Total ao Autógrafo nº 27/2026', ementa: 'Veto ao PL 13', autor: 'Prefeito', url: '', eventos: [{ data: '2026-05-05', turno: '', resultado: 'Veto mantido por maioria', contra: ['bia'], ausentes: [], url: 'https://pdf' }] },
    { rotulo: 'Projeto de Lei nº 45/2025', ementa: 'Cria algo', autor: 'Ana', url: '', eventos: [{ data: '2026-05-05', turno: '', resultado: 'Projeto retirado a pedido do autor', contra: [], ausentes: [], url: 'https://pdf' }] },
    { rotulo: 'Veto Total ao Autógrafo n º 05/2026', ementa: 'Veto ao PL 102', autor: 'Prefeito', url: '', eventos: [{ data: '2026-05-05', turno: '', resultado: 'Veto rejeitado por maioria de votos', contra: [], ausentes: [], url: 'https://pdf' }] },
  ],
};
const mesmo = 'O prefeito vetou o projeto inteiro que cria uma regra para a cidade. A Câmara decide se mantém ou derruba o veto.';
const arqVeto = { projetos: { 'veto total ao autografo nº 27/2026': { resumo: mesmo, tema: 'outros', conferidoEm: '2026-12-01' }, 'veto total ao autografo n º 05/2026': { resumo: mesmo, tema: 'outros', conferidoEm: '2026-12-01' } } };
const ctxVeto = { explicacoes: arqVeto, mesa: null, slugs: slugsDosProjetos(dVeto.votacoes) };
const pagVeto = paginaVotacao(dVeto.votacoes[0], dVeto, ctxVeto);
assert.ok(pagVeto.includes('A favor do veto (manter)') && pagVeto.includes('Contra o veto (derrubar)'));
assert.ok(!pagVeto.includes('>A favor<') && !pagVeto.includes('>Contra<'));
const listaVeto = paginaVotacoes(dVeto, ctxVeto);
assert.ok(listaVeto.includes('1 pelo veto · 1 contra o veto'), 'contagem do veto');
assert.ok(listaVeto.includes('Retirado, sem votação.') && listaVeto.includes('Sem lista de votos contra.'));
assert.ok(paginaVotacao(dVeto.votacoes[1], dVeto, ctxVeto).includes('Projeto retirado: não houve votação, então ninguém votou a favor ou contra.'));
assert.ok(paginaVotacao(dVeto.votacoes[2], dVeto, ctxVeto).includes('O documento oficial não lista quem votou contra nesta votação'));
// Títulos: mesmo resumo e números diferentes dão títulos diferentes, sem ":" e com até 53 caracteres antes do nome do site
const titulo = (pj) => paginaVotacao(pj, dVeto, ctxVeto).match(/<title>([^<]*)<\/title>/)[1].replace(/ \| Radar Saltense$/, '');
const t27 = titulo(dVeto.votacoes[0]);
const t05 = titulo(dVeto.votacoes[2]);
assert.notEqual(t27, t05);
assert.ok(t27.endsWith(' – nº 27/2026') && t05.endsWith(' – nº 05/2026'), `${t27} / ${t05}`);
assert.ok(t27.length <= 53 && !t27.includes(':'), t27);
const { numeroDoRotulo } = await import('../src/site/votacoes.js');
// Vale o último número/ano (o do projeto): separa vetos de projetos diferentes com o mesmo nº de autógrafo
assert.equal(numeroDoRotulo('Veto Parcial ao Autógrafo n° 71/2025 do Projeto de Lei nº 95/2025'), '95/2025');
assert.equal(numeroDoRotulo('Emenda nº 01 ao PL 93/2025'), '93/2025');
assert.equal(numeroDoRotulo('Moção nº 04 de 2026'), '04/2026');
assert.equal(numeroDoRotulo('Moções de Aplauso'), '');
// Nota do presidente cita as quatro situações em que ele vota
const pagPres = paginaVotacao(dPag.votacoes[0], { ...dPag, vereadores: [...dPag.vereadores, { id: 'davi', nome: 'Davi' }], presenca: { ...dPag.presenca, davi: { sessoes: [{ data: '2026-05-05', marca: 'P' }] } } }, { ...ctxPag, mesa });
assert.ok(pagPres.includes('na eleição da Mesa e em votação secreta'));

// Registros oficiais que divergem (revisão de 11/12/2026). Ficha do projeto no portal = outro registro da mesma votação.
const { fichaDoEvento, chaveDaFicha } = await import('../src/regras/votos.js');
const casar = (n) => ({ 'Ana Lima': 'ana', 'Bia Reis': 'bia' })[n] || null;
// Ausência só na ficha: o nome sai do "a favor" deduzido
const pjF = { rotulo: 'Veto Total ao Autógrafo nº 53/2025 – Projeto de Lei nº 53/2025', eventos: [{ data: '2026-05-05', resultado: 'Veto total aprovado por maioria de votos.', contra: ['bia'], ausentes: [] }] };
assert.equal(chaveDaFicha(pjF), 'Lei Ordinária|53/2025');
const fF = fichaDoEvento(pjF, pjF.eventos[0], 'Veto mantido por maioria de votos, sendo contrária a vereadora Bia Reis, com ausência da vereadora Ana Lima.', casar);
assert.deepEqual([fF.placar, fF.contrarios, fF.ausentes], ['maioria', ['bia'], ['ana']]);
const vF = votosDoEvento(pjF.eventos[0], presenca, null, { ficha: fF });
assert.deepEqual([vF.aFavor, vF.semDeducao, vF.divergencias], [['davi'], ['ana'], [{ tipo: 'ausente-ficha', ids: ['ana'] }]]);
// Placar: o documento diz unanimidade, a ficha diz maioria com voto contrário (vale também em comissão)
const pjC = { rotulo: 'Projeto de Lei nº 12/2026', eventos: [{ data: '2026-05-06', resultado: 'Projeto aprovado por unanimidade de votos na Comissão Mista', contra: [], ausentes: [] }] };
const fC = fichaDoEvento(pjC, pjC.eventos[0], 'Projeto aprovado por maioria de votos, com voto contrário da vereadora Bia Reis, na 02ª Reunião de Comissão Mista, realizada no dia 06.05.2026.', casar);
const vC = votosDoEvento(pjC.eventos[0], presenca, null, { ficha: fC });
assert.deepEqual([vC.situacao, vC.unanimidade, vC.divergencias.map((x) => x.tipo)], ['comissao', false, ['placar', 'contra']]);
// Registro de artigo ou emenda não é comparado com a frase do projeto na ficha
assert.equal(fichaDoEvento(pjC, { data: '2026-05-06', resultado: 'Art. 2º aprovado por unanimidade' }, 'Projeto aprovado por maioria de votos no dia 06.05.2026.', casar).frase, null);
// Presença contradiz o documento: voto contra de quem a lista marca falta
assert.deepEqual(votosDoEvento({ ...ev, contra: ['caio'] }, presenca, mesa).divergencias, [{ tipo: 'presenca', ids: ['caio'] }]);
// Data: dia do documento sem lista de presença; o dia vizinho só vale quando a frase da ficha sobre o mesmo tipo de registro o cita
const evD = { data: '2026-05-06', resultado: 'Art 1: veto mantido (', contra: ['bia'], ausentes: [] };
const pjD = { rotulo: 'Veto Autógrafo nº 9/2026 (PL nº 9/2026)', eventos: [evD, { ...evD, resultado: 'Art 2: veto mantido (' }] };
const fichaD = (solucao) => fichaDoEvento(pjD, evD, solucao, casar);
const vD = votosDoEvento(evD, presenca, null, { ficha: fichaD('Projeto aprovado por unanimidade de votos na reunião realizada no dia 07.04.2026. Solução Final do Veto - Pauta da 14ª Reunião Ordinária realizada em 05.05.2026 Art 1: veto mantido Art 2: veto mantido') });
assert.deepEqual([vD.situacao, vD.dataSessao, vD.dataAjustada, vD.aFavor], ['completa', '2026-05-05', true, ['ana', 'davi']]);
assert.equal(votosDoEvento(evD, presenca, null).situacao, 'sem-presenca');
// A frase com o dia vizinho é do projeto, não do veto; ou a ficha cita o próprio dia do documento: não ajusta
assert.equal(fichaD('Projeto aprovado por unanimidade de votos na reunião realizada no dia 05.05.2026.').dataFicha, null);
assert.equal(fichaD('Veto mantido na reunião realizada no dia 05.05.2026. Veto mantido na reunião realizada no dia 06.05.2026.').dataFicha, null);
// Lista de nomes da ficha que não casa inteira com vereadores fica null (não comparada)
assert.equal(fichaDoEvento(pjF, pjF.eventos[0], 'Veto mantido por maioria de votos, sendo contrários os vereadores Bia Reis e Zeca Um.', casar).contrarios, null);
// Ficha com a aprovação do projeto e o veto: cada evento só é comparado com a frase do seu tipo
const duasFrases = 'Projeto aprovado por unanimidade de votos. Veto mantido por maioria de votos.';
const evP = { data: '2026-04-07', resultado: 'Projeto aprovado por unanimidade de votos' };
assert.equal(fichaDoEvento(pjF, pjF.eventos[0], duasFrases, casar).placar, 'maioria');
assert.equal(fichaDoEvento({ rotulo: 'Projeto de Lei nº 53/2025', eventos: [evP] }, evP, duasFrases, casar).placar, 'unanimidade');
// Projeto de lei complementar divide a categoria e a numeração com os projetos de lei no portal: só vale a ficha de ementa igual
const { escolherFicha } = await import('../src/regras/votos.js');
const plc = { rotulo: 'Projeto de Lei Complementar nº 50/2025', ementa: 'Acrescenta o Título V-A ao Código Tributário Municipal para instituir a Contribuição' };
assert.equal(escolherFicha(plc, [{ id: 1, ementa: 'Dá nome a uma rua do Jardim das Nações' }]), null);
assert.equal(escolherFicha(plc, [{ id: 1, ementa: 'Dá nome a uma rua do Jardim das Nações' }, { id: 2, ementa: 'Acrescenta o Título V-A ao Código Tributário Municipal para instituir a Contribuição para o Custeio' }]).id, 2);
// Página: aviso da dedução em toda votação; divergência no lugar do placar fechado, com a frase e o link da ficha
assert.ok(pagMocao.includes('Presença na lista não garante presença na hora do voto'));
const pjDiv = { rotulo: 'Moção nº 12/2026', ementa: 'Moção de Apoio', autor: 'Ana', url: '', eventos: [{ data: '2026-05-05', turno: '', resultado: 'Moção aprovada por maioria de votos', contra: ['bia'], ausentes: [], url: 'https://pdf' }] };
const dDiv = { ...dPag, vereadores: [{ id: 'ana', nome: 'Ana Lima' }, { id: 'bia', nome: 'Bia Reis' }], votacoes: [pjDiv], proposituras: [{ id: '9', categoria: 'Moção', numero: '12', data: '2026-04-01', solucao: 'Moção aprovada por maioria de votos, sendo contrária a vereadora Bia Reis, com ausência da vereadora Ana Lima, na 14ª Reunião Ordinária realizada no dia 05.05.2026.' }] };
const ctxDiv = { explicacoes: arq, mesa: null, slugs: slugsDosProjetos(dDiv.votacoes) };
const pagDiv = paginaVotacao(pjDiv, dDiv, ctxDiv);
assert.ok(pagDiv.includes('Registros oficiais divergem') && pagDiv.includes('Sem voto deduzido') && pagDiv.includes('P78_ID_PROJETO:9'));
const listaDiv = paginaVotacoes(dDiv, ctxDiv);
assert.ok(listaDiv.includes('Registros oficiais divergem') && !listaDiv.includes('1 contra'));

// Ata conferida à mão que diz outra coisa: mesmo aviso, com a sessão, a data e o link da ata; entrada malformada não entra
const { validarDivergenciasAta, divergenciasDaAta } = await import('../src/regras/votos.js');
const refAta = { divergencias: [{ rotulo: 'Moção nº 12/2026', data: '2026-05-05', sessao: '14ª Reunião Ordinária', documento: 'aprovação por maioria de votos', ata: 'aprovação por unanimidade de votos', url: 'https://www.camarasalto.sp.gov.br/pdf/ata.pdf', conferidaEm: '2026-12-11' }] };
assert.deepEqual(validarDivergenciasAta(refAta), []);
const ataRuim = { divergencias: [{ ...refAta.divergencias[0], url: 'http://outro', ata: 'a — b' }] };
assert.equal(validarDivergenciasAta(ataRuim).length, 2);
// "ficha" é opcional: quando vem, a frase da ficha entra entre a do documento e a da ata
const refFicha = { divergencias: [{ ...refAta.divergencias[0], ficha: 'a emenda aprovada por unanimidade e o projeto por maioria' }] };
assert.deepEqual(validarDivergenciasAta(refFicha), []);
assert.ok(paginaVotacao(pjDiv, { ...dDiv, proposituras: [] }, { ...ctxDiv, divergenciasAta: refFicha }).includes('a ficha do projeto no portal da Câmara registra a emenda aprovada por unanimidade e o projeto por maioria; a ata da 14ª Reunião Ordinária'));
assert.equal(divergenciasDaAta(refAta, pjDiv, pjDiv.eventos[0]).length, 1);
assert.equal(divergenciasDaAta(refAta, pjDiv, { data: '2026-05-06' }).length, 0);
assert.equal(divergenciasDaAta(ataRuim, pjDiv, pjDiv.eventos[0]).length, 0);
const dAta = { ...dDiv, proposituras: [] };
assert.ok(!paginaVotacao(pjDiv, dAta, ctxDiv).includes('Registros oficiais divergem'));
const pagAta = paginaVotacao(pjDiv, dAta, { ...ctxDiv, divergenciasAta: refAta });
assert.ok(pagAta.includes('Registros oficiais divergem') && pagAta.includes('a ata da 14ª Reunião Ordinária, de 05/05/2026, registra aprovação por unanimidade de votos') && pagAta.includes('https://www.camarasalto.sp.gov.br/pdf/ata.pdf'));

// Presença: outro registro oficial diz outra coisa (a contagem segue a lista). Por regra: voto contra em plenário em dia
// de falta na lista. À mão: só enquanto a lista traz a marca anotada. Reunião com ata e sem lista sai quando a data aparece.
const { divergenciasPorRegra, divergenciasDePresenca, sessoesSemLista, validarPresencaDivergencias, fraseDivergencia } = await import('../src/regras/presenca-divergencias.js');
const presD = { ana: { sessoes: [{ data: '2026-08-11', marca: 'A' }, { data: '2026-08-18', marca: 'A' }] }, bia: { sessoes: [{ data: '2026-08-11', marca: 'P' }, { data: '2026-08-18', marca: 'P' }] } };
const votD = [{ rotulo: 'Veto X', eventos: [{ data: '2026-08-11', resultado: 'Veto rejeitado', contra: ['ana', 'bia'], url: 'https://pdf' }, { data: '2026-08-18', resultado: 'Aprovado na comissão', contra: ['ana'] }] }];
assert.deepEqual(divergenciasPorRegra(votD, presD).map((x) => `${x.vereador} ${x.data} ${x.lista}`), ['ana 2026-08-11 A']);
const entradaAta = { vereador: 'ana', data: '2026-08-18', lista: 'A', sessao: '29ª Reunião Ordinária', registra: 'presença na abertura da reunião', url: 'https://www.camarasalto.sp.gov.br/pdf/ata.pdf', conferidaEm: '2026-12-11' };
const refPres = { divergencias: [entradaAta, { ...entradaAta, vereador: 'bia' }], sessoesSemLista: [{ mes: '2026-05', motivo: 'a lista saiu com outros nomes', conferidaEm: '2026-12-11', sessoes: [{ data: '2026-05-05', sessao: '14ª Reunião Ordinária', url: 'https://www.camarasalto.sp.gov.br/pdf/a.pdf' }, { data: '2026-08-11', sessao: '28ª Reunião Ordinária', url: 'https://www.camarasalto.sp.gov.br/pdf/b.pdf' }] }] };
assert.deepEqual(validarPresencaDivergencias(refPres, ['ana', 'bia']), []);
assert.equal(validarPresencaDivergencias(refPres, ['ana']).length, 1);
const todasDiv = divergenciasDePresenca(refPres, { presenca: presD, votacoes: votD });
assert.deepEqual(todasDiv.map((x) => `${x.vereador} ${x.data} ${x.registro}`), ['ana 2026-08-11 votacoes', 'ana 2026-08-18 ata']);
assert.equal(fraseDivergencia(todasDiv[1]), 'a lista de presença marca falta; a ata da 29ª Reunião Ordinária registra presença na abertura da reunião');
assert.deepEqual(sessoesSemLista(refPres, presD)[0].sessoes.map((s) => s.data), ['2026-05-05']);

console.log('ok: votos');
