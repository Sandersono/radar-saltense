// Páginas do prefeito e do vice-prefeito e o cartão de bens declarados ao TSE (usado também nas páginas de vereador).
// pessoas: data/referencia/tse-candidatos.json (gravado por src/ferramentas/tse-candidatos.js).
import { ANO_INICIO, APEX, fichaOficial } from '../config.js';
import { esc, normalizar } from '../util/texto.js';
import { atosDoExecutivo, resultadoNeutro } from '../regras/tse.js';
import { GRUPOS } from '../regras/classificar.js';
import { layout, ENDERECO, dataBR, link, aviso, foto, seloFonte, cartaoNumero, reais, numero, sumario, apelidoHtml, paginaAusente, barraProporcao, GRUPOS_PUBLICOS } from './base.js';
import { cartaoCampanha } from './campanha.js';
import { fotoSite } from './util.js';

export const URL_DIARIO = 'https://www.imprensaoficialmunicipal.com.br/salto';
const PREFEITURA_JSONLD = { '@type': 'GovernmentOrganization', name: 'Prefeitura de Salto', url: 'https://salto.sp.gov.br/' };
// foto: arquivo em data/bruto/, baixado à mão da página oficial do governo (https://salto.sp.gov.br/prefeito/) em 11/12/2026.
export const CARGOS = {
  prefeito: { cargo: 'prefeito', titulo: 'Prefeito', caminho: 'prefeito.html', foto: 'fotos/prefeito.jpg' },
  vice: { cargo: 'vice-prefeito', titulo: 'Vice-prefeito', caminho: 'vice-prefeito.html', foto: 'fotos/vice-prefeito.jpg' },
};
export const URL_GOVERNO = 'https://salto.sp.gov.br/prefeito/';

const pl = (n, um, varios) => `${numero(n)} ${n === 1 ? um : varios}`;
const juntar = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] || '');

// Resultado de 2024 em Salto no app do TSE: cargo 11 = prefeito, 13 = vereador.
export const urlResultados = (cargo) => `https://resultados.tse.jus.br/oficial/app/index.html#/eleicao/619/uf/sp/mu/70050/cargo/${cargo === 'vereador' ? 13 : 11}/vis/nominal/resultados`;
const pctBR = (v) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Votos na eleição de 2024 (apuração oficial do TSE). Para o vice, são os votos da chapa.
export function cartaoVotos(p, { id = 'votos' } = {}) {
  const v = p && p.votos2024;
  if (!v || !Number.isFinite(v.votos)) return '';
  const cargo = v.cargo === 'vereador' ? 'vereador' : 'prefeito';
  // O total de candidaturas é o das que aparecem na apuração, não o de todos os registros.
  const posicao = v.posicao && v.candidaturas
    ? ` ${v.chapa ? 'A chapa teve' : 'Teve'} a ${v.posicao === 1 ? '' : `${numero(v.posicao)}ª `}maior votação entre as ${numero(v.candidaturas)} candidaturas a ${cargo} na apuração do TSE.`
    : '';
  // Para vereador o TSE calcula o percentual sobre os votos em candidaturas e em partidos, incluídos os anulados sub judice.
  const base = cargo === 'vereador' ? 'dos votos em candidaturas e partidos para vereador, pelo cálculo do TSE' : 'dos votos válidos para prefeito';
  return `<section id="${esc(id)}" class="secao cartao">
<h2>Votos em 2024</h2>
<p>${v.chapa ? 'A chapa recebeu' : 'Recebeu'} <strong>${pl(v.votos, 'voto', 'votos')}</strong>${Number.isFinite(v.pct) ? ` (${pctBR(v.pct)}% ${base})` : ''}.${posicao}</p>
<p>${seloFonte(urlResultados(cargo), 'resultado da eleição de 2024 no TSE')}</p>
</section>`;
}

// Bens declarados em cada candidatura. Só tipo e valor: a descrição de cada bem (endereço, placa) fica no TSE.
export function cartaoPatrimonio(p, { id = 'patrimonio', titulo = 'Bens declarados ao TSE' } = {}) {
  const eleicoes = ((p && p.eleicoes) || []).filter((e) => e && e.bens);
  if (!eleicoes.length) return '';
  const ult = eleicoes[0];
  const tipos = (ult.bens.porTipo || []).map((t) => `<tr><td data-rotulo="Tipo de bem">${esc(t.tipo)}</td><td data-rotulo="Valor declarado">${reais(t.valor)}</td></tr>`).join('');
  const linhas = eleicoes.map((e) => `<tr><td data-rotulo="Eleição">${esc(e.ano)}</td><td data-rotulo="Cargo e partido">${esc(e.cargo)}${e.local && e.local !== 'Salto' ? ` (${esc(e.local)})` : ''}${e.partido ? `, ${esc(e.partido)}` : ''}</td><td data-rotulo="Resultado">${esc(resultadoNeutro(e.resultado)) || '—'}</td><td data-rotulo="Registro">${esc(e.registro) || '—'}</td><td data-rotulo="Bens declarados">${e.bens.itens ? reais(e.bens.total) : 'nenhum bem listado'}</td><td data-rotulo="Fonte">${link(e.link, 'TSE')}</td></tr>`).join('');
  return `<section id="${esc(id)}" class="secao cartao">
<h2>${esc(titulo)}</h2>
${ult.bens.itens
    ? `<p>Na eleição de ${esc(ult.ano)}, declarou <strong>${reais(ult.bens.total)}</strong> em ${pl(ult.bens.itens, 'bem', 'bens')}.</p>
<table class="tabela-empilha"><thead><tr><th>Tipo de bem</th><th>Valor declarado</th></tr></thead><tbody>${tipos}</tbody></table>`
    : `<p>Na eleição de ${esc(ult.ano)}, o TSE não lista nenhum bem declarado.</p>`}
<h3>Em cada eleição</h3>
<table class="tabela-empilha"><thead><tr><th>Eleição</th><th>Cargo e partido</th><th>Resultado</th><th>Registro</th><th>Bens declarados</th><th>Fonte</th></tr></thead><tbody>${linhas}</tbody></table>
<p class="nota">Valores informados pela própria pessoa à Justiça Eleitoral no registro de cada candidatura, sem correção pela inflação. O resultado resume o que o TSE publica; a situação do registro aparece como o TSE escreve. Aqui só entram o tipo e o valor; a descrição de cada bem fica no TSE. "Nenhum bem listado" quer dizer que a consulta do TSE não traz bens naquela eleição: pode não ter havido declaração ou o TSE pode não publicar a lista daquele ano.</p>
</section>`;
}

const itemProjeto = (p, extra = '') =>
  `<li><span class="data">${dataBR(p.data)}</span> <span class="tag">${esc(p.categoria)} ${esc(p.numero)}</span> ${esc(p.ementa)} ${extra}${link(fichaOficial(p.id), 'ficha oficial')}</li>`;

const GRUPOS_PROJETO = [
  ['aprovado', 'Aprovados em plenário', 'aprovado em plenário', 'aprovados em plenário'],
  ['comissao', 'Aprovados em reunião de comissão', 'aprovado em reunião de comissão', 'aprovados em reunião de comissão'],
  ['rejeitado', 'Rejeitados', 'rejeitado', 'rejeitados'],
  ['retirado', 'Retirados pela Prefeitura', 'retirado pela Prefeitura', 'retirados pela Prefeitura'],
  ['outro', 'Com outro registro de votação', 'com outro registro de votação', 'com outro registro de votação'],
  ['sem', 'Sem resultado no portal', 'sem resultado no portal', 'sem resultado no portal'],
];

function secaoProjetos(projetos) {
  if (!projetos.length) return '';
  const de = (r) => projetos.filter((x) => x.resultado === r);
  const partes = GRUPOS_PROJETO.filter(([r]) => de(r).length).map(([r, , um, varios]) => pl(de(r).length, um, varios));
  const grupos = GRUPOS_PROJETO.filter(([r]) => de(r).length)
    .map(([r, titulo]) => `<details><summary>${esc(titulo)} <span class="num">${de(r).length}</span></summary><ul class="lista">${de(r).map((x) => itemProjeto(x.p)).join('')}</ul></details>`).join('\n');
  return `<section id="projetos" class="secao cartao">
<h2>Projetos enviados à Câmara</h2>
<p>Desde ${ANO_INICIO}, a Prefeitura enviou <strong>${pl(projetos.length, 'projeto', 'projetos')}</strong> à Câmara: ${juntar(partes)}.</p>
${grupos}
<p class="nota">Conta as propostas que o portal da Câmara registra com a Prefeitura como autora. No portal, "Lei Ordinária" é o nome da categoria dos projetos de lei. O resultado é lido do campo "solução" da ficha oficial; a data é a que o portal registra. "Aprovado em reunião de comissão" quer dizer que a ficha registra a aprovação numa reunião de comissão da Câmara e não cita votação em plenário.</p>
</section>`;
}

const ROTULO_VETO = { mantido: 'veto mantido', derrubado: 'veto derrubado', parte: 'veto mantido em uma parte e derrubado em outra' };

function secaoVetos(vetos) {
  if (!vetos.length) return '';
  const n = (r) => vetos.filter((x) => x.resultado === r).length;
  const partes = [n('mantido') && `manteve o veto em ${numero(n('mantido'))}`, n('derrubado') && `derrubou em ${numero(n('derrubado'))}`, n('parte') && `em ${numero(n('parte'))} manteve uma parte e derrubou outra`].filter(Boolean);
  return `<section id="vetos" class="secao cartao">
<h2>Vetos votados pela Câmara</h2>
<p>O prefeito pode vetar, inteiro ou em parte, um projeto que a Câmara aprovou. Depois a Câmara vota se mantém ou derruba o veto.</p>
<p>Desde ${ANO_INICIO}, a Câmara votou vetos a <strong>${pl(vetos.length, 'projeto', 'projetos')}</strong>: ${juntar(partes)}.</p>
${aviso('Vetar é um direito do Executivo previsto em lei. Isto é um fato, não uma acusação.')}
<details><summary>Projeto por projeto <span class="num">${vetos.length}</span></summary><ul class="lista">${vetos.map((x) => itemProjeto(x.p, `<span class="nota">de ${esc(x.p.autoresTexto || 'autoria não informada')}; <strong>${ROTULO_VETO[x.resultado]}</strong></span> `)).join('')}</ul></details>
<p class="nota">Lido do campo "solução" da ficha oficial de cada projeto. Veto que a Câmara ainda não votou não aparece. A data é a do projeto, não a da votação do veto.</p>
</section>`;
}

function secaoGestao(d) {
  const pr = d.promessas && d.promessas.resumo;
  const pf = d.prefeitura || {};
  // As âncoras só existem em prefeitura.html quando há nota de Salto e compras registradas.
  const temNota = pf.iegm && Object.values(pf.iegm.anos || {}).some((a) => a.Salto && a.Salto.iegm);
  const temCompras = Object.values(pf.contratos || {}).some((x) => x.contratacoes && x.contratacoes.total && x.contratacoes.total.quantidade > 0);
  const itens = [
    pr && !paginaAusente('promessas.html') && `<li><a href="promessas.html">Promessas do plano de governo</a> <span class="num">${numero(pr.total)} promessas${pr.porStatus && pr.porStatus['em andamento'] ? `, ${numero(pr.porStatus['em andamento'])} em andamento` : ''}</span></li>`,
    temNota && '<li><a href="prefeitura.html#nota">Nota do Tribunal de Contas à gestão</a></li>',
    '<li><a href="obras.html">Obras</a></li>',
    temCompras && '<li><a href="prefeitura.html#compras">Como a Prefeitura compra</a></li>',
    !paginaAusente('gastos.html') && '<li><a href="gastos.html">Raio-X dos gastos</a></li>',
  ].filter(Boolean);
  return `<section id="gestao" class="secao cartao">
<h2>A gestão em números</h2>
<ul class="lista lista-compacta">${itens.join('')}</ul>
<p class="nota">Decretos, nomeações e outros atos saem no ${link(URL_DIARIO, 'Diário Oficial do Município')} e ainda não entram nesta página.</p>
</section>`;
}

// O vice-prefeito aparece como autor de alguma proposta lida pelo robô?
const assinaAlgo = (p, d) => {
  const alvo = normalizar(p.nome);
  return (d.proposituras || []).some((x) => (x.autores || []).some((a) => normalizar(a).includes(alvo)));
};

function secaoPapelVice(p, d) {
  return `<section id="papel" class="secao cartao">
<h2>O papel do vice-prefeito</h2>
<p>O vice-prefeito substitui o prefeito em caso de impedimento e assume o cargo se ele ficar vago.</p>
<p>Projetos de lei e vetos saem em nome da Prefeitura e estão na <a href="prefeito.html#projetos">página do prefeito</a>.${assinaAlgo(p, d) ? '' : ` Nas propostas da Câmara que o Radar lê desde ${ANO_INICIO}, nenhuma tem ${esc(p.nome)} como autor.`}</p>
<p>No TSE, a prestação de contas da campanha de 2024 está na ficha do candidato a prefeito: veja a <a href="prefeito.html#campanha">campanha de 2024</a>.</p>
<p class="nota">Decretos, nomeações e outros atos saem no ${link(URL_DIARIO, 'Diário Oficial do Município')} e ainda não entram nesta página.</p>
</section>`;
}

const PORTAL_PROPOSITURAS = `${APEX}?p=742:92`;
const temMandatoCamara = (m) => Boolean(m && m.total > 0 && m.porGrupo && m.periodo && m.periodo.inicio && m.periodo.fim);

// Mandato anterior na Câmara: data/referencia/vice-vereador.json, gravado por src/ferramentas/vice-vereador.js.
function secaoMandatoCamara(p, m) {
  if (!temMandatoCamara(m)) return '';
  const { inicio, fim } = m.periodo;
  const e = p.eleicoes.find((x) => x.ano === inicio - 1 && /vereador/i.test(x.cargo || '') && /^se elegeu/.test(resultadoNeutro(x.resultado)));
  const anos = Object.keys(m.porAno || {}).sort();
  const linhas = anos.map((a) => `<tr><td data-rotulo="Ano">${esc(a)}</td>${GRUPOS_PUBLICOS.map((g) => `<td data-rotulo="${esc(GRUPOS[g])}">${numero(m.porAno[a][g] || 0)}</td>`).join('')}<td data-rotulo="Total">${numero(m.porAno[a].total || 0)}</td></tr>`).join('');
  const leis = Array.isArray(m.leis) ? m.leis : [];
  const extra = (x) => `<span class="nota">${x.autores > 1 ? `com mais ${pl(x.autores - 1, 'autor', 'autores')}; ` : ''}${x.solucao ? `registro na ficha: ${esc(String(x.solucao).trim())}` : 'sem registro de votação na ficha'}</span> `;
  const grafias = (m.grafias || []).map((g) => `"${esc(g)}"`);
  return `<section id="vereador" class="secao cartao">
<h2>Na Câmara, de ${esc(inicio)} a ${esc(fim)}</h2>
${e ? `<p>Na eleição de ${esc(e.ano)}, ${esc(p.nome)} ${esc(resultadoNeutro(e.resultado))} para vereador de Salto (${link(e.link, `candidatura de ${esc(e.ano)} no TSE`)}).</p>` : ''}
<p>O portal de proposituras da Câmara registra <strong>${pl(m.total, 'proposta', 'propostas')}</strong> com esse nome entre os autores de ${esc(inicio)} a ${esc(fim)}${m.primeira && m.ultima ? `, da primeira em ${dataBR(m.primeira)} à última em ${dataBR(m.ultima)}` : ''}${m.emCoautoria ? `; ${numero(m.emCoautoria)} com outros autores` : ''}.</p>
${barraProporcao(GRUPOS_PUBLICOS.map((g) => ({ rotulo: GRUPOS[g], valor: m.porGrupo[g] || 0, classe: `g-${g}` })))}
${linhas ? `<h3>Ano a ano</h3>
<table class="tabela-empilha"><thead><tr><th>Ano</th>${GRUPOS_PUBLICOS.map((g) => `<th>${esc(GRUPOS[g])}</th>`).join('')}<th>Total</th></tr></thead><tbody>${linhas}</tbody></table>` : ''}
${leis.length ? `<details><summary>Propostas de lei, uma a uma <span class="num">${leis.length}</span></summary><ul class="lista">${leis.map((x) => itemProjeto(x, extra(x))).join('')}</ul></details>` : ''}
<p>${seloFonte(PORTAL_PROPOSITURAS, 'portal de proposituras da Câmara')}</p>
<p class="nota">${grafias.length ? `Conta as propostas em que o portal escreve o nome como ${grafias.join(' ou ')}.${(m.grafias || []).some((g) => !/\s/.test(g)) ? ' O primeiro nome sozinho entra porque nenhum outro vereador ou suplente com propostas no período tem esse nome.' : ''}` : ''}${m.foraPorGrafia ? ` Ficaram de fora ${pl(m.foraPorGrafia, 'proposta assinada', 'propostas assinadas')} só com o primeiro nome, que sozinho não identifica a pessoa.` : ''} Os grupos seguem a mesma classificação usada para os vereadores atuais; "propostas de lei" inclui projetos de lei, de resolução, de decreto legislativo e de emenda à Lei Orgânica. O "registro na ficha" é o campo "solução" inteiro, como a Câmara escreveu; o Radar não resume nem classifica esse texto. Presença e votos em plenário desse período não são contados aqui: o Radar acompanha as sessões a partir de ${ANO_INICIO}.${m.coletadoEm ? ` Lido do portal em ${dataBR(String(m.coletadoEm).slice(0, 10))}.` : ''}</p>
</section>`;
}

// chave: 'prefeito' ou 'vice'. opcoes.foto: arquivo da foto oficial já recortada para o site (sem ela, saem as iniciais).
// opcoes.mandatoAnterior: resumo do mandato anterior na Câmara (só o vice tem).
export function paginaMandatario(chave, d, pessoas = {}, opcoes = {}) {
  const c = CARGOS[chave];
  const p = pessoas[chave];
  const e24 = p.eleicoes.find((e) => e.ano === 2024) || p.eleicoes[0];
  const outro = chave === 'prefeito' ? 'vice' : 'prefeito';
  const { projetos, vetos } = chave === 'prefeito' ? atosDoExecutivo(d.proposituras || []) : { projetos: [], vetos: [] };
  const campanha = chave === 'prefeito' && d.prefeitura && d.prefeitura.campanhaPrefeito;
  const urna = p.nomeUrna && normalizar(p.nomeUrna) !== normalizar(p.nome) ? { apelido: p.nomeUrna } : {};
  // O número de destaque é o da declaração mais recente, a mesma que abre o cartão de bens.
  const recente = p.eleicoes.find((e) => e.bens);
  const bensRecentes = recente && recente.bens.itens ? recente : null;

  // Arquivo do mandato anterior com formato inesperado: a seção não sai e o resto da página segue.
  let secaoCamara = '';
  if (chave === 'vice') { try { secaoCamara = secaoMandatoCamara(p, opcoes.mandatoAnterior); } catch { secaoCamara = ''; } }

  const secoes = chave === 'prefeito'
    ? `${secaoProjetos(projetos)}
${secaoVetos(vetos)}
${secaoGestao(d)}
${cartaoVotos(p)}
${campanha ? `<div id="campanha">${cartaoCampanha(campanha, { titulo: 'Campanha de 2024', sujeito: `${p.nome} recebeu` })}</div>` : ''}
${cartaoPatrimonio(p)}`
    : `${secaoPapelVice(p, d)}
${secaoCamara}
${cartaoVotos(p)}
${cartaoPatrimonio(p)}`;
  const camara = secaoCamara ? opcoes.mandatoAnterior : null;

  const nDe = (r) => projetos.filter((x) => x.resultado === r).length;
  const numeros = [
    projetos.length && cartaoNumero({ valor: numero(projetos.length), rotulo: `projetos enviados à Câmara desde ${ANO_INICIO}`, href: '#projetos' }),
    projetos.length && cartaoNumero({ valor: numero(nDe('aprovado') + nDe('comissao')), rotulo: `com aprovação na ficha (${numero(nDe('aprovado'))} em plenário, ${numero(nDe('comissao'))} em comissão)`, href: '#projetos' }),
    vetos.length && cartaoNumero({ valor: numero(vetos.length), rotulo: 'projetos com veto votado pela Câmara', href: '#vetos' }),
    camara && cartaoNumero({ valor: numero(camara.total), rotulo: `propostas na Câmara de ${camara.periodo.inicio} a ${camara.periodo.fim}`, href: '#vereador' }),
    p.votos2024 && Number.isFinite(p.votos2024.votos) && cartaoNumero({ valor: numero(p.votos2024.votos), rotulo: `votos ${p.votos2024.chapa ? 'da chapa ' : ''}em 2024${Number.isFinite(p.votos2024.pct) ? ` (${pctBR(p.votos2024.pct)}% dos válidos)` : ''}`, href: '#votos' }),
    bensRecentes && cartaoNumero({ valor: reais(bensRecentes.bens.total), rotulo: `em bens declarados ao TSE em ${bensRecentes.ano}`, href: '#patrimonio' }),
  ].filter(Boolean);

  // Sem a candidatura de 2024 no arquivo, a frase não cita eleição nem partido.
  const abertura = e24.ano === 2024
    ? `${p.nome} ganhou a eleição de 2024 para ${c.cargo} de Salto/SP${e24.partido ? `, pelo partido ${e24.partido}` : ''}${e24.coligacao ? ` (coligação ${e24.coligacao})` : ''}. O mandato vai de 2025 a 2028.`
    : `${p.nome} ocupa o cargo de ${c.cargo} de Salto/SP no mandato de 2025 a 2028.`;
  const de2024 = e24.ano === 2024;
  const outroLink = pessoas[outro] && !paginaAusente(CARGOS[outro].caminho) ? `<li><a href="${CARGOS[outro].caminho}">${esc(pessoas[outro].nome)}</a> <span class="num">${CARGOS[outro].cargo}</span></li>` : '';

  const corpo = `<section class="perfil cartao">
${foto({ nome: p.nome, fotoLocal: opcoes.foto || null }, '', 120, true)}
<div>
<h1>${esc(p.nome)}${apelidoHtml(urna)}</h1>
<p class="partido">${c.titulo} de Salto/SP${de2024 && e24.partido ? ` · ${esc(e24.partido)} na eleição de 2024` : ''}</p>
<p>${seloFonte(e24.link, de2024 ? 'candidatura de 2024 no TSE' : 'candidatura no TSE')} ${seloFonte(URL_GOVERNO, 'página do governo na Prefeitura')}</p>
${opcoes.foto ? '<p class="credito">Foto: Prefeitura de Salto</p>' : ''}
</div>
</section>
<section class="secao">
<p class="abertura">${esc(abertura)}</p>
${numeros.length ? `<div class="grade-numeros">\n${numeros.join('\n')}\n</div>` : ''}
</section>
${sumario(secoes, [['projetos', 'Projetos'], ['vetos', 'Vetos'], ['gestao', 'Gestão'], ['papel', 'O papel do vice'], ['vereador', 'Na Câmara'], ['votos', 'Votos em 2024'], ['campanha', 'Campanha'], ['patrimonio', 'Bens declarados']])}
${secoes}
<nav class="secao" aria-labelledby="t-veja">
<h2 id="t-veja">Veja também</h2>
<ul class="lista lista-compacta">${outroLink}<li><a href="prefeitura.html">A Prefeitura de Salto</a></li></ul>
</nav>`;

  const descricao = chave === 'prefeito'
    ? `${p.nome}, prefeito de Salto/SP: projetos enviados à Câmara, vetos, promessas, campanha de 2024 e bens declarados ao TSE. Dados oficiais.`
    : `${p.nome}, vice-prefeito de Salto/SP: ${camara ? `propostas na Câmara de ${camara.periodo.inicio} a ${camara.periodo.fim}, ` : ''}candidaturas, votos e bens declarados ao TSE. Dados oficiais.`;
  return layout({
    titulo: `${p.nome}, ${c.cargo} de Salto/SP`,
    descricao,
    caminho: c.caminho,
    jsonld: {
      '@context': 'https://schema.org',
      '@type': 'ProfilePage',
      url: `${ENDERECO}${c.caminho}`,
      inLanguage: 'pt-BR',
      mainEntity: { '@type': 'Person', name: p.nome, ...(urna.apelido ? { alternateName: urna.apelido } : {}), jobTitle: c.titulo, ...(opcoes.foto ? { image: `${ENDERECO}${fotoSite(opcoes.foto)}` } : {}), url: `${ENDERECO}${c.caminho}`, sameAs: URL_GOVERNO, worksFor: PREFEITURA_JSONLD },
    },
    trilha: [{ nome: 'Prefeitura', caminho: 'prefeitura.html' }, { nome: p.nome, caminho: c.caminho }],
    mostrarAtualizado: true,
    corpo,
    atualizadoEm: d.meta.atualizadoEm,
  });
}
