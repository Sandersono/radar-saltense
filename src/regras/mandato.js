// Propostas de um mandato anterior na Câmara, lidas do portal de proposituras (hoje: o do vice-prefeito, 2021 a 2024).
import { classificar } from './classificar.js';
import { normalizar } from '../util/texto.js';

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
