import { agruparLinhas, textoDe } from './linhas.js';
import { dividirNomes } from './nomes.js';
import { ocultarDocumentos } from '../util/texto.js';

const COL = { rotulo: [0, 100], ementa: [100, 250], autor: [250, 315], solucao: [575, 750] };
const naColuna = (i, [a, b]) => i.x >= a && i.x < b;
const CABECALHO = /^(n[º°o]\.?\s*da|propositura)$/i;
const INICIO = /^(projeto|veto|emenda|substitutivo|proposta|mo[cç][aã]o|requerimento)/i;
const DATA = /^(\d{2})\.(\d{2})\.(\d{4})\s*[–-]?\s*(.*)$/;
const RESULTADO = /(aprovad|rejeitad|retirad|arquivad|adiad|prejudicad|mantid|derrubad)/i;
const ROTULO_LISTA = /\b(contra|contr[aá]ri[oa]s?[^:]*?|ausentes?)\s*:/gi;
// "Ausente Graziela" (sem dois-pontos): só quando logo depois vem um nome (palavra com maiúscula).
const AUSENTE_SEM_DOIS_PONTOS = /\b([Aa]usentes?|AUSENTES?)\s+(?=\p{Lu})/gu;
// Rótulo completo termina no número/ano: "nº 14/2026", "PL 103/25", "(PL nº 13/2026)".
const FIM_NUMERO = /\d+\/(\d{4}|\d{2})\)?\s*$/;
const MESMO_PARAGRAFO = 11.3; // no PDF, linhas do mesmo parágrafo ficam a até 11,1 de distância
const FOLGA = 3; // linha a até 3 do rótulo conta como a mesma linha do rótulo

// Linha de continuação de lista só vale se todo pedaço parece um nome.
function soNomes(t) {
  const nomes = dividirNomes(t);
  return nomes.length > 0 && nomes.every((n) => n.split(/\s+/).length <= 3 && !/\d/.test(n) && !RESULTADO.test(n));
}

function marcasDeLista(t) {
  return [...t.matchAll(ROTULO_LISTA), ...t.matchAll(AUSENTE_SEM_DOIS_PONTOS)].sort((a, b) => a.index - b.index);
}

// Altura que separa dois blocos seguidos da página. No PDF o texto de cada coluna pode estar
// centralizado na célula, então o texto do bloco de baixo pode começar acima do rótulo dele.
// O corte fica entre a base do rótulo de cima (acima; Infinity = topo da página) e o topo do
// rótulo de baixo (abaixo), num ponto que não parta nada:
// - a primeira linha da "Solução Final" abaixo do corte é uma data (cada célula começa por ela);
// - na ementa e no autor, as linhas logo acima e logo abaixo do corte não são do mesmo parágrafo.
// Entre os cortes possíveis, vale o mais baixo (o mais perto da regra antiga: o bloco começa no
// rótulo). Sem corte possível, fica a regra antiga.
function cortar(cols, acima, abaixo) {
  const ys = [...new Set([...cols.ementa, ...cols.autor, ...cols.solucao].map((l) => l.y))]
    .filter((y) => y > abaixo + FOLGA && y < acima - FOLGA)
    .sort((a, b) => b - a);
  const valido = (c) => {
    const sol = cols.solucao.find((l) => l.y < c);
    if (sol && !DATA.test(textoDe(sol.itens))) return false;
    return [cols.ementa, cols.autor].every((ls) => {
      const k = ls.findIndex((l) => l.y < c);
      if (k <= 0) return true;
      // Mesmo parágrafo: distância de linha normal e não maior que a das linhas vizinhas
      // (o espaçamento muda de uma célula para outra: 9,7 a 11,1).
      const gap = ls[k - 1].y - ls[k].y;
      const vizinhas = Math.min(k > 1 ? ls[k - 2].y - ls[k - 1].y : Infinity, k + 1 < ls.length ? ls[k].y - ls[k + 1].y : Infinity);
      return gap > MESMO_PARAGRAFO || gap > vizinhas + 0.3;
    });
  };
  for (let i = ys.length; i >= 0; i--) {
    const c = i === ys.length ? abaixo + FOLGA : i === 0 ? acima - FOLGA : (ys[i - 1] + ys[i]) / 2;
    if (valido(c)) return c;
  }
  return abaixo + FOLGA;
}

export function lerVotacoes(paginas) {
  const blocos = [];
  const eventos = [];
  let ev = null;

  // 1) Rótulos: cada bloco guarda a altura das suas linhas de rótulo em cada página.
  paginas.forEach((itens, p) => {
    let anteriorY = null;
    for (const l of agruparLinhas(itens.filter((i) => naColuna(i, COL.rotulo)))) {
      const t = textoDe(l.itens);
      if (CABECALHO.test(t)) continue;
      const atual = blocos[blocos.length - 1];
      const gap = anteriorY === null ? Infinity : anteriorY - l.y;
      const fechado = atual && FIM_NUMERO.test(atual.rotulo.replace(/\s+\//g, '/'));
      const novo = anteriorY === null ? !atual || fechado : gap > 25 || (INICIO.test(t) && fechado);
      if (INICIO.test(t) && (novo || !atual)) blocos.push({ pagina: p, alturas: new Map([[p, [l.y]]]), rotulo: t, ementa: '', autor: '', eventos: [] });
      else if (atual) {
        atual.rotulo += ` ${t}`;
        if (!atual.alturas.has(p)) atual.alturas.set(p, []);
        atual.alturas.get(p).push(l.y);
      }
      anteriorY = l.y;
    }
  });

  // 2) Demais colunas, página a página. Antes do primeiro corte da página vale o último bloco
  // da página anterior (célula partida entre páginas); na 1ª página, é cabeçalho e fica de fora.
  let anterior = null;
  paginas.forEach((itens, p) => {
    const cols = {
      ementa: agruparLinhas(itens.filter((i) => naColuna(i, COL.ementa))),
      autor: agruparLinhas(itens.filter((i) => naColuna(i, COL.autor))),
      solucao: agruparLinhas(itens.filter((i) => naColuna(i, COL.solucao))),
    };
    const daPagina = blocos.filter((b) => b.pagina === p);
    const cortes = daPagina.map((b, k) => {
      const acima = k === 0 ? Infinity : daPagina[k - 1].alturas.get(p).at(-1);
      return cortar(cols, acima, b.alturas.get(p)[0]);
    });
    const dono = (y) => {
      let b = anterior;
      for (let k = 0; k < cortes.length && y <= cortes[k]; k++) b = daPagina[k];
      return b;
    };

    for (const campo of ['ementa', 'autor']) {
      for (const l of cols[campo]) {
        const b = dono(l.y);
        if (b) b[campo] = `${b[campo]} ${textoDe(l.itens)}`.trim();
      }
    }

    for (const l of cols.solucao) {
      const t = textoDe(l.itens);
      const d = t.match(DATA);
      if (d) {
        ev = { data: `${d[3]}-${d[2]}-${d[1]}`, turno: d[4].replace(/^[–-]\s*/, '').trim(), resultado: '', contra: [], ausentes: [], bloco: dono(l.y), lista: null, temResultado: false };
        eventos.push(ev);
        continue;
      }
      if (!ev) continue;

      const texto = (txt) => {
        txt = txt.trim();
        if (!txt) return;
        if (RESULTADO.test(txt)) {
          if (ev.temResultado) {
            ev = { data: ev.data, turno: ev.turno, resultado: txt, contra: [], ausentes: [], bloco: dono(l.y), lista: null, temResultado: true };
            eventos.push(ev);
          } else {
            ev.resultado = txt;
            ev.temResultado = true;
            ev.bloco = dono(l.y);
          }
        } else if (ev.temResultado) ev.resultado = `${ev.resultado} ${txt}`;
      };

      const marcas = marcasDeLista(t);
      if (!marcas.length) {
        if (ev.lista && soNomes(t)) ev[ev.lista].push(...dividirNomes(t));
        else {
          ev.lista = null;
          texto(t);
        }
        continue;
      }
      ev.lista = null;
      texto(t.slice(0, marcas[0].index));
      marcas.forEach((m, k) => {
        ev.lista = /^aus/i.test(m[1]) ? 'ausentes' : 'contra';
        const fim = k + 1 < marcas.length ? marcas[k + 1].index : t.length;
        ev[ev.lista].push(...dividirNomes(t.slice(m.index + m[0].length, fim)));
      });
    }
    if (daPagina.length) anterior = daPagina[daPagina.length - 1];
  });

  for (const e of eventos) {
    if (!e.resultado && !e.contra.length && !e.ausentes.length) continue;
    if (e.bloco) e.bloco.eventos.push({ data: e.data, turno: e.turno, resultado: e.resultado, contra: e.contra, ausentes: e.ausentes });
  }
  return blocos.map(({ rotulo, ementa, autor, eventos }) => ({
    rotulo: rotulo.replace(/\s+\//g, '/').replace(/\s+/g, ' ').trim(),
    ementa: ocultarDocumentos(ementa),
    autor,
    eventos,
  }));
}
