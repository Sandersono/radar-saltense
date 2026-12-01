import { baixar, tempoDoPedido, aguardarVez, marcarFim } from './http.js';
import { UA } from '../config.js';
import { esperar } from '../util/texto.js';
import { registroContratacao, registroContrato, resumirRegistros, novaJanela, diaAnterior } from '../regras/contratos.js';

const BASE = 'https://pncp.gov.br/api/consulta/v1';
export const CNPJ_ORGAO = '46634507000106';
// Link público (não verificado como estável): https://pncp.gov.br/app/orgaos/46634507000106 (página do órgão no portal do PNCP).
const ESPERAS_MS = [5000, 15000];
const MAX_PAGINAS = { 50: 200, 500: 20 };

export const hojeSP = (agora) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);

// A API do PNCP oscila (504, demoras de 20 a 70 s): até 3 tentativas com espera de 5 s e 15 s em 5xx, 429 ou tempo esgotado.
// O prazo (instante absoluto `limite`) vale para cada pedido e para cada espera entre tentativas. `esperas` troca as pausas.
// (Usado pela coleta de obras; a de compras usa `pedirPncp`, abaixo.)
export async function baixarComTentativas(url, limite, esperas = ESPERAS_MS) {
  for (let t = 0; ; t++) {
    try { return await baixar(url, { limite, rotulo: 'PNCP' }); } catch (e) {
      const transitorio = e.name === 'TimeoutError' || e.name === 'AbortError' || e.status === 429 || e.status >= 500;
      if (!transitorio || t >= esperas.length) throw e;
      tempoDoPedido(limite - esperas[t], 'PNCP');
      await esperar(esperas[t]);
    }
  }
}

// 204 na primeira página = sem itens. Qualquer inconsistência lança: nunca devolve lista incompleta.
export async function paginas(caminho, tamanho, limite, esperas = ESPERAS_MS) {
  const porId = new Map();
  let total = null;
  for (let pagina = 1; ; pagina++) {
    if (pagina > MAX_PAGINAS[tamanho]) throw new Error(`PNCP ${caminho}: páginas demais (limite ${MAX_PAGINAS[tamanho]}).`);
    const buf = await baixarComTentativas(`${BASE}${caminho}&pagina=${pagina}&tamanhoPagina=${tamanho}`, limite, esperas);
    if (!buf.length) {
      if (pagina > 1) throw new Error(`PNCP ${caminho}: página ${pagina} vazia no meio da paginação.`);
      break;
    }
    let json;
    try { json = JSON.parse(buf.toString('utf8')); } catch { throw new Error(`PNCP ${caminho}: resposta não é JSON.`); }
    if (!Array.isArray(json.data)) throw new Error(`PNCP ${caminho}: formato inesperado.`);
    if (Number.isFinite(json.totalRegistros)) total = json.totalRegistros;
    for (const item of json.data) porId.set(item.numeroControlePNCP ?? `sem-id-${porId.size}`, item);
    if (!json.paginasRestantes || !json.data.length) break;
  }
  if (total !== null && porId.size !== total) throw new Error(`PNCP ${caminho}: a paginação mudou durante a coleta (${porId.size} registros distintos para ${total} informados); ano descartado para não publicar lista incompleta.`);
  return [...porId.values()];
}

// ---- Compras da Prefeitura: coleta incremental, em partes, que continua de onde parou ----
// Medido em 01/12/2026: cada pedido leva de 15 s (sem itens) a 65 s, e o portão responde 504 perto de 70 s.
// Por isso o pedido pode durar até 80 s (o padrão de 60 s cortava respostas boas) e as novas tentativas são curtas.
const PEDIDO_MS = 80000;
const ESPERAS_COMPRAS_MS = [3000, 10000];
const TAMANHO = { c: 50, k: 100 }; // 50 é o máximo de /contratacoes; páginas de 500 em /contratos davam 504
const MAX_PAG_PARTE = { c: 100, k: 80 };
// Uma parte por modalidade de contratação (a API exige a modalidade) e uma para os contratos.
export const PARTES = ['k', ...Array.from({ length: 13 }, (_, i) => `c${i + 1}`)];
const prazoEsgotado = () => Object.assign(new Error('PNCP: prazo de coleta esgotado.'), { prazo: true });

async function pedirPncp(url, limite) {
  if (limite - Date.now() <= 0) throw prazoEsgotado();
  await aguardarVez();
  try {
    const resta = limite - Date.now();
    if (resta <= 0) throw prazoEsgotado();
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(Math.min(PEDIDO_MS, resta)) });
    if (!r.ok) {
      const erro = new Error(`PNCP: HTTP ${r.status} em ${url}`);
      erro.status = r.status;
      throw erro;
    }
    return Buffer.from(await r.arrayBuffer());
  } catch (e) {
    if (!e.status && Date.now() >= limite - 50) throw prazoEsgotado();
    throw e;
  } finally {
    marcarFim();
  }
}

// 5xx, 429, tempo esgotado ou rede: tenta de novo logo (3 s, 10 s), sem passar do prazo.
async function pedirComTentativas(url, limite) {
  for (let t = 0; ; t++) {
    try { return await pedirPncp(url, limite); } catch (e) {
      const transitorio = e.name === 'TimeoutError' || e.name === 'AbortError' || e.name === 'TypeError' || e.status === 429 || e.status >= 500;
      if (!transitorio || t >= ESPERAS_COMPRAS_MS.length) throw e;
      if (limite - Date.now() <= ESPERAS_COMPRAS_MS[t]) throw prazoEsgotado();
      await esperar(ESPERAS_COMPRAS_MS[t]);
    }
  }
}

const aaaammdd = (dia) => dia.replaceAll('-', '');
function urlParte(parte, j, pagina) {
  const datas = `dataInicial=${aaaammdd(j.desde)}&dataFinal=${aaaammdd(j.fim)}`;
  const pag = `&pagina=${pagina}&tamanhoPagina=${TAMANHO[parte[0]]}`;
  if (parte === 'k') return `${BASE}/contratos${j.modo === 'atualizacao' ? '/atualizacao' : ''}?${datas}&cnpjOrgao=${CNPJ_ORGAO}${pag}`;
  return `${BASE}/contratacoes/${j.modo}?${datas}&codigoModalidadeContratacao=${parte.slice(1)}&cnpj=${CNPJ_ORGAO}${pag}`;
}

// Guarda o registro se foi publicado no ano (na janela de atualização vêm registros de outros anos alterados agora).
function guardar(r, ano, parte, item, chave) {
  const pub = String(item.dataPublicacaoPncp || '').slice(0, 4);
  if (pub ? pub !== String(ano) : r.janela.modo !== 'publicacao') return;
  if (parte === 'k') r.contratos[chave] = registroContrato(item);
  else if ((item.orgaoEntidade?.cnpj ?? CNPJ_ORGAO) === CNPJ_ORGAO) r.contratacoes[chave] = registroContratacao(item);
}

// Lê uma parte página a página. O progresso (página seguinte e ids vistos) fica em r.janela.parte: se o prazo
// acabar, a próxima coleta continua dali. No fim confere ids distintos = total informado; se não bater, recomeça a parte.
async function coletarParte(r, ano, parte, limite) {
  const j = r.janela;
  for (let tentativa = 0; ; tentativa++) {
    if (!j.parte || j.parte.id !== parte) j.parte = { id: parte, pagina: 1, vistos: [], total: null };
    const p = j.parte;
    const vistos = new Set(p.vistos);
    for (;;) {
      if (p.pagina > MAX_PAG_PARTE[parte[0]]) throw new Error(`PNCP ${parte}: páginas demais.`);
      const buf = await pedirComTentativas(urlParte(parte, j, p.pagina), limite);
      if (!buf.length) { // 204: sem itens
        if (p.pagina > 1) throw new Error(`PNCP ${parte}: página ${p.pagina} vazia no meio da paginação.`);
        p.total = 0;
        break;
      }
      let json;
      try { json = JSON.parse(buf.toString('utf8')); } catch { throw new Error(`PNCP ${parte}: resposta não é JSON.`); }
      if (!Array.isArray(json.data)) throw new Error(`PNCP ${parte}: formato inesperado.`);
      if (Number.isFinite(json.totalRegistros)) p.total = json.totalRegistros;
      for (const item of json.data) {
        const chave = item.numeroControlePNCP ?? `sem-id-${parte}-${vistos.size}`;
        vistos.add(chave);
        guardar(r, ano, parte, item, chave);
      }
      p.pagina++;
      p.vistos = [...vistos];
      if (!json.paginasRestantes || !json.data.length) break;
    }
    if (p.total === null || vistos.size === p.total) break;
    j.parte = null;
    if (tentativa >= 1) throw new Error(`PNCP ${parte}: a paginação mudou durante a coleta (${vistos.size} registros distintos para ${p.total} informados); a parte recomeça na próxima coleta.`);
  }
  j.feitas.push(parte);
  j.parte = null;
}

// Atualiza os registros dos anos pedidos, parte por parte, até o prazo. Nunca joga fora o que já leu.
// Devolve { anos: resumos dos anos cuja janela terminou agora, registros: estado para guardar, erro }.
export async function atualizarContratos(anos, registros = {}, { prazoMs = Infinity, agora = new Date() } = {}) {
  const limite = Date.now() + prazoMs;
  const ontem = diaAnterior(hojeSP(agora));
  const reg = structuredClone(registros || {});
  const prontos = {};
  let erro = null;
  try {
    for (const ano of anos) {
      const r = (reg[ano] ??= { ate: null, janela: null, contratacoes: {}, contratos: {} });
      r.contratacoes ??= {};
      r.contratos ??= {};
      if (!r.janela) r.janela = novaJanela(r, ano, ontem);
      // Nada novo para ler (registros já até ontem): o resumo sai dos registros guardados.
      if (!r.janela) {
        if (r.ate) prontos[ano] = resumirRegistros(r, agora.toISOString());
        continue;
      }
      // Uma parte que falha (ex.: 504 seguido numa modalidade) não trava as outras: elas seguem, e a janela só fecha
      // quando todas ficarem prontas. Prazo esgotado para tudo e continua na próxima coleta.
      let falhou = null;
      for (const parte of PARTES) {
        if (r.janela.feitas.includes(parte)) continue;
        try { await coletarParte(r, ano, parte, limite); } catch (e) {
          if (e.prazo) throw e;
          falhou ??= e;
        }
      }
      if (falhou) throw falhou;
      r.ate = r.janela.fim;
      r.janela = null;
      prontos[ano] = resumirRegistros(r, agora.toISOString());
    }
  } catch (e) {
    erro = e;
    const pend = Object.entries(reg).filter(([, r]) => r.janela).map(([ano, r]) => `${ano}: ${r.janela.feitas.length} de ${PARTES.length} partes prontas`);
    erro.progresso = pend.join('; ');
  }
  return { anos: prontos, registros: reg, erro };
}

// Coleta completa sem registros guardados (ferramenta manual): tudo ou nada por ano.
// Se o prazo estourar (ou algo falhar), o erro leva em `anosCompletos` o que já ficou pronto.
export async function coletarContratos(anos, opcoes = {}) {
  const { anos: prontos, erro } = await atualizarContratos(anos, {}, opcoes);
  if (erro) {
    erro.anosCompletos = prontos;
    throw erro;
  }
  return prontos;
}
