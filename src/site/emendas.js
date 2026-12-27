import { esc } from '../util/texto.js';
import { blocosForaDoPadrao, faixaPago } from '../regras/emendas.js';
import { reaisCentavos, numero, dataBR, link, seloFonte, aviso, barraProporcao, cartaoNumero } from './base.js';

export const URL_EMENDAS = 'https://www.camarasalto.sp.gov.br/orcamento-publico/emendas-impositivas';
// Os relatórios de execução das emendas são da Prefeitura (Lei 4.124); a Câmara republica.
export const URL_CONTAS_2026 = 'https://salto.sp.gov.br/prestacao-de-contas-2026';
const EXECUCAO_2026 = `O site ainda não traz a execução de 2026: ela está nos relatórios trimestrais de prestação de contas das emendas, publicados pela Prefeitura em ${link(URL_CONTAS_2026, 'Prestação de Contas 2026')}.`;
export const FRASE_EMENDAS = 'Emenda não executada ou devolvida pode ter motivo técnico ou legal; isto é um fato, não uma acusação.';
export const TITULO_2025 = 'Emendas da legislatura anterior (orçamento aprovado em 2024)';

const r2 = (n) => Math.round(n * 100) / 100;
const pct = (f) => `${(f * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

// Conferências à mão contra outro documento oficial (auditoria e revisão de 27/12/2026). A comparação com a
// Prefeitura só aparece enquanto o dado salvo for o mesmo que foi conferido; o aviso genérico de bloco fora
// do padrão continua valendo para qualquer bloco.
// O relatório da Prefeitura não separa blocos e, no 3º trimestre, para na emenda 206: compara-se só a emenda.
const PREFEITURA_3T_2026 = 'https://salto.sp.gov.br/wp-content/uploads/2026/12/Emendas_Prest_Contas_3o_trimestre_2026.pdf';
const CONFERIDO_2026 = {
  'rogerio-dos-santos-filho|saude': {
    tabela: '2026-08-31', valorTabela: 293153.3,
    entidade: 'Associação Casa Naim Salto', numero: 182, valorCamara: 40000, valorPrefeitura: 25000, fonte: PREFEITURA_3T_2026,
  },
};
// O relatório do 4º trimestre de 2025 manda as emendas 27, 31 e 40 para as 224 a 226, que não estão nele.
// No 3º trimestre, cada um dos 11 autores tem a mesma cota (11 x R$ 1.075.817,19 = R$ 11.833.989,09); a soma
// das linhas do 3º trimestre dá R$ 30 mil a mais porque a emenda 208 ficou com valor depois de virar a 222.
const LACUNA_2025 = {
  fonte: 'https://www.camarasalto.sp.gov.br/pdf/orcamento-publico/emendasimpositivas/Emendas_Prest_Contas_4o_trimestre_2025-1.pdf',
  totalRelatorio: 11603989.09,
  falta: 230000,
  cota: 1075817.19,
  autores: 11,
  emendas: '224, 225 e 226',
  fonte3t: `https://www.camarasalto.sp.gov.br${encodeURI('/pdf/orcamento-publico/emendasimpositivas/Emendas Parlamentares Lei 4.124  3 Trimestre.pdf')}`,
};
const NOME_BLOCO = { saude: 'de saúde', livre: 'de uso livre' };
const conferidoDe = (f, a26) => {
  const c = CONFERIDO_2026[`${f.vereador}|${f.tipo}`];
  if (!c || c.tabela !== a26.atualizadoEm || c.valorTabela !== f.total) return null;
  const naTabela = a26.emendas.some((e) => e.vereador === f.vereador && e.tipo === f.tipo && e.entidade === c.entidade && e.valor === c.valorCamara);
  return naTabela ? c : null;
};
// Aviso de bloco fora do padrão; `quem` é "de Fulano" ou "deste vereador".
function avisoBloco(f, padrao, quem, a26) {
  const c = conferidoDe(f, a26);
  const comparacao = c ? ` Nesse bloco, a tabela traz a emenda da ${esc(c.entidade)} com ${reaisCentavos(c.valorCamara)}; o relatório de execução das emendas feito pela Prefeitura (3º trimestre de 2026, emenda ${c.numero}) traz ${reaisCentavos(c.valorPrefeitura)}, uma diferença de ${reaisCentavos(r2(c.valorCamara - c.valorPrefeitura))} (${link(c.fonte, 'ver o relatório')}).` : '';
  return aviso(`A tabela da Câmara traz o bloco ${NOME_BLOCO[f.tipo]} ${quem} com ${reaisCentavos(f.total)}, ${f.total > padrao ? 'acima' : 'abaixo'} dos ${reaisCentavos(padrao)} dos outros blocos.${comparacao} O site mostra o número da tabela, como a Câmara publica, e avisa a diferença.`);
}
const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
// "ANTÔNIO CORDEIRO DOS SANTOS" -> "Antônio Cordeiro dos Santos"
export const nomeProprio = (s) => String(s).toLocaleLowerCase('pt-BR').split(/\s+/)
  .map((p, i) => (i && PARTICULAS.has(p) ? p : p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1))).join(' ');

// Situações de 2025 em quatro grupos (iniciada e em execução juntas).
const GRUPO_SITUACAO = { 'CONCLUÍDA': 'concluida', 'EM EXECUÇÃO': 'andamento', INICIADA: 'andamento', 'NÃO EXECUTADA': 'nao', DEVOLVIDA: 'devolvida' };
const ROTULO_GRUPO = { concluida: 'Concluídas', andamento: 'Em andamento', nao: 'Não executadas', devolvida: 'Devolvidas' };
const contarGrupos = (situacoes) => {
  const c = { concluida: 0, andamento: 0, nao: 0, devolvida: 0 };
  for (const [s, n] of Object.entries(situacoes || {})) if (GRUPO_SITUACAO[s]) c[GRUPO_SITUACAO[s]] += n;
  return c;
};
const frasesGrupos = (c) => {
  const nomes = { concluida: ['concluída', 'concluídas'], andamento: ['em andamento', 'em andamento'], nao: ['não executada', 'não executadas'], devolvida: ['devolvida', 'devolvidas'] };
  return Object.entries(c).filter(([, n]) => n).map(([k, n]) => `${numero(n)} ${nomes[k][n === 1 ? 0 : 1]}`).join(', ');
};

// Soma de 2026 por tipo de bloco ("livre" e "saude").
function blocos2026(lista) {
  const b = { livre: 0, saude: 0 };
  for (const e of lista) b[e.tipo === 'saude' ? 'saude' : 'livre'] += e.valor || 0;
  return { livre: r2(b.livre), saude: r2(b.saude), total: r2(b.livre + b.saude) };
}

const item2026 = (e) => {
  const titulo = e.entidade || e.projeto || 'Entidade não informada no PDF';
  const sub = e.entidade && e.projeto ? `: ${esc(e.projeto)}` : '';
  const valor = typeof e.valor === 'number' ? reaisCentavos(e.valor) : 'valor não informado';
  return `<li><strong>${valor}</strong> <span class="tag">${e.tipo === 'saude' ? 'saúde' : 'livre'}</span> ${esc(titulo)}${sub}${e.secretaria ? `<br><span class="nota">${esc(e.secretaria)}</span>` : ''}</li>`;
};

const item2025 = (e) => {
  const titulo = e.entidade || e.objeto || 'Entidade não informada no PDF';
  const naoExecutada = e.valor === null || e.valor === undefined;
  const valor = naoExecutada ? '<strong>não executada</strong>' : `<strong>${reaisCentavos(e.valor)}</strong>`;
  const situacao = !naoExecutada && e.situacao ? ` <span class="tag">${esc(e.situacao.toLocaleLowerCase('pt-BR'))}</span>` : '';
  const detalhe = [e.secretaria ? esc(e.secretaria) : '', naoExecutada ? '' : `pago: ${reaisCentavos(e.pago || 0)}`].filter(Boolean).join(' · ');
  return `<li>${valor}${situacao} ${esc(titulo)}${detalhe ? `<br><span class="nota">${detalhe}</span>` : ''}</li>`;
};

// Cartão "Emendas ao orçamento" na página do vereador. 2025 só aparece para quem é autor (vereador também na legislatura anterior).
export function cartaoEmendas(v, d) {
  const e = d.emendas;
  if (!e) return '';
  const a26 = e['2026'];
  const a25 = e['2025'];
  const de26 = ((a26 && a26.emendas) || []).filter((x) => x.vereador === v.id);
  const de25 = ((a25 && a25.emendas) || []).filter((x) => x.vereador === v.id);
  if (!de26.length && !de25.length) return '';
  const partes = [];
  if (de26.length) {
    const b = blocos2026(de26);
    const { padrao, fora } = blocosForaDoPadrao(a26.emendas);
    const avisos = fora.filter((f) => f.vereador === v.id).map((f) => avisoBloco(f, padrao, 'deste vereador', a26)).join('');
    partes.push(`<h3>2026: o que indicou</h3>
<p>Indicou <strong>${reaisCentavos(b.total)}</strong> em ${numero(de26.length)} ${de26.length === 1 ? 'emenda' : 'emendas'}: ${reaisCentavos(b.livre)} de uso livre e ${reaisCentavos(b.saude)} para a saúde.</p>
${avisos}
<details><summary>Ver as ${numero(de26.length)} emendas de 2026</summary><ul class="lista">${de26.map(item2026).join('')}</ul></details>
<p class="nota">Valores planejados, da tabela da Câmara de ${dataBR(a26.atualizadoEm)}. ${EXECUCAO_2026}</p>
<p>${seloFonte(a26.fonte, 'tabela de 2026 (PDF da Câmara)')}</p>`);
  }
  if (de25.length) {
    const x = a25.resumo.porVereador[v.id];
    const grupos = contarGrupos(x.situacoes);
    const comValor25 = de25.filter((y) => typeof y.valor === 'number').length;
    partes.push(`<h3>${TITULO_2025}</h3>
<p>Na legislatura anterior, indicou ${comValor25 === de25.length ? `${numero(de25.length)} ${de25.length === 1 ? 'emenda' : 'emendas'}` : `${numero(comValor25)} ${comValor25 === 1 ? 'emenda' : 'emendas'} com valor (de ${numero(de25.length)})`} para 2025, somando <strong>${reaisCentavos(x.total)}</strong>. Até ${dataBR(a25.atualizadoEm)}, foram pagos <strong>${reaisCentavos(x.pago)}</strong>.</p>
${frasesGrupos(grupos) ? `<p>Situação: ${esc(frasesGrupos(grupos))}.</p>` : ''}
<details><summary>Ver as ${numero(de25.length)} emendas de 2025</summary><ul class="lista">${de25.map(item2025).join('')}</ul></details>
${grupos.nao || grupos.devolvida ? aviso(FRASE_EMENDAS) : ''}
<p>${seloFonte(a25.fonte, 'relatório do 4º trimestre de 2025 (da Prefeitura, PDF no site da Câmara)')}</p>`);
  }
  return `<section id="emendas" class="secao cartao">
<h2>Emendas ao orçamento</h2>
<p>Emenda impositiva é a parte do orçamento da Prefeitura que cada vereador indica para onde vai: uma entidade, um projeto ou uma secretaria.</p>
${partes.join('\n')}
</section>`;
}

// Seção "Emendas ao orçamento" da página da Câmara.
export function secaoEmendas(d) {
  const e = d.emendas;
  if (!e) return '';
  const a26 = e['2026'];
  const a25 = e['2025'];
  const nomeAtual = Object.fromEntries(d.vereadores.map((v) => [v.id, v.nome]));
  const partes = [];
  if (a26 && a26.emendas.length) {
    const linhas = d.vereadores.map((v) => ({ v, l: a26.emendas.filter((x) => x.vereador === v.id) })).filter(({ l }) => l.length).map(({ v, l }) => {
      const b = blocos2026(l);
      return `<tr><td data-rotulo="Vereador"><a href="vereador/${esc(v.id)}.html#emendas">${esc(v.nome)}</a></td><td data-rotulo="Uso livre">${reaisCentavos(b.livre)}</td><td data-rotulo="Saúde">${reaisCentavos(b.saude)}</td><td data-rotulo="Total">${reaisCentavos(b.total)}</td><td data-rotulo="Emendas">${numero(l.length)}</td></tr>`;
    }).join('');
    const { padrao: comum, fora } = blocosForaDoPadrao(a26.emendas);
    const ajustes = (a26.ajustes || []).length;
    const avisos = fora.map((f) => avisoBloco(f, comum, `de ${esc(nomeAtual[f.vereador] || f.vereador)}`, a26)).join('');
    partes.push(`<h3>2026: o que cada vereador indicou</h3>
<p>Cada vereador indica dois blocos: um de uso livre e um para a saúde${comum ? `, em geral de ${reaisCentavos(comum)} cada (${reaisCentavos(r2(comum * 2))} por vereador)` : ''}.</p>
<table class="tabela-empilha"><thead><tr><th>Vereador</th><th>Uso livre</th><th>Saúde</th><th>Total</th><th>Emendas</th></tr></thead><tbody>${linhas}</tbody></table>
${avisos}
<p class="nota">Valores planejados, como estão na tabela da Câmara de ${dataBR(a26.atualizadoEm)}. ${EXECUCAO_2026}${ajustes ? ` Em ${numero(ajustes)} ${ajustes === 1 ? 'valor' : 'valores'} o texto do PDF veio sem os centavos; o site completou pelo total impresso do bloco.` : ''}</p>
<p>${seloFonte(a26.fonte, 'tabela de 2026 (PDF da Câmara)')}</p>`);
  }
  if (a25 && a25.emendas.length) {
    const res = a25.resumo;
    const anteriores = e.anteriores || {};
    const nome = (id) => (nomeAtual[id] ? `<a href="vereador/${esc(id)}.html#emendas">${esc(nomeAtual[id])}</a>` : esc(anteriores[id] ? nomeProprio(anteriores[id]) : id));
    const ordem = Object.keys(res.porVereador).sort((a, b) => (nomeAtual[a] || nomeProprio(anteriores[a] || a)).localeCompare(nomeAtual[b] || nomeProprio(anteriores[b] || b), 'pt-BR'));
    const linhas = ordem.map((id) => {
      const x = res.porVereador[id];
      const g = contarGrupos(x.situacoes);
      return `<tr><td data-rotulo="Vereador">${nome(id)}</td><td data-rotulo="Indicado">${reaisCentavos(x.total)}</td><td data-rotulo="Pago">${reaisCentavos(x.pago)}</td>${Object.keys(ROTULO_GRUPO).map((k) => `<td data-rotulo="${ROTULO_GRUPO[k]}">${numero(g[k])}</td>`).join('')}</tr>`;
    }).join('');
    const g = contarGrupos(res.situacoes);
    const lac = a25.fonte === LACUNA_2025.fonte && res.total === LACUNA_2025.totalRelatorio
      && r2(LACUNA_2025.cota * LACUNA_2025.autores) === r2(res.total + LACUNA_2025.falta) ? LACUNA_2025 : null;
    const faixa = lac ? faixaPago(res.total, res.pago, lac.falta) : null;
    const avisoLacuna = lac ? aviso(`O relatório do 4º trimestre cita as emendas ${lac.emendas} (${reaisCentavos(lac.falta)}, de três autores da tabela abaixo), mas não traz as linhas delas. Por isso o indicado fica ${reaisCentavos(lac.falta)} abaixo das ${numero(lac.autores)} cotas de ${reaisCentavos(lac.cota)} que aparecem no ${link(lac.fonte3t, 'relatório do 3º trimestre')} (${reaisCentavos(r2(res.total + lac.falta))} ao todo). Como o relatório não informa quanto dessas três foi pago, o pago de 2025 fica entre ${pct(faixa.minimo)} e ${pct(faixa.maximo)} de ${reaisCentavos(r2(res.total + lac.falta))}.`) : '';
    partes.push(`<h3>${TITULO_2025}</h3>
<p>As emendas executadas em 2025 foram indicadas pelos vereadores da legislatura anterior, no orçamento aprovado em 2024. Situação em ${dataBR(a25.atualizadoEm)}, segundo o relatório de prestação de contas das emendas feito pela Prefeitura (Lei 4.124) e republicado no site da Câmara.</p>
<div class="grade-numeros">
${cartaoNumero({ valor: reaisCentavos(res.total), rotulo: `indicados em ${numero(a25.emendas.filter((x) => typeof x.valor === 'number').length)} emendas com valor (de ${numero(a25.emendas.length)})` })}
${cartaoNumero({ valor: reaisCentavos(res.pago), rotulo: `pagos até ${dataBR(a25.atualizadoEm)}` })}
</div>
${avisoLacuna}
${barraProporcao(Object.keys(ROTULO_GRUPO).map((k) => ({ rotulo: ROTULO_GRUPO[k], valor: g[k], classe: `s-${k}` })))}
<table class="tabela-empilha larga"><thead><tr><th>Vereador</th><th>Indicado</th><th>Pago</th>${Object.values(ROTULO_GRUPO).map((r) => `<th>${r}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table>
${aviso(FRASE_EMENDAS)}
<p class="nota">"Em andamento" junta as emendas iniciadas e as em execução. Emenda não executada não tem valor no relatório e fica fora das somas. Os nomes com link são de vereadores que também estão na Câmara agora.</p>
<p>${seloFonte(a25.fonte, 'relatório do 4º trimestre de 2025 (da Prefeitura, PDF no site da Câmara)')}</p>`);
  }
  if (!partes.length) return '';
  return `<section id="emendas" class="secao cartao">
<h2>Emendas ao orçamento</h2>
<p>Emenda impositiva é a parte do orçamento da Prefeitura que cada vereador indica para onde vai: uma entidade, um projeto ou uma secretaria.</p>
${partes.join('\n')}
<p>${seloFonte(URL_EMENDAS, 'emendas impositivas no site da Câmara')}</p>
</section>`;
}

// Total planejado de 2026 (para o cartão de número da Câmara).
export const total2026 = (d) => (d.emendas && d.emendas['2026'] ? d.emendas['2026'].resumo.total : null);
