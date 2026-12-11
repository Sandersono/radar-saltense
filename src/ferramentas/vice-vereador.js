// Mandato de vereador do vice-prefeito (2021 a 2024), lido do portal de proposituras da Câmara.
// Uso: node src/ferramentas/vice-vereador.js  (grava data/referencia/vice-vereador.json)
// A cópia bruta dos quatro anos fica em data/bruto/proposituras-<ano>.json (fora do repositório) e é reaproveitada;
// para ler de novo no portal, apague esses arquivos antes de rodar.
import { writeFile } from 'node:fs/promises';
import { APEX } from '../config.js';
import { coletarProposituras } from '../coleta/proposituras.js';
import { lerCard } from '../regras/apex.js';
import { assina, resumirMandato } from '../regras/mandato.js';
import { ocultarDocumentos } from '../util/texto.js';

const ANOS = [2021, 2022, 2023, 2024];
// Como o portal escreve o nome nas fichas desse período (conferido em 11/12/2026).
// "Fabio" sozinho entra porque a legislatura de 2021 a 2024 só tem um vereador com esse nome (eleitos e suplentes
// de 2020 no TSE que aparecem como autores); assim o número bate com o da página do mandato (mandato-2021-2024.html).
const GRAFIAS = ['Fabio Jorge Rodrigues', 'Fabio Jorge', 'Fabio'];
// Assinatura que não identifica a pessoa: fica de fora da conta e a página avisa quantas são. Hoje, nenhuma.
const AMBIGUAS = [];
const SAIDA = 'data/referencia/vice-vereador.json';

const porAno = await coletarProposituras(ANOS, new Date().getFullYear());
const vistos = new Set();
const props = [];
for (const ano of ANOS) {
  for (const c of porAno[ano] || []) {
    if (vistos.has(String(c.id))) continue;
    vistos.add(String(c.id));
    const p = lerCard(c);
    if (p.data >= `${ANOS[0]}-01-01` && p.data <= `${ANOS[ANOS.length - 1]}-12-31`) props.push({ ...p, solucao: ocultarDocumentos(p.solucao) });
  }
}

const resumo = resumirMandato(props, GRAFIAS);
if (!resumo.total) throw new Error('Nenhuma proposta com as grafias esperadas: confira GRAFIAS antes de gravar.');
const foraPorGrafia = props.filter((p) => !assina(p, GRAFIAS) && assina(p, AMBIGUAS)).length;

const saida = {
  fonte: `${APEX}?p=742:92`,
  coletadoEm: new Date().toISOString(),
  periodo: { inicio: ANOS[0], fim: ANOS[ANOS.length - 1] },
  grafias: GRAFIAS,
  foraPorGrafia,
  ...resumo,
};
await writeFile(SAIDA, `${JSON.stringify(saida, null, 2)}\n`);
console.log(`${props.length} propostas lidas de ${ANOS[0]} a ${ANOS[ANOS.length - 1]}; ${resumo.total} do vice (${JSON.stringify(resumo.porGrupo)}), ${resumo.emCoautoria} com outros autores, ${foraPorGrafia} fora por grafia; ${resumo.leis.length} propostas de lei.`);
console.log(JSON.stringify(resumo.porAno));
