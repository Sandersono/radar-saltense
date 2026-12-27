import { normalizar } from '../util/texto.js';

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);

export function iniciaisDe(nome) {
  return normalizar(nome)
    .replace(/[^a-z ]/g, ' ')
    .split(/\s+/)
    .filter((p) => p && !PARTICULAS.has(p))
    .map((p) => p[0].toUpperCase())
    .join('');
}

// confirmadas: { INICIAIS: id } conferido à mão (vale antes da regra). Iniciais que servem a mais de um vereador: null.
export function casarIniciais(iniciais, vereadores, confirmadas = {}) {
  const k = String(iniciais || '').toUpperCase();
  if (confirmadas[k]) return confirmadas[k];
  const achados = vereadores.filter((v) => iniciaisDe(v.nome) === k);
  return achados.length === 1 ? achados[0].id : null;
}

export function resumirEmendas(emendas) {
  const porVereador = {};
  const situacoes = {};
  let total = 0;
  let pago = 0;
  for (const e of emendas) {
    const v = (porVereador[e.vereador] ||= { total: 0, pago: 0, quantidade: 0, situacoes: {} });
    const valor = e.valor || 0;
    const pg = e.pago || 0;
    v.total += valor;
    v.pago += pg;
    v.quantidade += 1;
    total += valor;
    pago += pg;
    if (e.situacao) {
      v.situacoes[e.situacao] = (v.situacoes[e.situacao] || 0) + 1;
      situacoes[e.situacao] = (situacoes[e.situacao] || 0) + 1;
    }
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  for (const v of Object.values(porVereador)) { v.total = r2(v.total); v.pago = r2(v.pago); }
  return { porVereador, total: r2(total), pago: r2(pago), situacoes };
}

// Blocos de 2026 (vereador + livre/saúde) cuja soma foge do valor mais comum. Mesma régua para todos os blocos.
export function blocosForaDoPadrao(emendas) {
  const r2 = (n) => Math.round(n * 100) / 100;
  const somas = new Map();
  for (const e of emendas) {
    const k = `${e.vereador}|${e.tipo === 'saude' ? 'saude' : 'livre'}`;
    somas.set(k, r2((somas.get(k) || 0) + (e.valor || 0)));
  }
  const freq = new Map();
  for (const s of somas.values()) freq.set(s, (freq.get(s) || 0) + 1);
  const padrao = [...freq].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const fora = [...somas].filter(([, s]) => s !== padrao).map(([k, total]) => {
    const [vereador, tipo] = k.split('|');
    return { vereador, tipo, total };
  });
  return { padrao, fora };
}

// Faixa do pago quando faltam linhas no relatório: nada pago nelas (mínimo) ou tudo pago (máximo). Frações de 0 a 1.
export function faixaPago(total, pago, falta) {
  const base = total + falta;
  return { minimo: pago / base, maximo: (pago + falta) / base };
}

// Nomes (decodificados) dos PDFs linkados numa página de categoria da Câmara (Phoca Download).
export function nomesPdf(html) {
  const caminhos = [...String(html).matchAll(/href="(\/pdf\/[^"]+\.pdf)"/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
  return [...new Set(caminhos)].map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
}

// PDFs da categoria que a ferramenta não viu quando rodou (lista `arquivos` gravada em emendas.json).
// Sem a lista, só o PDF usado como fonte conta como conhecido.
export function pdfsNovos(nomes, ano) {
  const fonte = () => { try { return decodeURIComponent(new URL(ano.fonte).pathname); } catch { return ''; } };
  const conhecidos = new Set(Array.isArray(ano.arquivos) ? ano.arquivos : [fonte()]);
  return nomes.filter((n) => !conhecidos.has(n));
}
