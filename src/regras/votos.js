// Votações explicadas (spec 2026-12-01): tipo do projeto, chave/slug estáveis e quem votou como em cada evento.
// O PDF oficial só lista contra e ausentes; "a favor" é deduzido só em plenário com presença registrada no dia.
// A ficha do projeto no portal ("Solução Final") é outro registro oficial: quando ela contradiz o PDF ou a presença, o site mostra a divergência.
import { normalizar, slug } from '../util/texto.js';
import { dividirNomes } from './nomes.js';

export const GRUPOS_VOTACAO = { lei: 'Leis', veto: 'Vetos', mocao: 'Moções', emenda: 'Emendas', outros: 'Outros' };

export const TIPOS = {
  lei: { grupo: 'lei', nome: 'Projeto de lei', oQueE: 'Projeto de lei é uma proposta de regra para a cidade. Se a Câmara aprova, ele vai para o prefeito, que pode sancionar (aí vira lei) ou vetar.' },
  complementar: { grupo: 'lei', nome: 'Projeto de lei complementar', oQueE: 'Lei complementar trata de assuntos que a Lei Orgânica manda regular em lei própria, como o plano diretor e o código tributário. Precisa do voto da maioria absoluta dos vereadores (6 de 11).' },
  organica: { grupo: 'lei', nome: 'Emenda à Lei Orgânica', oQueE: 'A Lei Orgânica é a "constituição" da cidade. Para mudá-la, a Câmara vota em dois turnos e precisa de dois terços dos vereadores. Não passa pelo prefeito.' },
  veto: { grupo: 'veto', nome: 'Veto', oQueE: 'Veto é quando o prefeito barra, no todo ou em parte, um projeto que a Câmara aprovou. A Câmara então vota: se mantém o veto, o trecho barrado não vira lei; para derrubar, precisa da maioria absoluta dos vereadores (6 de 11), e aí o trecho vira lei mesmo sem o prefeito.' },
  mocao: { grupo: 'mocao', nome: 'Moção', oQueE: 'Moção é uma manifestação da Câmara: aplauso, apoio, repúdio ou pesar. Não cria regra nem gasta dinheiro.' },
  emenda: { grupo: 'emenda', nome: 'Emenda', oQueE: 'Emenda é uma mudança proposta no texto de um projeto. Ela é votada antes, e o projeto é votado depois com ou sem a mudança.' },
  decreto: { grupo: 'outros', nome: 'Projeto de decreto legislativo', oQueE: 'Decreto legislativo trata de assuntos só da Câmara, como títulos de cidadão e honrarias. Não passa pelo prefeito.' },
  resolucao: { grupo: 'outros', nome: 'Projeto de resolução', oQueE: 'Resolução trata do funcionamento interno da Câmara, como o regimento e a organização dos servidores da Câmara.' },
  outros: { grupo: 'outros', nome: 'Outra votação', oQueE: 'Votação registrada no documento oficial da Câmara.' },
};

export function tipoProjeto(rotulo) {
  const r = normalizar(rotulo);
  if (/^veto/.test(r)) return 'veto';
  if (/^moco?es|^mocao/.test(r)) return 'mocao';
  if (/^(projeto de )?emenda a lei organica/.test(r)) return 'organica';
  if (/^(sub)?emenda/.test(r)) return 'emenda';
  // Subemenda ou emenda citada no fim do rótulo ("Projeto de Lei 11/2025 Subemenda") não é projeto de lei
  if (/\bsubemenda\b|\bemendas?\s*$/.test(r)) return 'emenda';
  if (/^projeto de lei complementar/.test(r)) return 'complementar';
  if (/^projeto de lei\b/.test(r)) return 'lei';
  if (/^projeto de decreto legislativo/.test(r)) return 'decreto';
  if (/^projeto de resolucao/.test(r)) return 'resolucao';
  return 'outros';
}

export const chaveProjeto = (rotulo) => normalizar(rotulo);

// Slug de até 80 caracteres, sufixo incluído; repetido ganha -2, -3... na ordem da primeira votação e nunca colide com outro slug já usado.
export function slugsDosProjetos(projetos) {
  const primeira = (p) => (p.eventos || []).map((e) => e.data).filter(Boolean).sort()[0] || '9999';
  const ordem = [...projetos].sort((a, b) => primeira(a).localeCompare(primeira(b)) || a.rotulo.localeCompare(b.rotulo));
  const emUso = new Set();
  const saida = new Map();
  for (const p of ordem) {
    const base = slug(p.rotulo) || 'votacao';
    let n = 1;
    let s;
    do {
      const sufixo = n === 1 ? '' : `-${n}`;
      s = base.slice(0, 80 - sufixo.length).replace(/-+$/, '') || 'votacao';
      s += sufixo;
      n++;
    } while (emUso.has(s));
    emUso.add(s);
    saida.set(p, s);
  }
  return saida;
}

// Dia com duas sessões: se o mesmo vereador tem marcas diferentes, ele fica fora (não dá para saber em qual sessão foi a votação).
export function marcasDoDia(presenca, data) {
  const m = new Map();
  for (const [id, p] of Object.entries(presenca || {})) {
    const marcas = new Set((p.sessoes || []).filter((x) => x.data === data && x.marca).map((x) => x.marca));
    if (marcas.size === 1) m.set(id, [...marcas][0]);
  }
  return m;
}

export function presidenteEm(mesa, data) {
  if (!mesa || !mesa.presidenteVotaSoEmEmpate) return null;
  const p = (mesa.presidentes || []).find((x) => x.de <= data && data <= x.ate);
  return p ? p.id : null;
}

// --- Ficha do projeto no portal da Câmara ("Solução Final"): outro registro oficial da mesma votação. ---
// Só vale para o projeto ou o veto em si (não para artigo, emenda ou subemenda), e só quando a frase da ficha é uma só.
// O portal guarda projeto de lei complementar na categoria "Lei Ordinária", com numeração própria (por isso escolherFicha confere a ementa).
export const CATEGORIA_FICHA = { lei: 'Lei Ordinária', complementar: 'Lei Ordinária', veto: 'Lei Ordinária', mocao: 'Moção', decreto: 'Decreto Legislativo', resolucao: 'Resolução' };
const INICIO_FICHA = { lei: /^projeto\b/i, complementar: /^projeto\b/i, veto: /^veto\b/i, mocao: /^mo[cç][aã]o\b/i, decreto: /^projeto\b/i, resolucao: /^projeto\b/i };
const RE_PL = /(?:projeto de lei|\bPL)\s*n?\s*[º°o]?\.?\s*(\d{1,4})\s*\/\s*(\d{4})/i;
const RE_NUMERO = /\bn?\s*[º°o]?\.?\s*(\d{1,4})\s*(?:\/|de)\s*(\d{4})\b/i;
const FIM_NOMES = '(?=,?\\s+(?:e\\s+)?(?:com aus|sendo|votando|na\\s+\\d|na reuni|realizad)|[.;()]|$)';
const RE_AUSENTES = new RegExp(`aus[eê]ncia\\s+d[oa]s?\\s+vereador(?:a|es|as)?\\s+([^.;()]+?)${FIM_NOMES}`, 'i');
const RE_CONTRARIOS = new RegExp(`(?:contr[aá]ri[oa]s?|votando contra)\\b[^.;()]*?\\bvereador(?:a|es|as)?\\s+([^.;()]+?)${FIM_NOMES}`, 'i');
const DIA = 86400000;
const placarDe = (texto) => (/unanim/i.test(texto) ? 'unanimidade' : /maioria/i.test(texto) ? 'maioria' : null);

// Chave da ficha de um projeto votado ("Lei Ordinária|53/2025"); em veto, o número é o do projeto vetado. Sem número seguro: null.
export function chaveDaFicha(pj) {
  const tipo = tipoProjeto(pj.rotulo);
  if (!CATEGORIA_FICHA[tipo]) return null;
  const m = tipo === 'veto' ? RE_PL.exec(pj.rotulo) || RE_PL.exec(pj.ementa || '') : tipo === 'lei' ? RE_PL.exec(pj.rotulo) : RE_NUMERO.exec(pj.rotulo);
  return m ? `${CATEGORIA_FICHA[tipo]}|${Number(m[1])}/${m[2]}` : null;
}

// Datas que a ficha cita ("realizada no dia 01.12.2026").
export const datasDaFicha = (texto) => [...String(texto ?? '').matchAll(/\b(\d{2})\.(\d{2})\.(\d{4})\b/g)].map((m) => `${m[3]}-${m[2]}-${m[1]}`);
const frasesDaFicha = (texto) => String(texto ?? '').split(/(?<=\.)\s+(?=\p{Lu})/u).map((s) => s.trim()).filter(Boolean);

// Ficha de um projeto entre as candidatas com a mesma chave. Uma só candidata vale; projeto de lei complementar, ou mais de
// uma candidata, só vale a de ementa igual (pelo começo). Sem escolha segura: null.
export function escolherFicha(pj, candidatas) {
  const comeco = (t) => normalizar(t).replace(/\s+/g, ' ').trim().slice(0, 40);
  const lista = candidatas || [];
  if (lista.length === 1 && tipoProjeto(pj.rotulo) !== 'complementar') return lista[0];
  const iguais = lista.filter((p) => comeco(p.ementa) && comeco(p.ementa) === comeco(pj.ementa));
  return iguais.length === 1 ? iguais[0] : null;
}

// O que a ficha diz sobre este evento.
// dataFicha: o dia vizinho (véspera ou dia seguinte) que as frases da ficha sobre o mesmo tipo de registro citam (projeto com
// projeto; em veto, as frases que falam do veto), quando nenhuma delas cita o dia do PDF, a frase não é de comissão e o
// projeto não tem outro registro desse tipo naquele dia. Sem frase desse tipo com o dia vizinho: null (não ajusta).
// frase, placar, ausentes e contrários: só quando dá para apontar uma única frase da ficha para o evento. Lista de nomes que
// não casa inteira com vereadores fica null (não comparada); em rejeição ou frase com "a favor", "contrário" pode ser o
// outro lado: também não compara.
export function fichaDoEvento(pj, e, solucao, casar) {
  const ficha = { frase: null, dataFicha: null, placar: null, ausentes: null, contrarios: null };
  const tipo = tipoProjeto(pj.rotulo);
  const inicio = INICIO_FICHA[tipo];
  if (!inicio || !solucao) return ficha;
  const frases = frasesDaFicha(solucao);
  const eventos = pj.eventos || [];
  const texto = (x) => String(x.resultado || '').trim();
  const naFicha = tipo === 'veto' ? (s) => /\bveto\b/i.test(s) : (s) => inicio.test(s);
  const noPdf = tipo === 'veto' ? () => true : (x) => inicio.test(texto(x));
  if (noPdf(e)) {
    const doTipo = frases.filter(naFicha);
    const citadas = new Set(doTipo.flatMap(datasDaFicha));
    const vizinhas = [...new Set(doTipo.filter((s) => !/comiss/i.test(s)).flatMap(datasDaFicha))]
      .filter((x) => Math.abs(Date.parse(x) - Date.parse(e.data)) === DIA && !eventos.some((y) => y.data === x && noPdf(y)));
    if (!citadas.has(e.data) && vizinhas.length === 1) ficha.dataFicha = vizinhas[0];
  }
  const doInicio = (x) => inicio.test(texto(x));
  if (!doInicio(e) || eventos.filter((x) => x.data === e.data && doInicio(x)).length !== 1) return ficha;
  const candidatas = frases.filter((s) => inicio.test(s));
  const naData = (dt) => candidatas.filter((s) => datasDaFicha(s).includes(dt));
  const frase = naData(e.data).length ? (naData(e.data).length === 1 ? naData(e.data)[0] : null)
    : ficha.dataFicha ? (naData(ficha.dataFicha).length === 1 ? naData(ficha.dataFicha)[0] : null)
    : candidatas.length === 1 && eventos.length === 1 && !datasDaFicha(candidatas[0]).length ? candidatas[0] : null;
  if (!frase) return ficha;
  const ids = (re) => {
    const m = re.exec(frase);
    if (!m) return [];
    const r = dividirNomes(m[1]).map((n) => casar(n));
    return r.length && r.every(Boolean) ? r : null;
  };
  return { ...ficha, frase, placar: placarDe(frase), ausentes: ids(RE_AUSENTES), contrarios: /rejeit|favor/i.test(frase) ? null : ids(RE_CONTRARIOS) };
}

// Matéria de dois terços (opcoes.exigeDoisTercos) ou voto de desempate: o presidente vota como os demais.
// Retirada não é votação; rejeição com "contra" vazio no PDF: se unânime, contra = presentes; se não, não dá para deduzir.
// opcoes.ficha (de fichaDoEvento) acrescenta três conferências, todas em `divergencias`:
//  - placar: PDF diz unanimidade e a ficha diz maioria (ou o contrário); contra: a ficha cita contrários diferentes dos do PDF;
//  - ausente-ficha: a ficha registra ausente quem o site deduziria "a favor" (o nome sai do "a favor" e vai para `semDeducao`);
//  - presenca (sem ficha também): o PDF lista voto contra de quem a lista de presença marca falta.
// Data: se o dia do PDF não tem lista de presença e a frase da ficha sobre o evento cita o dia vizinho (ficha.dataFicha) e
// esse dia tem lista, vale a presença dele (`dataSessao`, `dataAjustada`). Sem essa frase não ajusta: quarta-feira depois
// da sessão costuma ser dia de comissão, e a presença do plenário não vale para ela.
export function votosDoEvento(e, presenca, mesa, opcoes = {}) {
  const res = e.resultado || '';
  const contraPdf = e.contra || [];
  const ausentes = e.ausentes || [];
  const ficha = opcoes.ficha || null;
  const divergencias = [];
  const placarPdf = placarDe(res);
  if (ficha && ficha.placar && placarPdf && ficha.placar !== placarPdf) divergencias.push({ tipo: 'placar', documento: placarPdf, ficha: ficha.placar });
  const contraFicha = (ficha && ficha.contrarios) || [];
  if (contraFicha.length) {
    const soFicha = contraFicha.filter((id) => !contraPdf.includes(id));
    const soDocumento = contraPdf.filter((id) => !contraFicha.includes(id));
    if (soFicha.length || soDocumento.length) divergencias.push({ tipo: 'contra', soFicha, soDocumento });
  }
  const unanimidade = /unanim/i.test(res) && !contraPdf.length && !divergencias.length;
  const base = { aFavor: [], contra: contraPdf, ausentes, faltaramSessao: [], presidiu: null, unanimidade, divergencias, semDeducao: [], dataSessao: e.data, dataAjustada: false };
  if (/retirad/i.test(res) && !/aprovad|rejeit/i.test(res)) return { situacao: 'sem-votacao', ...base };
  if (/comiss/i.test(res)) return { situacao: 'comissao', ...base };
  const rejeicaoSemLista = /rejeit/i.test(res) && !contraPdf.length;
  if (rejeicaoSemLista && !unanimidade) return { situacao: 'sem-detalhe', ...base };
  let dataSessao = e.data;
  let marcas = marcasDoDia(presenca, e.data);
  if (!marcas.size && ficha && ficha.dataFicha) {
    const vizinha = marcasDoDia(presenca, ficha.dataFicha);
    if (vizinha.size) { dataSessao = ficha.dataFicha; marcas = vizinha; }
  }
  if (!marcas.size) return { situacao: 'sem-presenca', ...base };
  const presidente = opcoes.exigeDoisTercos || /desempate/i.test(res) ? null : presidenteEm(mesa, dataSessao);
  const ausente = new Set(ausentes);
  const presentes = [...marcas].filter(([id, m]) => m === 'P' && !ausente.has(id)).map(([id]) => id);
  const contra = rejeicaoSemLista ? presentes.filter((id) => id !== presidente) : contraPdf;
  const fora = new Set([...contra, ...ausentes]);
  const presidiu = presidente && marcas.get(presidente) === 'P' && !fora.has(presidente) ? presidente : null;
  const deduzidos = rejeicaoSemLista ? [] : presentes.filter((id) => !fora.has(id) && id !== presidiu);
  const faltaramSessao = [...marcas].filter(([id, m]) => m !== 'P' && !fora.has(id)).map(([id]) => id);
  const semMarca = contraPdf.filter((id) => marcas.has(id) && marcas.get(id) !== 'P');
  if (semMarca.length) divergencias.push({ tipo: 'presenca', ids: semMarca });
  const ausentesFicha = ((ficha && ficha.ausentes) || []).filter((id) => deduzidos.includes(id));
  if (ausentesFicha.length) divergencias.push({ tipo: 'ausente-ficha', ids: ausentesFicha });
  const semDeducao = deduzidos.filter((id) => ausentesFicha.includes(id) || contraFicha.includes(id));
  const aFavor = deduzidos.filter((id) => !semDeducao.includes(id));
  return { situacao: 'completa', ...base, contra, aFavor, faltaramSessao, presidiu, semDeducao, dataSessao, dataAjustada: dataSessao !== e.data };
}

// --- Atas conferidas à mão (data/referencia/votacoes-divergencias.json) ---
// O robô não lê atas. Quando alguém confere a ata publicada pela Câmara e ela diz outra coisa que o documento de
// votações, o caso é anotado com o projeto, a data, a sessão, o que cada registro diz e o link da ata.
// Entrada com problema de formato não entra no site (vira aviso de manutenção).
const RE_DIA_ATA = /^\d{4}-\d{2}-\d{2}$/;
const textoDeAta = (t) => typeof t === 'string' && t.trim() !== '' && !/[—–]/.test(t);
function problemasDaEntradaDeAta(x) {
  if (!x || typeof x !== 'object') return ['item vazio'];
  const p = [];
  for (const campo of ['rotulo', 'sessao', 'documento', 'ata']) if (!textoDeAta(x[campo])) p.push(`"${campo}" vazio ou com travessão`);
  if (x.ficha !== undefined && !textoDeAta(x.ficha)) p.push('"ficha" vazio ou com travessão'); // opcional: o que a ficha do projeto registra
  for (const campo of ['data', 'conferidaEm']) if (!RE_DIA_ATA.test(x[campo] || '')) p.push(`"${campo}" fora do formato AAAA-MM-DD`);
  if (!/^https:\/\/www\.camarasalto\.sp\.gov\.br\//.test(x.url || '')) p.push('"url" precisa ser um endereço do site da Câmara');
  return p;
}
export function validarDivergenciasAta(ref) {
  if (!ref || !Array.isArray(ref.divergencias)) return ['o arquivo não tem a lista "divergencias"'];
  return ref.divergencias.flatMap((x, i) => problemasDaEntradaDeAta(x).map((p) => `${(x && x.rotulo) || `item ${i + 1}`}: ${p}`));
}
const entradasDeAta = (ref) => (ref && Array.isArray(ref.divergencias) ? ref.divergencias : []).filter((x) => problemasDaEntradaDeAta(x).length === 0);
// As entradas que falam desta votação: mesmo projeto (rótulo do documento de votações) e mesma data.
export const divergenciasDaAta = (ref, pj, e) => entradasDeAta(ref).filter((x) => chaveProjeto(x.rotulo) === chaveProjeto(pj.rotulo) && x.data === e.data);
// Entrada que não bate com nenhuma votação (rótulo ou data mudou na fonte): para o aviso de manutenção.
export const divergenciasDaAtaSemPar = (ref, votacoes) => entradasDeAta(ref)
  .filter((x) => !(votacoes || []).some((pj) => (pj.eventos || []).some((e) => chaveProjeto(x.rotulo) === chaveProjeto(pj.rotulo) && x.data === e.data)));
