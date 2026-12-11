// Presença: quando outro registro oficial diz outra coisa. A contagem do site segue sempre a lista de presença;
// este módulo só junta os casos em que a ata ou o documento de votações registra o contrário, para o site avisar.
// Dois caminhos:
//  - por regra: o documento de votações lista voto contra, em plenário, de quem a lista marca falta (A ou AJ) em todas
//    as sessões do dia;
//  - à mão (data/referencia/presenca-divergencias.json): o que só a ata mostra, com a sessão, o que ela registra e o link.
// O mesmo arquivo guarda as reuniões com ata publicada que não estão em nenhuma lista de presença lida pelo site.
// Mesma régua para todos: vale para qualquer vereador e nos dois sentidos (lista diz presença ou diz falta).

const RE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const RE_MES = /^\d{4}-\d{2}$/;
const MARCAS = ['P', 'A', 'AJ'];
export const MARCA_LISTA = { P: 'presença', A: 'falta', AJ: 'falta justificada' };
const daCamara = (u) => typeof u === 'string' && /^https:\/\/www\.camarasalto\.sp\.gov\.br\//.test(u);
const textoBom = (t) => typeof t === 'string' && t.trim() !== '' && !/[—–]/.test(t);

function problemasDivergencia(x) {
  if (!x || typeof x !== 'object') return ['item vazio'];
  const p = [];
  if (typeof x.vereador !== 'string' || !x.vereador) p.push('"vereador" vazio');
  if (!RE_DIA.test(x.data || '')) p.push('"data" fora do formato AAAA-MM-DD');
  if (!MARCAS.includes(x.lista)) p.push('"lista" precisa ser P, A ou AJ');
  for (const c of ['sessao', 'registra']) if (!textoBom(x[c])) p.push(`"${c}" vazio ou com travessão`);
  if (!daCamara(x.url)) p.push('"url" precisa ser um endereço do site da Câmara');
  if (!RE_DIA.test(x.conferidaEm || '')) p.push('"conferidaEm" fora do formato AAAA-MM-DD');
  return p;
}

function problemasGrupo(g) {
  if (!g || typeof g !== 'object') return ['item vazio'];
  const p = [];
  if (!RE_MES.test(g.mes || '')) p.push('"mes" fora do formato AAAA-MM');
  if (!textoBom(g.motivo)) p.push('"motivo" vazio ou com travessão');
  if (g.lista !== undefined && !daCamara(g.lista)) p.push('"lista" precisa ser um endereço do site da Câmara');
  if (!RE_DIA.test(g.conferidaEm || '')) p.push('"conferidaEm" fora do formato AAAA-MM-DD');
  if (!Array.isArray(g.sessoes) || !g.sessoes.length) p.push('"sessoes" precisa ser uma lista com pelo menos uma reunião');
  else for (const s of g.sessoes) if (!s || !RE_DIA.test(s.data || '') || !textoBom(s.sessao) || !daCamara(s.url)) p.push(`reunião ${(s && s.data) || 'sem data'}: precisa de "data", "sessao" e "url" do site da Câmara`);
  return p;
}

export function validarPresencaDivergencias(ref, idsVereadores) {
  if (!ref || !Array.isArray(ref.divergencias) || !Array.isArray(ref.sessoesSemLista)) return ['o arquivo precisa das listas "divergencias" e "sessoesSemLista"'];
  const ids = new Set(idsVereadores || []);
  const problemas = [];
  ref.divergencias.forEach((x, i) => {
    const nome = x && x.vereador && x.data ? `${x.vereador} em ${x.data}` : `divergência ${i + 1}`;
    for (const p of problemasDivergencia(x)) problemas.push(`${nome}: ${p}`);
    if (x && x.vereador && !ids.has(x.vereador)) problemas.push(`${nome}: vereador desconhecido`);
  });
  ref.sessoesSemLista.forEach((g, i) => {
    for (const p of problemasGrupo(g)) problemas.push(`sessões sem lista de ${(g && g.mes) || `grupo ${i + 1}`}: ${p}`);
  });
  return problemas;
}

const marcasNoDia = (presenca, id, data) => (((presenca || {})[id] || {}).sessoes || []).filter((s) => s.data === data && s.marca).map((s) => s.marca);

// Voto contra registrado no documento de votações em dia que a lista marca falta. Votação de comissão fica de fora:
// a lista de presença é do plenário. Dia com duas sessões: só vale se a lista marca falta nas duas.
export function divergenciasPorRegra(votacoes, presenca) {
  const achados = new Map();
  for (const pj of votacoes || []) {
    for (const e of pj.eventos || []) {
      if (/comiss/i.test(e.resultado || '')) continue;
      for (const id of e.contra || []) {
        const marcas = marcasNoDia(presenca, id, e.data);
        if (!marcas.length || marcas.includes('P')) continue;
        const k = `${id}|${e.data}`;
        if (!achados.has(k)) achados.set(k, { vereador: id, data: e.data, lista: marcas[0], registro: 'votacoes', votacoes: [], url: e.url || '' });
        if (!achados.get(k).votacoes.includes(pj.rotulo)) achados.get(k).votacoes.push(pj.rotulo);
      }
    }
  }
  return [...achados.values()];
}

const curadasBoas = (ref) => (ref && Array.isArray(ref.divergencias) ? ref.divergencias : []).filter((x) => problemasDivergencia(x).length === 0);

// Entrada à mão só vale enquanto a lista ainda traz a marca anotada: se a Câmara corrigir a lista, o aviso sai sozinho.
export function divergenciasDePresenca(ref, d) {
  const curadas = curadasBoas(ref).filter((x) => marcasNoDia(d.presenca, x.vereador, x.data).includes(x.lista)).map((x) => ({ ...x, registro: 'ata' }));
  return [...curadas, ...divergenciasPorRegra(d.votacoes, d.presenca)].sort((a, b) => a.data.localeCompare(b.data) || a.vereador.localeCompare(b.vereador));
}
export const divergenciasVencidas = (ref, d) => curadasBoas(ref).filter((x) => !marcasNoDia(d.presenca, x.vereador, x.data).includes(x.lista));

// Reuniões com ata publicada e fora das listas de presença: só as que continuam fora (grupo vazio some).
export function sessoesSemLista(ref, presenca) {
  const datas = new Set(Object.values(presenca || {}).flatMap((p) => (p.sessoes || []).map((s) => s.data)));
  return (ref && Array.isArray(ref.sessoesSemLista) ? ref.sessoesSemLista : []).filter((g) => problemasGrupo(g).length === 0)
    .map((g) => ({ ...g, sessoes: g.sessoes.filter((s) => !datas.has(s.data)) })).filter((g) => g.sessoes.length)
    .sort((a, b) => a.mes.localeCompare(b.mes));
}

// O que cada registro diz, em texto puro (HTML e links ficam com as páginas).
export function fraseDivergencia(x) {
  const outro = x.registro === 'ata'
    ? `a ata da ${x.sessao} registra ${x.registra}`
    : `o documento de votações lista o nome entre os votos contrários na votação de ${(x.votacoes || []).map((r) => `"${r}"`).join(' e ')}`;
  return `a lista de presença marca ${MARCA_LISTA[x.lista]}; ${outro}`;
}
export const rotuloRegistro = (x) => (x.registro === 'ata' ? `ata da ${x.sessao}` : 'documento de votações');
