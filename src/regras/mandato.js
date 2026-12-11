// Propostas de um mandato anterior na Câmara, lidas do portal de proposituras (hoje: o do vice-prefeito, 2021 a 2024).
import { classificar } from './classificar.js';
import { criarCasador } from './nomes.js';
import { normalizar } from '../util/texto.js';

const dois = (n) => String(n).padStart(2, '0');
const contar = (mapa, chave) => mapa.set(chave, (mapa.get(chave) || 0) + 1);
const ordenado = (mapa) => [...mapa].sort((a, b) => b[1] - a[1]).map(([nome, n]) => ({ nome, n }));

// Presença de uma legislatura encerrada, só com as marcas P, A e AJ dos PDFs oficiais.
// arquivos: [{ ano, arquivo, sessoes: ['dd/mm'], linhas: [{ nome, marcas }] }] (lerPresenca, página a página).
// Célula sem marca (licença, suplência, cargo ainda não assumido) não conta para ninguém: dado ausente não é falta.
export function resumirPresencas(arquivos, casar) {
  const porVereador = {};
  const semDono = new Map();
  const dono = new Map(); // a mesma data vinda de outro arquivo é ignorada
  const datas = [];
  let sessoes = 0;
  for (const arq of arquivos) {
    arq.sessoes.forEach((dm, k) => {
      const [d, m] = dm.split('/').map(Number);
      if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12)) return;
      const data = `${arq.ano}-${dois(m)}-${dois(d)}`;
      if (dono.has(data) && dono.get(data) !== arq.arquivo) return;
      if (arq.linhas.every((l) => !l.marcas[k])) return;
      dono.set(data, arq.arquivo);
      datas.push(data);
      sessoes += 1;
      for (const l of arq.linhas) {
        const marca = l.marcas[k];
        if (!marca) continue;
        const nome = l.nome.replace(/[*–]/g, ' ').replace(/\s+/g, ' ').trim(); // marcas de nota de rodapé do PDF
        const id = casar(nome);
        if (!id) { contar(semDono, nome); continue; }
        const p = porVereador[id] ??= { P: 0, A: 0, AJ: 0, total: 0 };
        p[marca] += 1;
        p.total += 1;
      }
    });
  }
  datas.sort();
  return { sessoes, dias: new Set(datas).size, primeira: datas[0] || null, ultima: datas[datas.length - 1] || null, porVereador, semDono: ordenado(semDono) };
}

// Autor que não é uma pessoa: fica fora da lista de assinaturas sem dono.
const INSTITUCIONAL = /^(prefeitura|camara|mesa|comissao|todos os vereadores|outros|demais|decoro)/;

// Propostas de uma legislatura encerrada, por vereador, com a mesma regra de nomes da legislatura atual.
// pessoas: [{ id, nome, apelido }] (eleitos e suplentes que aparecem como autores); outrosNomes: grafias conferidas à mão.
export function resumirLegislatura(props, pessoas, outrosNomes = {}) {
  const casar = criarCasador(pessoas, outrosNomes);
  const zero = () => Object.fromEntries(PUBLICOS.map((g) => [g, 0]));
  const porVereador = Object.fromEntries(pessoas.map((p) => [p.id, { total: 0, ...zero(), emCoautoria: 0, primeira: null, ultima: null }]));
  const porGrupo = zero();
  const porAno = {};
  const semDono = new Map();
  let total = 0;
  let executivo = 0;
  for (const p of props) {
    if (!p.data) continue;
    const grupo = classificar(p.categoria, p.ementa);
    if (!PUBLICOS.includes(grupo)) continue;
    const autores = p.autores || [];
    if (autores.some((a) => /^prefeitura/.test(normalizar(a).trim()))) executivo += 1;
    for (const a of autores) if (!casar(a) && !INSTITUCIONAL.test(normalizar(a).trim())) semDono.set(a, (semDono.get(a) || 0) + 1);
    const ids = [...new Set(autores.map(casar).filter(Boolean))];
    if (!ids.length) continue;
    const ano = p.data.slice(0, 4);
    if (!porAno[ano]) porAno[ano] = { total: 0, ...zero() };
    total += 1;
    porGrupo[grupo] += 1;
    porAno[ano][grupo] += 1;
    porAno[ano].total += 1;
    for (const id of ids) {
      const v = porVereador[id];
      v.total += 1;
      v[grupo] += 1;
      if (autores.length > 1) v.emCoautoria += 1;
      if (!v.primeira || p.data < v.primeira) v.primeira = p.data;
      if (!v.ultima || p.data > v.ultima) v.ultima = p.data;
    }
  }
  return { total, porGrupo, porAno, porVereador, executivo, semDono: [...semDono].sort((a, b) => b[1] - a[1]).map(([nome, n]) => ({ nome, n })) };
}

const PUBLICOS = ['melhoria', 'cobranca', 'homenagem', 'lei', 'outros'];

// A proposta traz alguma das grafias entre os autores? Compara o nome inteiro, sem acento nem maiúsculas:
// "Fabio" sozinho não casa com "Fabio Jorge".
export function assina(p, grafias) {
  const aceitas = new Set(grafias.map((g) => normalizar(g).trim()));
  return (p.autores || []).some((a) => aceitas.has(normalizar(a).trim()));
}

// props: saída de lerCard (id, categoria, numero, autores, data, ementa, solucao). Proposta sem data fica de fora.
export function resumirMandato(props, grafias) {
  const dele = props.filter((p) => p.data && assina(p, grafias))
    .map((p) => ({ ...p, grupo: classificar(p.categoria, p.ementa) }))
    .filter((p) => PUBLICOS.includes(p.grupo));
  const zero = () => Object.fromEntries(PUBLICOS.map((g) => [g, 0]));
  const porGrupo = zero();
  const porAno = {};
  for (const p of dele) {
    const ano = p.data.slice(0, 4);
    if (!porAno[ano]) porAno[ano] = { total: 0, ...zero() };
    porGrupo[p.grupo] += 1;
    porAno[ano][p.grupo] += 1;
    porAno[ano].total += 1;
  }
  const datas = dele.map((p) => p.data).sort();
  return {
    total: dele.length,
    porGrupo,
    porAno,
    emCoautoria: dele.filter((p) => p.autores.length > 1).length,
    primeira: datas[0] || null,
    ultima: datas[datas.length - 1] || null,
    leis: dele.filter((p) => p.grupo === 'lei')
      .sort((a, b) => b.data.localeCompare(a.data) || Number(b.numero) - Number(a.numero))
      // Em algumas fichas o portal repete a solução dentro da ementa ("... SOLUÇÃO: ..."): fica só no campo próprio.
      .map((p) => ({ id: p.id, categoria: p.categoria, numero: p.numero, data: p.data, ementa: String(p.ementa || '').replace(/\s*SOLUÇÃO(\s+FINAL)?\s*:[\s\S]*$/, '').trim(), solucao: p.solucao || '', autores: p.autores.length })),
  };
}
