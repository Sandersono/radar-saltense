import { esc } from '../util/texto.js';
import { FAIXAS_IEGM, DIMENSOES_IEGM, MUNICIPIOS_IEGM } from '../regras/iegm.js';
import { layout, ORGANIZACAO, ENDERECO, reais, reaisCentavos, numero, quandoBR, dataBR, seloFonte, link, aviso, cartaoNumero, sumario, paginaAusente } from './base.js';
import { VALORES_ERRADOS } from '../regras/contratos.js';
import { CARGOS } from './mandatario.js';
import { cartaoCampanha } from './campanha.js';
import { NOMES_MES } from './impostometro.js';
import { cartaoPromessas } from './promessas.js';
import { cartaoObras } from './obras.js';

export const URL_PREFEITURA = 'https://salto.sp.gov.br/';
export const URL_IEGM = 'https://iegm.tce.sp.gov.br/';
export const URL_OBRAS = 'https://paineldeobras.tce.sp.gov.br/';
export const URL_PNCP = 'https://pncp.gov.br/app/orgaos/46634507000106';

const NIVEL = { C: 1, 'C+': 2, B: 3, 'B+': 4, A: 5 };
const significado = (f) => (FAIXAS_IEGM[f] || '').toLowerCase();
const cnpjBR = (c) => esc(String(c).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5'));
const MAX_OBJETO = 140;
function objetoHtml(txt) {
  if (txt.length <= MAX_OBJETO) return esc(txt);
  const corte = txt.slice(0, MAX_OBJETO);
  const curto = corte.slice(0, Math.max(corte.lastIndexOf(' '), 1)).replace(/[\s,;.\-]+$/, '');
  return `${esc(curto)}…<details><summary>ver descrição completa</summary>${esc(txt)}</details>`;
}
const nomeMes = (aaaamm) => { const m = Number(aaaamm.split("-")[1]); return `${NOMES_MES[m - 1]}`; };
const pct = (v, total) => `${Math.round((v / total) * 1000) / 10}`.replace('.', ',');

// Linha de barra com um texto no lugar do número (faixa do IEGM) ou um número de contratações.
const linhaBarra = (rotulo, largura, num, destaque = false) =>
  `<li><span class="rotulo">${destaque ? `<strong>${esc(rotulo)}</strong>` : esc(rotulo)}</span><span class="trilho"><span class="barra" style="width:${largura.toFixed(1)}%"></span></span><span class="num">${num}</span></li>`;

const barraFaixa = (rotulo, f, destaque) => (NIVEL[f]
  ? linhaBarra(rotulo, (NIVEL[f] / 5) * 100, `<strong>${esc(f)}</strong> <small>${esc(significado(f))}</small>`, destaque)
  : `<li><span class="rotulo">${esc(rotulo)}</span><span class="trilho"><span class="vazio">sem nota</span></span><span class="num"></span></li>`);

function secaoNota(p) {
  if (!p.iegm) return '';
  const anos = Object.keys(p.iegm.anos).filter((a) => p.iegm.anos[a].Salto && p.iegm.anos[a].Salto.iegm).sort();
  if (!anos.length) return '';
  const ult = anos[anos.length - 1];
  const s = p.iegm.anos[ult].Salto;
  // O TCE-SP chama a edição de "IEG-M {ano+1} (Ano Base: {ano})"; o nome da edição não é a data em que saiu.
  const linhaTempo = anos.map((a) => barraFaixa(`ano-base ${a} · edição IEG-M ${Number(a) + 1}`, p.iegm.anos[a].Salto.iegm, a === ult)).join('');
  const areas = Object.entries(DIMENSOES_IEGM).filter(([k]) => k !== 'iegm').map(([k, nome]) => barraFaixa(nome, s[k])).join('');
  const cidades = ['Salto', ...MUNICIPIOS_IEGM.filter((m) => m !== 'Salto')].filter((m) => p.iegm.anos[ult][m]);
  const tabela = cidades.map((m) => {
    const f = p.iegm.anos[ult][m].iegm;
    return `<tr><td data-rotulo="Cidade">${m === 'Salto' ? '<strong>Salto</strong>' : esc(m)}</td><td data-rotulo="Nota geral">${f ? esc(f) : '—'}</td><td data-rotulo="O que significa">${esc(significado(f)) || '—'}</td></tr>`;
  }).join('');
  return `<section id="nota" class="secao cartao">
<h2>A nota do Tribunal de Contas</h2>
<p>O Tribunal de Contas do Estado (TCE-SP) dá uma nota à gestão de cada cidade, o IEG-M. A nota vai de C (baixo nível de adequação) até A (altamente efetiva).</p>
<div class="grade-numeros">
${cartaoNumero({ valor: s.iegm || '—', rotulo: `${s.iegm ? `${significado(s.iegm)}; ` : ''}ano-base ${esc(ult)} (edição IEG-M ${Number(ult) + 1})` })}
</div>
<h3>Ano a ano</h3>
<ul class="barras">${linhaTempo}</ul>
<h3>Por área, em ${esc(ult)}</h3>
<ul class="barras">${areas}</ul>
<h3>Salto e cidades vizinhas, em ${esc(ult)}</h3>
<table class="tabela-empilha"><thead><tr><th>Cidade</th><th>Nota geral</th><th>O que significa</th></tr></thead><tbody>${tabela}</tbody></table>
<p class="nota">O TCE-SP chama o ano-base ${esc(ult)} de "IEG-M ${Number(ult) + 1}"; esse é o nome da edição, não a data em que a nota saiu. A nota mede a gestão em cada área a partir de questionários e dados enviados ao TCE. "Defesa Civil" é a área que o TCE-SP chama de i-Cidade, "Proteção dos Cidadãos (Defesa Civil)": mede o planejamento da cidade para acidentes e desastres.</p>
<p>${seloFonte(URL_IEGM, 'painel do IEG-M (TCE-SP)')}</p>
</section>`;
}

const MAX_LISTA = 8;
const listaNoticias = (itens) => `<ul class="lista lista-compacta">${itens.slice(0, MAX_LISTA).map((n) => `<li><span class="num">${esc(dataBR(n.data))}</span> ${link(n.url, esc(n.titulo))}</li>`).join('')}</ul>`;

// O que a Prefeitura publica no site dela: só título, dia e link. Nenhum número do Radar sai daqui.
export function secaoNoticias(p) {
  const x = p.noticias;
  if (!x || !x.itens.length) return '';
  const noticias = x.itens.filter((n) => n.tipo === 'noticia');
  const licitacoes = x.itens.filter((n) => n.tipo === 'licitacao');
  return `<section id="noticias" class="secao cartao">
<h2>O que a Prefeitura publicou</h2>
${aviso('Estes títulos são da própria Prefeitura: mostram a versão dela, e o Radar não conferiu o conteúdo. Servem para saber o que está acontecendo. Os números do Radar vêm de bases oficiais, como TCE-SP, Tesouro Nacional e PNCP.')}
${noticias.length ? `<h3>Notícias</h3>\n${listaNoticias(noticias)}` : ''}
${licitacoes.length ? `<h3>Licitações, concessões e suspensões</h3>\n${listaNoticias(licitacoes)}` : ''}
<p class="nota">Lista lida em ${esc(quandoBR(x.coletadoEm))}.</p>
<p>${seloFonte(`${URL_PREFEITURA}noticias/`, 'notícias no site da Prefeitura')}</p>
</section>`;
}

function secaoObras(p) {
  const o = p.obras;
  if (!o) return '';
  const paralisadas = o.obras.filter((x) => x.paralisada).length;
  const total = o.obras.reduce((s, x) => s + x.valor, 0);
  const linhas = o.obras.map((x) => `<tr><td data-rotulo="Obra">${objetoHtml(x.objeto)}${x.contratante ? `<br><small>${esc(x.contratante)}</small>` : ''}</td><td data-rotulo="Situação">${x.paralisada ? `<strong class="situacao-paralisada">${esc(x.situacao)}</strong>` : esc(x.situacao) || '—'}</td><td data-rotulo="Empresa">${esc(x.contratado)}${x.cnpj ? `<br><small>CNPJ ${cnpjBR(x.cnpj)}</small>` : ''}</td><td data-rotulo="Valor">${x.valor ? reais(x.valor) : '—'}</td><td data-rotulo="Ano">${x.ano || '—'}</td></tr>`).join('');
  return `<section id="obras" class="secao cartao">
<h2>Obras no painel do TCE-SP</h2>
<p>${numero(o.obras.length)} ${o.obras.length === 1 ? 'obra cadastrada' : 'obras cadastradas'}, somando <strong>${reais(total)}</strong>. ${paralisadas ? `${numero(paralisadas)} ${paralisadas === 1 ? 'está paralisada' : 'estão paralisadas'}` : 'Nenhuma está paralisada'}. Data-base do painel: ${esc(o.dataBase)}.</p>
<table class="tabela-empilha"><thead><tr><th>Obra</th><th>Situação</th><th>Empresa</th><th>Valor</th><th>Ano</th></tr></thead><tbody>${linhas}</tbody></table>
<p class="nota">Só aparecem obras que o órgão cadastrou no sistema do TCE. O painel não informa datas nem o quanto já foi feito.</p>
<p>${seloFonte(URL_OBRAS, 'Painel de Obras (TCE-SP)')}</p>
</section>`;
}

// "Contrato" aqui é todo registro de contrato do PNCP que não é empenho, qualquer que seja o tipo lançado lá.
// A contagem por tipo saiu do site: o tipo vem lançado errado em parte dos registros (dossiê de 24/12/2026, B-C5).
export function notaTipos() {
  return '<p class="nota">Aqui "contrato" é todo registro de contrato publicado no PNCP que não é empenho, qualquer que seja o tipo lançado lá. O site não separa os contratos por tipo porque o tipo lançado no PNCP nem sempre bate com o objeto: há serviços e obras marcados como "comodato" ou "arrendamento". A data usada é a de publicação no PNCP, não a da assinatura.</p>';
}

// Registro com valor lançado errado no PNCP (regras/contratos.js, VALORES_ERRADOS): fora da soma e do ranking, com o valor publicado à vista.
export function notaForaDaConta(ct) {
  const itens = VALORES_ERRADOS.filter((e) => (ct.foraDaConta || []).includes(e.id));
  return itens.map((e) => `<p class="nota">Conferido em ${dataBR(e.conferidoEm)}: o contrato ${esc(e.numero)} (${esc(e.empresa)}, ${esc(e.objeto)}) aparece no PNCP com valor de ${reaisCentavos(e.valorPublicado)}, o mesmo número da data de assinatura (${dataBR(e.assinatura)}); a compra de origem (${esc(e.compra.numero)}) estima ${reaisCentavos(e.compra.estimado)}. Por isso ele fica fora da soma e do ranking acima.</p>
<p>${seloFonte(e.url, `contrato ${e.numero} no PNCP`)} ${seloFonte(e.compra.url, `compra ${e.compra.numero} no PNCP`)}</p>`).join('\n');
}

// Dia (dd/mm/aaaa, horário de São Paulo) de um instante ISO.
const diaSP = (iso) => new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
// Ano ainda aberto na coleta: o número vale "até" o último dia lido (x.ate) ou, sem ele, o dia da coleta.
// Ano fechado (lido até 31/12 ou coletado depois de terminar) não leva data.
export const ateColeta = (ano, x) => {
  const dia = x && x.ate ? dataBR(x.ate) : x && Number.isFinite(Date.parse(x.coletadoEm)) ? diaSP(x.coletadoEm) : '';
  return dia && dia.endsWith(String(ano)) && dia !== `31/12/${ano}` ? ` (até ${dia})` : '';
};

const barrasQuantidade = (pares, total) => `<ul class="barras">${pares.map(([rotulo, q]) => linhaBarra(rotulo, total > 0 ? (q / total) * 100 : 0, `${numero(q)} <small>(${pct(q, total)}%)</small>`)).join('')}</ul>`;

function blocoAno(ano, x) {
  const cd = x.contratacoes;
  const ct = x.contratos;
  const mods = Object.values(cd.porModalidade).sort((a, b) => b.quantidade - a.quantidade).map((m) => [m.nome, m.quantidade]);
  const top = ct.top.map((e) => `<tr><td data-rotulo="Empresa">${esc(e.nome)}<br><small>CNPJ ${cnpjBR(e.cnpj)}</small></td><td data-rotulo="Contratos">${numero(e.contratos)}</td><td data-rotulo="Valor">${reais(e.valor)}</td></tr>`).join('');
  return `<h3>Compras em ${esc(ano)}</h3>
<p>Em ${esc(ano)}, <strong>${cd.semDisputa.pctQuantidade}%</strong> das contratações (${numero(cd.semDisputa.quantidade)} de ${numero(cd.total.quantidade)}) foram feitas sem licitação (por dispensa ou inexigibilidade).</p>
<p class="nota">A lei permite comprar sem licitação em casos como valor baixo, emergência ou fornecedor único. Isto é um fato, não uma acusação. Parte das dispensas eletrônicas tem disputa de preço entre fornecedores.</p>
${barrasQuantidade(mods, cd.total.quantidade)}
<p class="nota">O PNCP não traz o valor final de ${numero(cd.semHomologado.quantidade)} das ${numero(cd.total.quantidade)} contratações; por isso aqui contamos quantas foram, não quanto custaram.</p>
<h3>Contratos publicados no PNCP em ${esc(ano)}</h3>
<p><strong>${numero(ct.quantidade)}</strong> contratos, somando <strong>${reais(ct.valor)}</strong>.${ct.empenhos.quantidade ? ` Outros ${numero(ct.empenhos.quantidade)} registros são empenhos (${reais(ct.empenhos.valor)}) e ficam fora dessa soma.` : ''}</p>
${notaTipos(ct)}
${top ? `<h3>As ${numero(ct.top.length)} empresas com mais valor contratado em ${esc(ano)}</h3>
<table class="tabela-empilha"><thead><tr><th>Empresa</th><th>Contratos</th><th>Valor</th></tr></thead><tbody>${top}</tbody></table>
<p class="nota">Valor total dos contratos publicados no ano, que pode valer por mais de um ano. Só empresas com CNPJ aparecem pelo nome.${ct.top.length < 10 && (ct.foraDaConta || []).length ? ' A lista tem menos de 10 empresas porque o resumo guardado deste ano só tem as 10 primeiras, e uma delas saiu da conta (abaixo).' : ''}</p>` : ''}
${notaForaDaConta(ct)}
<p class="nota">Dados coletados em ${esc(quandoBR(x.coletadoEm))}${x.ate ? `, com o que o PNCP publicou até ${esc(dataBR(x.ate))}` : ''}.</p>`;
}

// Anos com contratações já registradas, do mais novo ao mais velho (ano recém-aberto, sem nada, não aparece).
const anosComCompras = (p) => Object.keys(p.contratos).filter((a) => p.contratos[a].contratacoes && p.contratos[a].contratacoes.total && p.contratos[a].contratacoes.total.quantidade > 0).sort().reverse();

function secaoCompras(p) {
  const anos = anosComCompras(p);
  if (!anos.length) return '';
  const [recente, ...outros] = anos;
  return `<section id="compras" class="secao cartao">
<h2>Como a Prefeitura compra</h2>
<p>Toda compra ou contratação da Prefeitura vai para o Portal Nacional de Contratações Públicas (PNCP). Aqui estão as contratações, por modalidade, e as empresas com contratos publicados no PNCP.</p>
${blocoAno(recente, p.contratos[recente])}
${outros.map((a) => `<details><summary>Compras em ${esc(a)}</summary>${blocoAno(a, p.contratos[a])}</details>`).join('\n')}
<p>${seloFonte(URL_PNCP, 'PNCP, página da Prefeitura')}</p>
</section>`;
}

function atalhos(d, p) {
  const c = [];
  if (p.iegm) {
    const anos = Object.keys(p.iegm.anos).filter((a) => p.iegm.anos[a].Salto && p.iegm.anos[a].Salto.iegm).sort();
    const ult = anos[anos.length - 1];
    const f = ult && p.iegm.anos[ult].Salto.iegm;
    if (f) c.push(cartaoNumero({ valor: f, rotulo: `nota do TCE à gestão (ano-base ${esc(ult)})`, href: '#nota' }));
  }
  if (d.obras) {
    const par = d.obras.resumo.paralisadas;
    c.push(cartaoNumero({ valor: numero(d.obras.resumo.total), rotulo: `obras na lista${par ? ` (${numero(par)} ${par === 1 ? 'paralisada ou inacabada' : 'paralisadas ou inacabadas'})` : ''}`, href: 'obras.html' }));
  } else if (p.obras) {
    const par = p.obras.obras.filter((x) => x.paralisada).length;
    c.push(cartaoNumero({ valor: numero(p.obras.obras.length), rotulo: `obras no painel do TCE${par ? ` (${numero(par)} ${par === 1 ? 'paralisada' : 'paralisadas'})` : ''}`, href: '#obras' }));
  }
  const anosC = anosComCompras(p);
  if (anosC.length) {
    const a = anosC[0];
    c.push(cartaoNumero({ valor: numero(p.contratos[a].contratacoes.total.quantidade), rotulo: `contratações em ${esc(a)}${ateColeta(a, p.contratos[a])}`, href: '#compras' }));
  }
  if (d.promessas) c.push(cartaoNumero({ valor: numero(d.promessas.resumo.total), rotulo: 'promessas do plano de governo', href: 'promessas.html' }));
  if (p.campanhaPrefeito) c.push(cartaoNumero({ valor: reais(p.campanhaPrefeito.total), rotulo: 'de campanha do prefeito em 2024', href: '#campanha' }));
  if (d.gastos) {
    const ano = Object.keys(d.gastos.anos).sort().pop();
    const g = d.gastos.anos[ano];
    const ate = g.ultimoMes && g.mesesPublicados < 12 ? ` até ${nomeMes(g.ultimoMes)}` : '';
    c.push(cartaoNumero({ valor: reais(g.total), rotulo: `pagos em ${ano}${ate} (Raio-X dos gastos)`, href: 'gastos.html' }));
  }
  if (d.receitas && d.receitas.temOficialAno) c.push(cartaoNumero({ valor: reais(d.receitas.oficialAno), rotulo: `de impostos da cidade em ${d.receitas.anoAtual}, dado oficial${d.receitas.ultimoMesOficial ? ` até ${nomeMes(d.receitas.ultimoMesOficial)}` : ''} (Impostômetro)`, href: 'impostometro.html' }));
  return c.length ? `<section class="secao"><div class="grade-numeros">\n${c.join('\n')}\n</div></section>` : '';
}

// Prefeito e vice-prefeito, com link para a página de cada um (só os que saíram nesta geração).
function secaoQuem(m = {}) {
  const itens = Object.entries(CARGOS).filter(([k, c]) => m[k] && m[k].nome && !paginaAusente(c.caminho));
  if (!itens.length) return '';
  return `<section id="quem" class="secao cartao">
<h2>Quem governa</h2>
<ul class="lista lista-compacta">${itens.map(([k, c]) => `<li><a href="${c.caminho}">${esc(m[k].nome)}</a> <span class="num">${c.cargo}</span></li>`).join('')}</ul>
<p class="nota">Projetos enviados à Câmara, vetos, candidaturas e bens declarados ao TSE.</p>
${paginaAusente('mandato-2021-2024.html') ? '' : '<p>Mandato anterior: <a href="mandato-2021-2024.html">o raio-X de 2021 a 2024</a>.</p>'}
</section>`;
}

// opcoes.mandatarios: pessoas de data/referencia/tse-candidatos.json (prefeito e vice).
export function paginaPrefeitura(d, opcoes = {}) {
  const p = d.prefeitura || { iegm: null, obras: null, contratos: {}, campanhaPrefeito: null };
  const vazio = !p.iegm && !p.obras && !d.obras && !anosComCompras(p).length
    ? aviso('Os dados da Prefeitura ainda não foram coletados.')
    : '';
  const secoes = `${secaoQuem(opcoes.mandatarios)}
${cartaoPromessas(d)}
${secaoNota(p)}
${d.obras ? cartaoObras(d) : secaoObras(p)}
${secaoCompras(p)}
${secaoNoticias(p)}
${p.campanhaPrefeito ? `<div id="campanha">${cartaoCampanha(p.campanhaPrefeito, { titulo: 'Campanha do prefeito em 2024', sujeito: `${p.campanhaPrefeito.nome} recebeu` })}</div>` : ''}`;
  const corpo = `<h1>A Prefeitura de Salto</h1>
<p>As promessas do prefeito, a nota que o Tribunal de Contas dá à gestão, as obras, como a Prefeitura compra e de onde veio o dinheiro da campanha do prefeito.</p>
${sumario(secoes, [['quem', 'Quem governa'], ['promessas', 'Promessas'], ['nota', 'Nota do TCE'], ['obras', 'Obras'], ['compras', 'Compras'], ['noticias', 'Notícias'], ['campanha', 'Campanha']])}
${vazio}
${atalhos(d, p)}
${secoes}`;
  return layout({
    titulo: 'Prefeitura de Salto/SP: promessas, obras e TCE',
    mostrarAtualizado: true,
    descricao: 'Promessas do prefeito de Salto/SP, obras, compras no PNCP, a nota do TCE-SP para a gestão e a campanha de 2024. Dados oficiais, com link para a fonte.',
    caminho: 'prefeitura.html',
    jsonld: { '@context': 'https://schema.org', '@type': 'WebPage', name: 'A Prefeitura de Salto', url: `${ENDERECO}prefeitura.html`, inLanguage: 'pt-BR', about: { '@type': 'GovernmentOrganization', name: 'Prefeitura de Salto', url: URL_PREFEITURA, sameAs: URL_PREFEITURA, areaServed: { '@type': 'City', name: 'Salto (SP)' } }, publisher: ORGANIZACAO },
    corpo,
    atualizadoEm: d.meta.atualizadoEm,
  });
}
