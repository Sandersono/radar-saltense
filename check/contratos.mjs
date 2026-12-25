import assert from 'node:assert/strict';
import { atualizarContratos } from '../src/coleta/contratos.js';
import { resumirContratacoes, resumirContratos, MODALIDADES } from '../src/regras/contratos.js';
import { decidirAnoContratos, anosParaColetar } from '../src/regras/prefeitura.js';

assert.equal(MODALIDADES[8], 'Dispensa');
assert.equal(MODALIDADES[9], 'Inexigibilidade');
const c = resumirContratacoes([
  { modalidadeId: 8, valorTotalHomologado: 1000, valorTotalEstimado: 1200 },
  { modalidadeId: 8, valorTotalHomologado: 0, valorTotalEstimado: 500 },
  { modalidadeId: 9, valorTotalHomologado: 2000, valorTotalEstimado: 2000 },
  { modalidadeId: 6, valorTotalHomologado: null, valorTotalEstimado: 7000 },
]);
assert.deepEqual(c.porModalidade, {
  6: { nome: 'Pregão eletrônico', quantidade: 1, valor: 0 },
  8: { nome: 'Dispensa', quantidade: 2, valor: 1000 },
  9: { nome: 'Inexigibilidade', quantidade: 1, valor: 2000 },
});
assert.deepEqual(c.total, { quantidade: 4, valor: 3000 });
assert.deepEqual(c.semDisputa, { quantidade: 3, valor: 3000, pctQuantidade: 75, pctValor: 100 });
assert.deepEqual(c.semHomologado, { quantidade: 2 });

const k = resumirContratos([
  { niFornecedor: '11111111000111', nomeRazaoSocialFornecedor: 'A LTDA', valorGlobal: 100 },
  { niFornecedor: '11111111000111', nomeRazaoSocialFornecedor: 'A LTDA', valorGlobal: 50.5 },
  { niFornecedor: '22222222000122', nomeRazaoSocialFornecedor: 'B SA', valorGlobal: 120 },
  { niFornecedor: '12345678901', nomeRazaoSocialFornecedor: 'FULANO DE TAL', valorGlobal: 999 },
  { niFornecedor: '22222222000122', nomeRazaoSocialFornecedor: 'B SA', valorGlobal: 5000, tipoContrato: { nome: 'Empenho' } },
  { niFornecedor: '11111111000111', nomeRazaoSocialFornecedor: 'A LTDA', valorGlobal: 10, tipoContrato: { nome: 'Contrato' } },
]);
assert.equal(k.quantidade, 5);
assert.equal(k.valor, 1279.5);
assert.deepEqual(k.empenhos, { quantidade: 1, valor: 5000 });
assert.deepEqual(k.top, [
  { cnpj: '11111111000111', nome: 'A LTDA', valor: 160.5, contratos: 3 },
  { cnpj: '22222222000122', nome: 'B SA', valor: 120, contratos: 1 },
]);
assert.ok(!JSON.stringify(k).includes('FULANO') && !JSON.stringify(k).includes('12345678901'));
const ano = (ct, cd) => ({ contratos: { quantidade: ct }, contratacoes: { total: { quantidade: cd } }, coletadoEm: 'x' });
assert.equal(decidirAnoContratos(ano(100, 200), ano(0, 0)).manter, true);
assert.equal(decidirAnoContratos(ano(100, 200), ano(100, 0)).manter, true);
assert.equal(decidirAnoContratos(ano(100, 200), ano(40, 200)).manter, true);
assert.equal(decidirAnoContratos(ano(100, 200), ano(50, 100)).manter, false);
assert.equal(decidirAnoContratos(ano(100, 200), ano(120, 210)).manter, false);
assert.equal(decidirAnoContratos(ano(0, 0), ano(0, 0)).manter, false);
assert.equal(decidirAnoContratos(undefined, ano(0, 0)).manter, false);

const em = (iso) => Date.parse(iso);
assert.deepEqual(anosParaColetar({ 2026: { coletadoEm: '2026-12-28T12:00:00Z' } }, 2027, em('2027-01-05T12:00:00Z')), [2027, 2026]);
assert.deepEqual(anosParaColetar({ 2027: { coletadoEm: '2027-01-18T12:00:00Z' }, 2026: { coletadoEm: '2027-01-10T12:00:00Z' } }, 2027, em('2027-01-20T12:00:00Z')), [2026]);
assert.deepEqual(anosParaColetar({ 2026: { coletadoEm: '2027-01-16T12:00:00Z' } }, 2027, em('2027-01-20T12:00:00Z')), [2027]);
assert.deepEqual(anosParaColetar({ 2026: { coletadoEm: '2027-01-16T12:00:00Z' }, 2027: { coletadoEm: '2027-01-19T12:00:00Z' } }, 2027, em('2027-01-20T12:00:00Z')), []);
assert.deepEqual(anosParaColetar({}, 2027, em('2027-03-01T12:00:00Z')), [2027, 2026]);
// Janela pela metade continua no dia seguinte, sem esperar 7 dias.
assert.deepEqual(anosParaColetar({ 2026: { coletadoEm: '2027-01-16T12:00:00Z' }, 2027: { coletadoEm: '2027-01-19T12:00:00Z' } }, 2027, em('2027-01-20T12:00:00Z'), { 2027: { janela: { feitas: [] } } }), [2027]);

// Tipos que entram como "contrato" (o site explica a conta).
assert.deepEqual(k.porTipo, { 'Sem tipo': 4, Contrato: 1 });

// Coleta incremental: registro compacto, resumo igual ao da coleta completa, janelas e arquivo.
const { registroContrato, registroContratacao, resumirRegistros, novaJanela, serializarRegistros } = await import('../src/regras/contratos.js');
assert.deepEqual(registroContrato({ niFornecedor: '12345678901', nomeRazaoSocialFornecedor: 'FULANO', valorGlobal: 9, tipoContrato: { nome: 'Comodato' } }), ['Comodato', 9, '', '']);
assert.deepEqual(registroContrato({ niFornecedor: '11.111.111/0001-11', nomeRazaoSocialFornecedor: 'A LTDA 123.456.789-01', valorGlobal: '10.5' }), ['', 10.5, '11111111000111', 'A LTDA']);
const reg = { ate: '2026-11-23', contratacoes: { x: registroContratacao({ modalidadeId: 8, valorTotalHomologado: 100 }), y: [6, 0] }, contratos: { a: ['Contrato (termo inicial)', 50, '11111111000111', 'A'], b: ['Empenho', 7, '', ''], c: ['Comodato', 0, '', ''] } };
const res = resumirRegistros(reg, '2026-12-01T10:00:00Z');
assert.deepEqual(res.contratacoes.total, { quantidade: 2, valor: 100 });
assert.equal(res.contratacoes.semDisputa.quantidade, 1);
assert.deepEqual([res.contratos.quantidade, res.contratos.empenhos.quantidade, res.contratos.porTipo.Comodato, res.ate], [2, 1, 1, '2026-11-23']);
assert.equal(novaJanela({ ate: '2026-11-23' }, 2026, '2026-11-30').modo, 'atualizacao');
assert.equal(novaJanela({ ate: '2026-11-23' }, 2026, '2026-11-30').desde, '2026-11-21'); // relê 2 dias: a busca do PNCP atrasa
assert.equal(novaJanela({ ate: '2026-11-30' }, 2026, '2026-11-30'), null);
assert.deepEqual(novaJanela(null, 2026, '2026-11-30'), { modo: 'publicacao', desde: '2026-01-01', fim: '2026-11-30', feitas: [], parte: null });
assert.equal(novaJanela(null, 2026, '2027-01-04').fim, '2026-12-31');
assert.equal(novaJanela(null, 2027, '2026-12-31'), null); // 1º de janeiro: nada publicado ainda
const salvoReg = { 2026: { ...reg, janela: { modo: 'atualizacao', desde: '2026-11-23', fim: '2026-11-30', feitas: ['k'], parte: { id: 'c8', pagina: 2, vistos: ['x'], total: 3 } } } };
assert.deepEqual(JSON.parse(serializarRegistros(salvoReg)), salvoReg);
assert.deepEqual(JSON.parse(serializarRegistros({ 2027: { ate: null, janela: null, contratacoes: {}, contratos: {} } })), { 2027: { ate: null, janela: null, contratacoes: {}, contratos: {} } });

// Valor lançado errado no PNCP (697/2024): fora da soma e do ranking enquanto o PNCP mostrar esse valor.
const { descontarValoresErrados } = await import('../src/regras/contratos.js');
const ID697 = '46634507000106-2-000697/2024';
const comErro = resumirRegistros({ contratos: { [ID697]: ['Contrato (termo inicial)', 18112024, '24281268000107', 'AUTO MECANICA BARROS'], x: ['', 100, '24281268000107', 'AUTO MECANICA BARROS'] } }, 'x').contratos;
assert.deepEqual([comErro.quantidade, comErro.valor, comErro.top[0].valor, comErro.foraDaConta], [1, 100, 100, [ID697]]);
assert.equal(resumirRegistros({ contratos: { [ID697]: ['', 1581.85, '24281268000107', 'A'] } }, 'x').contratos.valor, 1581.85); // corrigido no PNCP: volta
const top = (pares) => pares.map(([cnpj, valor, contratos]) => ({ cnpj, nome: cnpj, valor, contratos }));
const salvo = { 2025: { contratos: { quantidade: 50, valor: 18400000, top: top([['24281268000107', 18181457.14, 47], ['b', 110000, 1], ['c', 90000, 2]]) } } };
const d1 = descontarValoresErrados(salvo);
assert.deepEqual([d1[2025].contratos.quantidade, d1[2025].contratos.valor, d1[2025].contratos.top.map((t) => t.cnpj), d1[2025].contratos.foraDaConta], [49, 287976, ['b', 'c'], [ID697]]);
assert.deepEqual(descontarValoresErrados(d1), d1); // uma vez só
assert.equal(salvo[2025].contratos.valor, 18400000); // não muda o salvo
const altoResto = descontarValoresErrados({ 2025: { contratos: { quantidade: 2, valor: 1, top: top([['24281268000107', 18112024 + 70000, 2], ['b', 60000, 1]]) } } });
assert.deepEqual(altoResto[2025].contratos.top.map((t) => [t.cnpj, t.valor]), [['24281268000107', 70000], ['b', 60000]]);

// Textos: tipos de contrato (sem contagem por tipo) e data do cartão do topo.
const { notaTipos, notaForaDaConta, ateColeta } = await import('../src/site/prefeitura.js');
assert.ok(!notaTipos({ porTipo: { Comodato: 3 } }).includes('3 comodatos'));
assert.ok(notaForaDaConta({ foraDaConta: [ID697] }).includes('18.112.024,00'));
assert.equal(notaForaDaConta({}), '');
assert.equal(ateColeta(2026, { ate: '2026-11-30', coletadoEm: '2026-12-01T10:00:00Z' }), ' (até 30/11/2026)');
assert.equal(ateColeta(2026, { coletadoEm: '2026-11-16T16:44:50Z' }), ' (até 16/11/2026)');
assert.equal(ateColeta(2025, { coletadoEm: '2026-11-16T16:44:50Z' }), '');
assert.equal(ateColeta(2026, { ate: '2026-12-31' }), '');
// Registros já até ontem: nada a baixar, mas o resumo sai dos registros (não fica preso no resumo antigo).
const emDia = await atualizarContratos([2026], { 2026: { ate: '2026-11-30', janela: null, contratacoes: {}, contratos: {} } }, { agora: new Date('2026-12-01T12:00:00Z') });
assert.equal(emDia.erro, null);
assert.ok(emDia.anos[2026], 'resumo do ano em dia');
console.log('ok: contratos');
