// Página de um mandato encerrado: quem governou, o dinheiro e a Câmara, com os mesmos critérios do mandato atual.
// m: data/referencia/mandato-<inicio>-<fim>.json, gravado por src/ferramentas/mandato-anterior.js.
import { esc } from '../util/texto.js';
import { GRUPOS } from '../regras/classificar.js';
import { GRUPOS_RECEITA } from '../regras/receitas.js';
import { ORGAOS, formatarCnpj } from '../regras/despesas.js';
import { resultadoNeutro } from '../regras/tse.js';
import { layout, dataBR, link, seloFonte, cartaoNumero, reais, numero, sumario, barraProporcao, GRUPOS_PUBLICOS, paginaAusente } from './base.js';

export const caminhoMandato = (m) => `mandato-${m.periodo.inicio}-${m.periodo.fim}.html`;
const ehObjeto = (o) => Boolean(o) && typeof o === 'object';
// Exige os números que a página afirma em frase: sem eles a página não sai (nunca um zero no lugar de um dado que falta).
export const temMandato = (m) => Boolean(m && m.periodo && m.periodo.inicio && m.periodo.fim && m.governo && m.governo.prefeito && Array.isArray(m.vereadores)
  && m.camara && Number.isFinite(m.camara.total) && ehObjeto(m.camara.porGrupo)
  && m.dinheiro && ehObjeto(m.dinheiro.receitas) && ehObjeto(m.dinheiro.despesas)
  && Object.keys(m.dinheiro.receitas).length && Object.keys(m.dinheiro.despesas).length);

const pl = (n, um, varios) => `${numero(n)} ${n === 1 ? um : varios}`;
const somar = (o, campo) => Object.values(o || {}).reduce((s, a) => s + (Number(a[campo]) || 0), 0);

function secaoGoverno(m) {
  const item = (p, cargo) => {
    if (!p) return '';
    const res = resultadoNeutro(p.resultado);
    const bens = p.bens && p.bens.itens ? `; declarou ${reais(p.bens.total)} em ${pl(p.bens.itens, 'bem', 'bens')} naquela eleição` : '';
    return `<li><strong>${esc(p.nome)}</strong>${p.apelido ? ` (${esc(p.apelido)})` : ''} <span class="num">${cargo}</span><br><span class="nota">${esc(p.partido)}${p.coligacao ? `, coligação ${esc(p.coligacao)}` : ''}${res ? `; ${esc(res)} em ${esc(m.eleicao)}` : ''}${bens}. ${link(p.link, `candidatura de ${esc(m.eleicao)} no TSE`)}</span></li>`;
  };
  return `<section id="governo" class="secao cartao">
<h2>Quem se elegeu para governar</h2>
<ul class="lista">${item(m.governo.prefeito, 'prefeito')}${item(m.governo.vice, 'vice-prefeito')}</ul>
<p class="nota">Nome, partido, coligação, resultado e bens são os do registro da candidatura de ${esc(m.eleicao)} no TSE. Dos bens entram só o total e a quantidade; a lista fica no TSE. O site não registra aqui mudanças de partido nem afastamentos durante o mandato.</p>
</section>`;
}

function secaoDinheiro(m) {
  const { receitas = {}, despesas = {}, topEmpresas = [] } = m.dinheiro;
  const anos = [...new Set([...Object.keys(receitas), ...Object.keys(despesas)])].sort();
  if (!anos.length) return '';
  const cel = (v) => (Number.isFinite(v) ? reais(v) : '—');
  const linhas = anos.map((a) => {
    const r = receitas[a] || {};
    const d = despesas[a] || {};
    const o = d.porOrgao || {};
    return `<tr><td data-rotulo="Ano">${esc(a)}</td><td data-rotulo="Receita">${cel(r.total)}</td><td data-rotulo="Impostos e taxas">${cel(r.impostos)}</td><td data-rotulo="Despesa paga">${cel(d.total)}</td>${Object.keys(ORGAOS).map((k) => `<td data-rotulo="${esc(ORGAOS[k])}">${cel(o[k])}</td>`).join('')}</tr>`;
  }).join('');
  const grupos = {};
  for (const a of anos) for (const [g, v] of Object.entries((receitas[a] || {}).grupos || {})) grupos[g] = (grupos[g] || 0) + v;
  const fatias = Object.entries(grupos).sort((x, y) => y[1] - x[1]).map(([g, v]) => ({ rotulo: GRUPOS_RECEITA[g] || 'Outras receitas', valor: v, classe: `r-${g}` }));
  const incompletos = anos.filter((a) => (receitas[a] && receitas[a].meses < 12) || (despesas[a] && despesas[a].meses < 12));
  return `<section id="dinheiro" class="secao cartao">
<h2>O dinheiro do mandato</h2>
<p>De ${esc(anos[0])} a ${esc(anos[anos.length - 1])}, entraram <strong>${reais(somar(receitas, 'total'))}</strong> nos cofres da cidade e foram pagos <strong>${reais(somar(despesas, 'total'))}</strong> em despesas, somando Prefeitura, Câmara e SAAE. As duas somas seguem critérios diferentes e não fecham uma conta entre si: a nota abaixo da tabela explica.</p>
<table class="tabela-empilha"><thead><tr><th>Ano</th><th>Receita</th><th>Impostos e taxas da cidade</th><th>Despesa paga</th>${Object.values(ORGAOS).map((n) => `<th>${esc(n)}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table>
${fatias.length ? `<h3>De onde veio a receita</h3>\n${barraProporcao(fatias, reais)}` : ''}
${topEmpresas.length ? `<details><summary>Empresas e entidades que mais receberam no mandato <span class="num">${topEmpresas.length}</span></summary><ol class="lista">${topEmpresas.map((e) => `<li>${esc(e.nome || 'nome não informado')} <span class="nota">CNPJ ${esc(formatarCnpj(e.cnpj))}</span> <span class="num">${reais(e.total)}</span></li>`).join('')}</ol></details>` : ''}
<p>${seloFonte(m.fontes && m.fontes.tce ? m.fontes.tce : 'https://transparencia.tce.sp.gov.br/', 'Portal da Transparência do TCE-SP')}</p>
<p class="nota">Valores da época, sem correção pela inflação. A receita não conta o que um órgão da cidade passou a outro. A despesa é a do próprio ano já paga: inclui o que um órgão da cidade pagou a outro e não inclui contas de anos anteriores pagas depois (restos a pagar), por isso receita e despesa não fecham uma conta entre si. Na lista de quem mais recebeu só entram empresas e entidades com CNPJ; órgãos públicos, impostos, folha e pessoas físicas ficam de fora.${incompletos.length ? ` O TCE-SP não traz os 12 meses de ${incompletos.join(', ')}.` : ''}</p>
</section>`;
}

function secaoCamara(m, d) {
  const c = m.camara;
  const atuais = new Set(((d && d.vereadores) || []).map((v) => v.id));
  const lista = m.vereadores.filter((v) => v.propostas).sort((a, b) => b.propostas.total - a.propostas.total || a.nome.localeCompare(b.nome, 'pt-BR'));
  const eleitos = lista.filter((v) => !v.suplente).length;
  const suplentes = lista.length - eleitos;
  const linhas = lista.map((v) => `<tr><td data-rotulo="Vereador">${atuais.has(v.id) ? `<a href="vereador/${esc(v.id)}.html">${esc(v.nome)}</a>` : esc(v.nome)}${v.suplente ? ' <span class="nota">(suplente na eleição)</span>' : ''}</td><td data-rotulo="Partido em ${esc(m.eleicao)}">${esc(v.partido)}</td>${GRUPOS_PUBLICOS.map((g) => `<td data-rotulo="${esc(GRUPOS[g])}">${numero(v.propostas[g] || 0)}</td>`).join('')}<td data-rotulo="Total">${numero(v.propostas.total)}</td><td data-rotulo="Fonte">${link(v.link, 'TSE')}</td></tr>`).join('');
  const anos = Object.keys(c.porAno || {}).sort();
  const porAno = anos.map((a) => `<tr><td data-rotulo="Ano">${esc(a)}</td>${GRUPOS_PUBLICOS.map((g) => `<td data-rotulo="${esc(GRUPOS[g])}">${numero(c.porAno[a][g] || 0)}</td>`).join('')}<td data-rotulo="Total">${numero(c.porAno[a].total || 0)}</td></tr>`).join('');
  const cab = GRUPOS_PUBLICOS.map((g) => `<th>${esc(GRUPOS[g])}</th>`).join('');
  return `<section id="camara" class="secao cartao">
<h2>A Câmara no mandato</h2>
<p>O portal de proposituras da Câmara registra <strong>${pl(c.total, 'proposta', 'propostas')}</strong> de vereadores de ${esc(m.periodo.inicio)} a ${esc(m.periodo.fim)}.${c.executivo ? ` Nesse período a Prefeitura aparece como autora de mais ${pl(c.executivo, 'proposta', 'propostas')}.` : ''}</p>
${barraProporcao(GRUPOS_PUBLICOS.map((g) => ({ rotulo: GRUPOS[g], valor: (c.porGrupo || {})[g] || 0, classe: `g-${g}` })))}
<h3>Vereador por vereador</h3>
<table class="tabela-empilha"><thead><tr><th>Vereador</th><th>Partido em ${esc(m.eleicao)}</th>${cab}<th>Total</th><th>Fonte</th></tr></thead><tbody>${linhas}</tbody></table>
${porAno ? `<h3>Ano a ano</h3>\n<table class="tabela-empilha"><thead><tr><th>Ano</th>${cab}<th>Total</th></tr></thead><tbody>${porAno}</tbody></table>` : ''}
<p>${seloFonte(m.fontes && m.fontes.camara ? m.fontes.camara : 'https://www.camarasalto.sp.gov.br/', 'portal de proposituras da Câmara')}</p>
<p class="nota">Na lista estão ${pl(eleitos, 'pessoa que se elegeu', 'pessoas que se elegeram')} em ${esc(m.eleicao)}${suplentes ? ` e ${pl(suplentes, 'suplente que aparece', 'suplentes que aparecem')} como autor de propostas no período` : ''}. Proposta com mais de um autor conta para cada um e uma vez só no total, por isso a soma das linhas passa do total. Os grupos seguem a mesma classificação usada para os vereadores atuais. O nome de cada autor é ligado ao vereador pela mesma regra do mandato atual${c.assinaturasSemDono ? `; ${pl(c.assinaturasSemDono, 'assinatura', 'assinaturas')} com grafia que a regra não reconhece ${c.assinaturasSemDono === 1 ? 'ficou' : 'ficaram'} sem dono` : ''}. Quem tem página no mandato atual aparece com link.</p>
</section>`;
}

const temPresenca = (m) => Boolean(m.plenario && m.plenario.presenca && Number.isFinite(m.plenario.presenca.sessoes) && m.vereadores.some((v) => v.presenca));
const pdfsVotacoes = (m) => ((m.plenario && m.plenario.votacoes && m.plenario.votacoes.pdfs) || []).filter((p) => p && p.url && p.ano);

function secaoPresenca(m, d) {
  if (!temPresenca(m)) return '';
  const pr = m.plenario.presenca;
  const atuais = new Set(((d && d.vereadores) || []).map((v) => v.id));
  const lista = m.vereadores.filter((v) => v.presenca).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const cel = (rotulo, n) => `<td data-rotulo="${rotulo}">${numero(n || 0)}</td>`;
  const linhas = lista.map((v) => `<tr><td data-rotulo="Vereador">${atuais.has(v.id) ? `<a href="vereador/${esc(v.id)}.html">${esc(v.nome)}</a>` : esc(v.nome)}${v.suplente ? ' <span class="nota">(suplente na eleição)</span>' : ''}</td>${cel('Sessões com registro', v.presenca.total)}${cel('Presenças', v.presenca.P)}${cel('Faltas', v.presenca.A)}${cel('Faltas justificadas', v.presenca.AJ)}</tr>`).join('');
  return `<section id="presenca" class="secao cartao">
<h2>Presença nas sessões</h2>
<p>Os PDFs de presença da Câmara registram <strong>${pl(pr.sessoes, 'sessão', 'sessões')}</strong>${pr.primeira && pr.ultima ? ` de ${dataBR(pr.primeira)} a ${dataBR(pr.ultima)}` : ''}.</p>
<table class="tabela-empilha"><thead><tr><th>Vereador</th><th>Sessões com registro</th><th>Presenças</th><th>Faltas</th><th>Faltas justificadas</th></tr></thead><tbody>${linhas}</tbody></table>
<p>${seloFonte(pr.pagina || 'https://www.camarasalto.sp.gov.br/sessoes/presenca-dos-vereadores', 'PDFs de presença da Câmara')}</p>
<p class="nota">Contam as marcas P (presença), A (ausência) e AJ (ausência justificada) dos PDFs oficiais; sessões extraordinárias contam junto com as ordinárias. Célula sem marca não conta para ninguém: é o que o PDF traz em caso de licença, suplência ou vaga, conforme a nota de rodapé de cada PDF, por isso o número de sessões muda de uma linha para outra. Só contam as sessões que estão nos PDFs publicados.</p>
</section>`;
}

function secaoFalta(m) {
  return `<section id="falta" class="secao cartao">
<h2>O que ainda não entrou</h2>
<ul class="lista lista-compacta">
${temPresenca(m) ? '' : '<li>Presença nas sessões.</li>'}
<li>Votos de cada vereador em plenário: os PDFs de votações desse período têm datas e nomes com erros de digitação que a leitura automática ainda não resolve.${pdfsVotacoes(m).length ? ` Enquanto isso, os PDFs oficiais: ${pdfsVotacoes(m).map((p) => link(p.url, `votações de ${esc(p.ano)}`)).join(', ')}.` : ''}</li>
<li>Emendas impositivas dos vereadores.</li>
<li>Promessas do plano de governo registrado no TSE, conferidas uma a uma.</li>
<li>Votos recebidos na eleição de ${esc(m.eleicao)}.</li>
<li>Gastos por área (saúde, educação e as demais) e obras.</li>
</ul>
<p class="nota">Cada item entra quando a fonte oficial daquele período estiver lida e conferida. Enquanto isso, esta página mostra só o que já foi conferido.</p>
</section>`;
}

export function paginaMandatoAnterior(m, d) {
  const { inicio, fim } = m.periodo;
  const caminho = caminhoMandato(m);
  const secoes = `${secaoGoverno(m)}
${secaoDinheiro(m)}
${secaoCamara(m, d)}
${secaoPresenca(m, d)}
${secaoFalta(m)}`;
  const numeros = [
    somar(m.dinheiro.receitas, 'total') > 0 && cartaoNumero({ valor: reais(somar(m.dinheiro.receitas, 'total')), rotulo: `de receita de ${inicio} a ${fim}`, href: '#dinheiro' }),
    somar(m.dinheiro.despesas, 'total') > 0 && cartaoNumero({ valor: reais(somar(m.dinheiro.despesas, 'total')), rotulo: 'em despesas pagas no período', href: '#dinheiro' }),
    m.camara.total > 0 && cartaoNumero({ valor: numero(m.camara.total), rotulo: 'propostas de vereadores no período', href: '#camara' }),
  ].filter(Boolean);
  const voltar = [
    !paginaAusente('prefeito.html') && '<li><a href="prefeito.html">O prefeito do mandato atual</a></li>',
    '<li><a href="prefeitura.html">A Prefeitura de Salto</a></li>',
    '<li><a href="camara.html">A Câmara de Salto</a></li>',
  ].filter(Boolean).join('');
  const corpo = `<section class="secao">
<h1>O mandato de ${esc(inicio)} a ${esc(fim)} em Salto</h1>
<p class="abertura">Retrato do mandato que terminou em 31/12/${esc(fim)}, montado com as mesmas fontes oficiais e os mesmos critérios que o Radar usa no mandato atual: quem se elegeu para governar, quanto entrou e quanto foi pago, e o que cada vereador propôs.</p>
${numeros.length ? `<div class="grade-numeros">\n${numeros.join('\n')}\n</div>` : ''}
${m.coletadoEm ? `<p class="nota">Dados lidos das fontes oficiais em ${dataBR(String(m.coletadoEm).slice(0, 10))}. Mandato encerrado: esta página não muda todo dia.</p>` : ''}
</section>
${sumario(secoes, [['governo', 'Quem se elegeu'], ['dinheiro', 'O dinheiro'], ['camara', 'A Câmara'], ['presenca', 'Presença'], ['falta', 'O que falta']])}
${secoes}
<nav class="secao" aria-labelledby="t-veja">
<h2 id="t-veja">Veja também</h2>
<ul class="lista lista-compacta">${voltar}</ul>
</nav>`;
  return layout({
    titulo: `Mandato de ${inicio} a ${fim} em Salto/SP: gestão e Câmara`,
    descricao: `Raio-X do mandato de ${inicio} a ${fim} em Salto/SP: quem se elegeu para prefeito e vice, receita e despesa ano a ano e as propostas de cada vereador. Dados oficiais do TSE, da Câmara e do TCE-SP.`,
    caminho,
    trilha: [{ nome: 'Prefeitura', caminho: 'prefeitura.html' }, { nome: `Mandato de ${inicio} a ${fim}`, caminho }],
    corpo,
    atualizadoEm: d.meta.atualizadoEm,
  });
}
