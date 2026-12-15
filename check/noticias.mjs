import assert from 'node:assert/strict';
import { lerNoticias, escolherNoticias } from '../src/regras/noticias.js';

const S = 'https://salto.sp.gov.br/';
const itens = lerNoticias([
  { date: '2026-12-01T10:00:00', title: { rendered: 'Concorr&#234;ncia P&#250;blica n&#186; 01/2026 &#8211; Servi&#231;os Funer&#225;rios' }, link: `${S}a/` },
  { date: '2026-12-14T08:00:00', title: { rendered: 'Prefeitura entrega <b>pr&#233;dio</b> &#038; CPF 123.456.789-09' }, link: `${S}b/` },
  { date: '2026-12-14T08:00:00', title: { rendered: 'Repetida' }, link: `${S}b/` },
  { date: '2026-12-15T08:00:00', title: { rendered: 'Outro site' }, link: 'https://salto.sp.gov.br.exemplo.com/' },
  { date: '', title: { rendered: 'Sem data' }, link: `${S}c/` },
]);
assert.deepEqual(itens.map((n) => n.tipo), ['noticia', 'licitacao'], 'mais nova primeiro; sem repetida, sem data ou de outro site');
assert.equal(itens[0].titulo, 'Prefeitura entrega prédio & CPF [omitido]');
assert.equal(itens[1].titulo, 'Concorrência Pública nº 01/2026 – Serviços Funerários');
assert.deepEqual(lerNoticias({ code: 'erro' }), []);
const velha = { coletadoEm: '2026-12-14', itens };
const nova = { coletadoEm: '2026-12-15', itens };
assert.equal(escolherNoticias(nova, velha), nova);
assert.equal(escolherNoticias(velha, nova), nova);
assert.equal(escolherNoticias(null, undefined), null);
console.log('noticias: ok');
