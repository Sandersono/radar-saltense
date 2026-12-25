const DIA = 86400000;
const dias = (de, ate) => Math.round((Date.parse(ate) - Date.parse(de)) / DIA);
const mediana = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

// Texto da página oficial (P78): resposta = anexo "Resposta Requerimento"; vale a data mais antiga.
// Anexo com o tipo em branco (o portal publica assim às vezes: Req. 703 e 705/2025) só conta quando o nome do arquivo
// começa com "Resp." ou "Resposta" seguido de "Req..." (com ou sem "ao" no meio), como em "Resp. Req. 703-25 ...".
// A "Data Documento" é a data do anexo no portal, não o dia da entrega.
const NOME_RESPOSTA = /^resp(?:osta)?\.?\s*(?:ao\s+)?req/i;
export function lerRespostas(texto) {
  const datas = [];
  let respondido = false;
  const partes = String(texto ?? '').split(/Tipo Documento:/);
  for (let i = 1; i < partes.length; i++) {
    const parte = partes[i];
    const tipo = parte.split(/\n|\|/)[0].trim();
    const semTipo = !tipo || /^Data Documento:/i.test(tipo);
    const nome = ((/Nome(?: do Documento)?:\s*([^\n|]*)[\s|]*$/i.exec(partes[i - 1]) || [])[1] || '').trim();
    if (!/^Resposta Requerimento/i.test(tipo) && !(semTipo && NOME_RESPOSTA.test(nome))) continue;
    respondido = true;
    const m = parte.match(/Data Documento:\s*(\d{2})\/(\d{2})\/(\d{4})/);
    if (m) datas.push(`${m[3]}-${m[2]}-${m[1]}`);
  }
  datas.sort();
  return { respondido, data: datas[0] || null };
}

// Versão da regra de leitura dos anexos (2 = anexo sem tipo conta pelo nome). A coleta grava a versão em cada registro lido
// ("regra"); registro sem resposta lido por versão anterior, ou sem a marca, é relido uma vez, mesmo antigo.
// Não depende do dia em que o código vai ao ar. Mudou a leitura? Some 1.
export const REGRA_LEITURA = 2;

// Ordem: nunca conferidos (mais novos primeiro); depois sem resposta, de até 180 dias (ou lidos por regra anterior),
// conferidos há mais tempo (não hoje).
export function filaRespostas(estado, requerimentos, hoje, limite = 150, regra = REGRA_LEITURA) {
  const nunca = requerimentos.filter((r) => !estado[r.id])
    .sort((a, b) => (b.data || '').localeCompare(a.data || '') || String(b.id).localeCompare(String(a.id)));
  const pendentes = requerimentos.filter((r) => {
    const e = estado[r.id];
    return e && !e.respondido && r.data && e.conferidoEm < hoje && (dias(r.data, hoje) <= 180 || (e.regra || 1) < regra);
  }).sort((a, b) => estado[a.id].conferidoEm.localeCompare(estado[b.id].conferidoEm) || String(a.id).localeCompare(String(b.id)));
  return [...nunca, ...pendentes].slice(0, limite).map((r) => r.id);
}

// Percentual e dias até a data do anexo (mediana) só valem quando quase todos os requerimentos já foram conferidos.
export const amostraBoa = (x) => x.conferidos > 0 && x.conferidos >= 0.8 * x.feitos;

// Um registro por linha, na ordem dos ids, para o git não brigar numa linha gigante.
export function serializarRespostas(estado) {
  const ids = Object.keys(estado).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  if (!ids.length) return '{}\n';
  return `{\n${ids.map((id) => `${JSON.stringify(id)}:${JSON.stringify(estado[id])}`).join(',\n')}\n}\n`;
}

// Mesma régua para os 11 vereadores: só conta pedido dirigido à Prefeitura ou ao SAAE, como diz o cabeçalho da ementa
// ("Vereador X – Prefeitura Municipal – Solicitando..."). Destinatário = trechos entre travessões antes do texto do pedido.
// Fora: votos de congratulação, pedidos a outros órgãos (CPFL, Estado, DER...), à própria Câmara, ementa sem destinatário
// e requerimento rejeitado em plenário (não foi enviado). "Prefeitura e Câmara de Indaiatuba" não é a Prefeitura de Salto.
const CORPO_PEDIDO = /^(solicit|informand|requer|votos?\b|indicand|convidand|pedind)/i;
export function pedidoAPrefeitura(ementa, solucao = '') {
  if (/rejeitad/i.test(String(solucao ?? ''))) return false;
  const partes = String(ementa ?? '').split(/\s*[–—]\s*|\s+-\s+/).map((s) => s.trim()).filter(Boolean);
  for (const p of partes.slice(1)) {
    if (CORPO_PEDIDO.test(p)) return false;
    if (/^Prefeitura Municipal\b/i.test(p) || /^SAAE\b/.test(p)) return true;
  }
  return false;
}

// `r.prefeitura === false` (ver pedidoAPrefeitura): fica fora da conta e é contado em `fora`.
export function resumoRespostas(estado, requerimentos) {
  const novo = () => ({ feitos: 0, conferidos: 0, respondidos: 0, fora: 0, dias: [] });
  const geral = novo();
  const porVereador = {};
  for (const r of requerimentos) {
    const e = estado[r.id];
    for (const alvo of [geral, ...r.vereadores.map((v) => (porVereador[v] ??= novo()))]) {
      if (r.prefeitura === false) { alvo.fora++; continue; }
      alvo.feitos++;
      if (!e) continue;
      alvo.conferidos++;
      if (!e.respondido) continue;
      alvo.respondidos++;
      if (e.data && r.data) alvo.dias.push(Math.max(0, dias(r.data, e.data)));
    }
  }
  const fechar = (a) => ({ feitos: a.feitos, conferidos: a.conferidos, respondidos: a.respondidos, fora: a.fora, percentual: a.conferidos ? Math.round((a.respondidos / a.conferidos) * 100) : 0, medianaDias: mediana(a.dias) });
  return { geral: fechar(geral), porVereador: Object.fromEntries(Object.entries(porVereador).map(([k, v]) => [k, fechar(v)])) };
}
