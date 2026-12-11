import { esc, normalizar } from '../util/texto.js';
import { layout, dataBR, seloFonte, aviso, numero, ENDERECO, ORGANIZACAO } from './base.js';
import { TIPOS, GRUPOS_VOTACAO, tipoProjeto, votosDoEvento, chaveDaFicha, escolherFicha, fichaDoEvento, divergenciasDaAta } from '../regras/votos.js';
import { explicacaoDe, TEMAS } from '../regras/explicacoes.js';
import { criarCasador } from '../regras/nomes.js';
import { OUTROS_NOMES, fichaOficial } from '../config.js';

// Em toda página de votação: "a favor" não está em documento nenhum, é dedução pela lista de presença.
export const avisoDeducao = (prefixo = '') => aviso(`A Câmara publica só quem votou contra e quem faltou à votação. "A favor" não está escrito em nenhum documento: o site deduz, só em votação de plenário, que votou a favor quem a lista de presença da sessão marca como presente e não aparece entre os contrários nem entre os ausentes. Presença na lista não garante presença na hora do voto: o vereador pode ter saído antes da votação sem que o documento registre. Para confirmar um voto, confira a ata da sessão. <a href="${prefixo}fontes.html#votacoes">Veja a regra</a>.`);

export const FRASE_SITUACAO = {
  comissao: 'Votação na comissão: só os membros da comissão votam. O documento oficial lista apenas quem votou contra e quem faltou.',
  'sem-presenca': 'Não houve registro de presença publicado para esta sessão; por isso não dá para acompanhar o voto de todos os envolvidos.',
  'sem-detalhe': 'O documento oficial não lista quem votou contra nesta votação; por isso o site não deduz os votos.',
  'sem-votacao': 'Projeto retirado: não houve votação, então ninguém votou a favor ou contra.',
};
const NOTA_CARTAO = {
  comissao: 'Votação na comissão.',
  'sem-presenca': 'Sem registro de presença nesta sessão.',
  'sem-detalhe': 'Sem lista de votos contra.',
  'sem-votacao': 'Retirado, sem votação.',
};

// Número do rótulo ("nº 27/2026", "n º 39/2026", "n° 71/2025", "nº 04 de 2026", "nº 01 ao PL..."): "27/2026", "04/2026", "01".
// Com número/ano no rótulo, vale o ÚLTIMO (o do projeto: "Veto ao autógrafo nº 17/2026 (PL nº 98/2025)" -> "98/2025";
// "Emenda nº 01 ao PL 93/2025" -> "93/2025"), que separa vetos e emendas de projetos diferentes.
export function numeroDoRotulo(rotulo) {
  const comAno = [...String(rotulo || '').matchAll(/\b(\d{1,4})\s*\/\s*(\d{4})\b/g)];
  if (comAno.length) { const u = comAno[comAno.length - 1]; return `${u[1]}/${u[2]}`; }
  const m = String(rotulo || '').match(/\bn\s*[º°]?\s*\.?\s*(\d+)(?:\s*(?:\/|de)\s*(\d{4}))?/i);
  return m ? (m[2] ? `${m[1]}/${m[2]}` : m[1]) : '';
}
const ultimo = (pj) => pj.eventos[pj.eventos.length - 1];
// Corta na última palavra inteira que cabe em max caracteres (sem reticências).
function cortarPalavra(texto, max) {
  const t = String(texto).trim();
  if (t.length <= max) return t;
  const c = t.slice(0, max + 1);
  const i = c.lastIndexOf(' ');
  let r = (c[max] === ' ' ? c.slice(0, max) : i > 0 ? c.slice(0, i) : t.slice(0, max)).replace(/[\s,;(]+$/, '');
  // Não termina em artigo, preposição, conjunção ou "nº" solto ("...doar ao", "...projeto de lei nº").
  const solta = /\s+(a|ao|aos|as|à|às|o|os|de|do|da|dos|das|e|em|no|na|nos|nas|para|com|por|pelo|pela|que|um|uma|sobre|lei|n[º°o]?\.?|art\.?)$/i;
  while (solta.test(r)) r = r.replace(solta, '').replace(/[\s,;(]+$/, '');
  return r;
}
// Emenda à Lei Orgânica exige dois terços: o presidente vota.
const opcoesDe = (pj) => ({ exigeDoisTercos: tipoProjeto(pj.rotulo) === 'organica' });
// Em veto, "a favor" e "contra" são do veto: a favor mantém, contra derruba.
const rotulosVoto = (pj) => (tipoProjeto(pj.rotulo) === 'veto'
  ? { favor: 'A favor do veto (manter), deduzido pela presença', contra: 'Contra o veto (derrubar)', nFavor: 'pelo veto', nContra: 'contra o veto' }
  : { favor: 'A favor, deduzido pela presença', contra: 'Contra', nFavor: 'a favor', nContra: 'contra' });
// Registros oficiais que divergem: sem placar fechado.
const contagem = (v, r) => (v.divergencias.length ? '' : [
  v.situacao === 'completa' ? `${v.aFavor.length} ${r.nFavor}` : '',
  v.contra.length ? `${v.contra.length} ${r.nContra}` : '',
  v.ausentes.length ? `${v.ausentes.length} ${v.ausentes.length === 1 ? 'ausente' : 'ausentes'}` : '',
].filter(Boolean).join(' · '));

// Ficha do projeto no portal (d.proposituras, campo "solucao"): só vale quando o número/ano do rótulo aponta para uma única ficha.
const cacheFichas = new WeakMap();
function fichasDe(d) {
  if (!cacheFichas.has(d)) {
    const indice = new Map();
    for (const p of d.proposituras || []) {
      if (!p.data || !p.categoria) continue;
      const k = `${p.categoria}|${Number(p.numero)}/${p.data.slice(0, 4)}`;
      indice.set(k, [...(indice.get(k) || []), p]);
    }
    cacheFichas.set(d, { indice, casar: indice.size ? criarCasador(d.vereadores, OUTROS_NOMES) : () => null });
  }
  return cacheFichas.get(d);
}
function votosComFicha(e, pj, d, ctx) {
  const { indice, casar } = fichasDe(d);
  const p = escolherFicha(pj, indice.get(chaveDaFicha(pj)) || []);
  const ficha = p && p.solucao ? { ...fichaDoEvento(pj, e, p.solucao, casar), url: fichaOficial(p.id) } : null;
  const v = votosDoEvento(e, d.presenca, ctx.mesa, { ...opcoesDe(pj), ficha });
  // Ata conferida à mão que diz outra coisa (ctx.divergenciasAta): mais uma divergência, e o placar não fecha.
  for (const x of divergenciasDaAta(ctx.divergenciasAta, pj, e)) v.divergencias.push({ tipo: 'ata', ...x });
  return { ficha, v };
}

function notaDivergencias(v, ficha, r, nomes) {
  if (!v.divergencias.length) return '';
  const placar = (p) => (p === 'unanimidade' ? 'unanimidade' : 'maioria de votos');
  const frases = v.divergencias.map((x) => {
    if (x.tipo === 'placar') return `o documento de votações registra ${placar(x.documento)}; a ficha do projeto no portal da Câmara registra ${placar(x.ficha)}`;
    if (x.tipo === 'contra') return [
      x.soFicha.length ? `a ficha do projeto registra voto contrário de ${nomes(x.soFicha)}, que o documento de votações não lista` : '',
      x.soDocumento.length ? `o documento de votações lista voto contrário de ${nomes(x.soDocumento)}, que a ficha do projeto não cita` : '',
    ].filter(Boolean).join('; ');
    if (x.tipo === 'presenca') return `o documento de votações lista ${nomes(x.ids)} em "${esc(r.contra)}"; a lista de presença da sessão de ${dataBR(v.dataSessao)} marca falta`;
    if (x.tipo === 'ata') return `o documento de votações registra ${esc(x.documento)};${x.ficha ? ` a ficha do projeto no portal da Câmara registra ${esc(x.ficha)};` : ''} a ata da ${esc(x.sessao)}, de ${dataBR(x.data)}, registra ${esc(x.ata)}`;
    return `a ficha do projeto registra a ausência de ${nomes(x.ids)}; a lista de presença marca presença e o documento de votações não traz o nome entre os ausentes`;
  });
  const atas = v.divergencias.filter((x) => x.tipo === 'ata');
  return `${aviso(`<strong>Registros oficiais divergem:</strong> ${frases.join('; ')}. O site mostra os registros como estão e não fecha o placar desta votação.`)}
${ficha && ficha.frase ? `<p class="nota">Na ficha do projeto: "${esc(ficha.frase)}" ${seloFonte(ficha.url, 'ficha no portal da Câmara')}</p>` : ''}
${atas.map((x) => `<p class="nota">Ata lida no site da Câmara em ${dataBR(x.conferidaEm)}. ${seloFonte(x.url, `ata da ${x.sessao}`)}</p>`).join('')}`;
}

function nomesDe(d, prefixo) {
  const nome = Object.fromEntries(d.vereadores.map((v) => [v.id, v.nome]));
  const ordem = new Map(d.vereadores.map((v, i) => [v.id, i]));
  return (ids) => [...ids].sort((a, b) => (ordem.get(a) ?? 99) - (ordem.get(b) ?? 99))
    .map((id) => `<a href="${prefixo}vereador/${esc(id)}.html">${esc(nome[id] || id)}</a>`).join(', ');
}

function blocoEvento(e, pj, d, ctx, prefixo) {
  const { v, ficha } = votosComFicha(e, pj, d, ctx);
  const nomes = nomesDe(d, prefixo);
  const r = rotulosVoto(pj);
  const linha = (classe, rotulo, ids) => (ids.length ? `<p><span class="etiqueta etiqueta-${classe}">${rotulo}</span> ${nomes(ids)}</p>` : '');
  return `<li>
<p class="resultado"><span class="data">${dataBR(v.dataSessao)}</span> ${e.turno ? `${esc(e.turno)}: ` : ''}${esc(e.resultado)}${v.unanimidade && !v.divergencias.length ? ' <span class="etiqueta etiqueta-unanime">unanimidade</span>' : ''}</p>
${v.dataAjustada ? `<p class="nota">Data ajustada: o documento de votações traz ${dataBR(e.data)}, dia sem sessão na lista de presença. A ficha do projeto no portal da Câmara cita a reunião de ${dataBR(v.dataSessao)}; o site usa a data e a presença desse dia. ${seloFonte(ficha.url, 'ficha no portal da Câmara')}</p>` : ''}
${linha('favor', r.favor, v.aFavor)}${linha('contra', r.contra, v.contra)}${linha('ausentes', 'Ausentes na votação', v.ausentes)}${linha('ausentes', 'Faltaram à sessão', v.faltaramSessao)}${linha('ausentes', 'Sem voto deduzido', v.semDeducao)}
${notaDivergencias(v, ficha, r, nomes)}
${v.presidiu ? `<p><span class="etiqueta etiqueta-presidiu">Presidiu a sessão</span> ${nomes([v.presidiu])} (pelo Regimento, o presidente só vota em empate, em matéria que exige dois terços, na eleição da Mesa e em votação secreta)</p>` : ''}
${FRASE_SITUACAO[v.situacao] ? `<p class="nota">${esc(FRASE_SITUACAO[v.situacao])}</p>` : ''}
<p>${seloFonte(e.url, 'PDF oficial')}</p>
</li>`;
}

export function paginaVotacao(pj, d, ctx = {}) {
  const tipo = TIPOS[tipoProjeto(pj.rotulo)];
  const x = explicacaoDe(ctx.explicacoes, pj.rotulo, pj.ementa);
  const slugs = ctx.slugs || new Map();
  const caminho = `votacao/${slugs.get(pj) || 'sem-slug'}.html`;
  // O layout corta o título no primeiro ":"; por isso o título é o resumo, sem ":" e curto, com o número do rótulo no fim (resumos repetem).
  const num = numeroDoRotulo(pj.rotulo);
  const sufixo = num ? ` – nº ${num}` : '';
  const titulo = x ? cortarPalavra(x.resumo.replace(/\.$/, '').replace(/:/g, ' ').replace(/\s+/g, ' '), 53 - sufixo.length) + sufixo : pj.rotulo;
  const descTexto = x ? x.resumo : pj.ementa;
  const descricao = descTexto.length > 155 ? `${cortarPalavra(descTexto, 154)}…` : descTexto;
  const corpo = `<h1>${esc(pj.rotulo)}</h1>
${x ? `<p class="explicacao">${esc(x.resumo)}</p><p class="partido">Tema: ${esc(TEMAS[x.tema] || 'Outros')}</p>` : aviso('Explicação em preparação. Abaixo, o texto oficial da Câmara.')}
<section class="secao cartao"><h2>${esc(tipo.nome)}: o que é</h2><p>${esc(tipo.oQueE)}</p></section>
<section class="secao cartao"><h2>Como foi a votação</h2>${pj.eventos.length ? `${avisoDeducao('../')}<ul class="eventos">${pj.eventos.map((e) => blocoEvento(e, pj, d, ctx, '../')).join('')}</ul>` : '<p>Sem votação registrada.</p>'}</section>
<section class="secao cartao"><h2>Texto oficial</h2><p>${esc(pj.ementa)}</p><p class="partido">Autor: ${esc(pj.autor)}</p>${pj.url ? `<p>${seloFonte(pj.url, 'ficha na Câmara')}</p>` : ''}</section>
<p><a href="../votacoes.html">← Todas as votações</a> · <a href="../fontes.html#votacoes">Como contamos os votos</a></p>`;
  return layout({
    titulo,
    descricao,
    caminho,
    prefixo: '../',
    trilha: [{ nome: 'Câmara', caminho: 'camara.html' }, { nome: 'Votações', caminho: 'votacoes.html' }, { nome: pj.rotulo, caminho }],
    jsonld: { '@context': 'https://schema.org', '@type': 'Article', headline: pj.rotulo, description: x ? x.resumo : pj.ementa, url: `${ENDERECO}${caminho}`, inLanguage: 'pt-BR', dateModified: pj.eventos.length ? ultimo(pj).data : undefined, about: { '@type': 'Legislation', name: pj.rotulo, legislationJurisdiction: 'Salto/SP' }, publisher: ORGANIZACAO },
    corpo,
    atualizadoEm: d.meta.atualizadoEm,
  });
}

export function paginaVotacoes(d, ctx = {}) {
  const slugs = ctx.slugs || new Map();
  const projetos = d.votacoes.filter((pj) => pj.eventos && pj.eventos.length);
  const ordenados = [...projetos].sort((a, b) => (ultimo(b).data || '').localeCompare(ultimo(a).data || ''));
  const totalEventos = projetos.reduce((s, p) => s + p.eventos.length, 0);
  const cartoes = ordenados.map((pj) => {
    const grupo = TIPOS[tipoProjeto(pj.rotulo)].grupo;
    const x = explicacaoDe(ctx.explicacoes, pj.rotulo, pj.ementa);
    const e = ultimo(pj);
    const { v } = votosComFicha(e, pj, d, ctx);
    const nota = v.divergencias.length ? 'Registros oficiais divergem; veja os detalhes na página da votação.' : NOTA_CARTAO[v.situacao];
    const texto = normalizar(`${pj.rotulo} ${pj.ementa} ${x ? x.resumo : ''} ${TEMAS[x && x.tema] || ''}`);
    return `<article class="cartao votacao" data-tipo="${grupo}" data-texto="${esc(texto)}">
<h2 class="votacao-titulo">${slugs.get(pj) ? `<a href="votacao/${esc(slugs.get(pj))}.html">${esc(x ? x.resumo : pj.ementa)}</a>` : esc(x ? x.resumo : pj.ementa)}</h2>
<p class="partido">${esc(pj.rotulo)}${x ? ` · ${esc(TEMAS[x.tema] || 'Outros')}` : ''}</p>
<p class="resultado"><span class="data">${dataBR(v.dataSessao)}</span> ${esc(e.resultado)}${v.unanimidade && !v.divergencias.length ? ' <span class="etiqueta etiqueta-unanime">unanimidade</span>' : ''}</p>
<p>${esc(contagem(v, rotulosVoto(pj))) || ''}${nota ? ` <span class="nota">${nota}</span>` : ''}</p>
</article>`;
  }).join('\n');
  const chips = [['todos', 'Todas'], ...Object.entries(GRUPOS_VOTACAO)].map(([k, nome]) => `<button type="button" class="chip" data-filtro-tipo="${k}" aria-pressed="${k === 'todos'}">${esc(nome)}</button>`).join('');
  const corpo = `<h1>Votações</h1>
<p>${numero(projetos.length)} projetos e ${numero(totalEventos)} votações registradas no documento oficial da Câmara, com explicação em português simples. Abra uma votação para ver quem votou a favor, contra ou faltou.</p>
${avisoDeducao()}
<div class="filtros-votacoes" hidden><div class="chips" role="group" aria-label="Tipo de votação">${chips}</div>
<label for="filtro-votacoes" class="sr-only">Buscar votação</label><input id="filtro-votacoes" type="search" placeholder="Buscar por assunto ou número"><p id="contagem-votacoes" aria-live="polite"></p></div>
<div id="lista-votacoes">${cartoes}</div>`;
  return layout({ titulo: 'Votações da Câmara de Salto/SP explicadas', trilha: [{ nome: 'Câmara', caminho: 'camara.html' }, { nome: 'Votações', caminho: 'votacoes.html' }], mostrarAtualizado: true, descricao: 'Cada projeto votado na Câmara de Salto/SP explicado em português simples: o resultado e quem votou a favor, contra ou faltou, com o PDF oficial.', caminho: 'votacoes.html', corpo, atualizadoEm: d.meta.atualizadoEm });
}
