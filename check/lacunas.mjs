import assert from 'node:assert/strict';
import { mesMenos, mesesEntre, lacunasDaSerie, detectarLacunas, conciliarLacunas, validarLacunas, lacunasPublicas, diasEmAberto, registroLegivel } from '../src/regras/lacunas.js';

assert.equal(mesMenos('2026-01', 1), '2025-12');
assert.equal(mesMenos('2025-12', -1), '2026-01');
assert.deepEqual(mesesEntre('2025-11', '2026-02'), ['2025-11', '2025-12', '2026-01', '2026-02']);

// Mês sem dado, mês incompleto e mês muito abaixo dos vizinhos; mês um pouco menor não é lacuna.
const valores = { '2025-01': 100, '2025-02': 110, '2025-03': 5, '2025-05': 90, '2025-06': 40, '2025-07': 100, '2025-08': 95 };
assert.deepEqual(
  lacunasDaSerie(valores, { inicio: '2025-01', fim: '2025-08', incompletos: ['2025-03'] }).map((l) => `${l.mes} ${l.tipo}`),
  ['2025-03 incompleto', '2025-04 sem dado', '2025-06 abaixo'],
);
assert.deepEqual(lacunasDaSerie({ '2025-01': 100, '2025-02': 60, '2025-03': 100 }, { inicio: '2025-01', fim: '2025-03' }), []);

// Séries do site: o mês corrente e o anterior ainda não são esperados; série sem dado não é avaliada.
const grupos = (v) => ({ grupos: { vereadores: { total: v, pessoas: v ? 11 : 0 }, assessores: { total: 0, pessoas: 0 }, servidores: { total: 0, pessoas: 0 } } });
const d = { camara: { folha: { meses: { '2025-01': grupos(100), '2025-02': { ...grupos(0), parcial: true }, '2025-04': grupos(100), '2025-05': { ...grupos(0), parcial: true } } } }, meta: { despesasMensais: {} } };
const det = detectarLacunas(d, '2025-05-11');
assert.deepEqual(det.avaliadas, ['folha-camara']);
assert.deepEqual(det.lacunas.map((l) => `${l.serie} ${l.mes} ${l.tipo}`), ['folha-camara 2025-02 incompleto', 'folha-camara 2025-03 sem dado']);

// Registro: lacuna nova entra "a conferir" com a data de hoje; a conferência feita à mão fica; a que sumiu é resolvida.
const conferida = { serie: 'folha-camara', mes: '2025-02', tipo: 'incompleto', origem: 'fonte', primeiroRegistro: '2025-03-01', conferidaEm: '2025-03-02', evidencia: 'https://exemplo.gov.br/', oQueAFonteMostra: 'Só férias.', resolvidaEm: null };
const antiga = { serie: 'folha-camara', mes: '2025-01', tipo: 'sem dado', origem: 'fonte', primeiroRegistro: '2025-02-01', conferidaEm: '2025-02-02', evidencia: 'https://exemplo.gov.br/', oQueAFonteMostra: 'Nada.', resolvidaEm: null };
const outra = { serie: 'despesas-tce', mes: '2025-01', tipo: 'sem dado', origem: 'a conferir', primeiroRegistro: '2025-04-01', resolvidaEm: null };
const c = conciliarLacunas({ lacunas: [conferida, antiga, outra] }, det, '2025-05-11');
const por = Object.fromEntries(c.registro.lacunas.map((l) => [`${l.serie} ${l.mes}`, l]));
assert.deepEqual(por['folha-camara 2025-02'], conferida);
assert.equal(por['folha-camara 2025-01'].resolvidaEm, '2025-05-11');
assert.equal(por['folha-camara 2025-03'].origem, 'a conferir');
assert.equal(por['folha-camara 2025-03'].primeiroRegistro, '2025-05-11');
assert.equal(por['despesas-tce 2025-01'].resolvidaEm, null); // série não avaliada hoje: fica como está
assert.ok(c.avisos.some((a) => a.includes('2025-03') && a.includes('a conferir')));
assert.equal(conciliarLacunas(c.registro, det, '2025-05-12').registro.lacunas.length, 4); // rodar de novo não duplica

// Só vai para o site a lacuna em aberto, com origem "fonte" e conferência completa.
assert.deepEqual(lacunasPublicas(c.registro).map((l) => l.mes), ['2025-02']);
assert.deepEqual(validarLacunas(c.registro), []);
assert.equal(validarLacunas({ lacunas: [{ ...conferida, evidencia: null }] }).length, 1);
assert.deepEqual(lacunasPublicas({ lacunas: [{ ...conferida, evidencia: null }] }), []);
assert.equal(diasEmAberto(conferida, '2025-03-31'), 30);

// O tipo mudou depois da conferência: o robô não mexe no que foi preenchido à mão, só anota e tira o item do site.
const mudou = conciliarLacunas({ lacunas: [{ ...conferida, tipo: 'sem dado' }] }, det, '2025-05-11').registro;
const item = mudou.lacunas.find((l) => l.mes === '2025-02');
assert.deepEqual([item.tipo, item.origem, item.conferidaEm, item.tipoAgora], ['sem dado', 'fonte', '2025-03-02', 'incompleto']);
assert.deepEqual(lacunasPublicas(mudou), []);
// Arquivo com forma errada não é conciliado (o robô não regrava por cima).
assert.equal(registroLegivel(c.registro), true);
assert.equal(registroLegivel({ lacuna: [] }), false);
assert.equal(registroLegivel({ lacunas: [null] }), false);
console.log('ok: lacunas');
