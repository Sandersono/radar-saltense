# Votações explicadas — plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhamento.

**Objetivo:** cada votação da Câmara de Salto com explicação em português simples, resultado e quem votou a favor, contra ou faltou, numa lista filtrável e numa página por projeto.

**Arquitetura:** regras puras novas em `src/regras/votos.js` (tipo, chave, slug e votos de cada evento) e `src/regras/explicacoes.js` (arquivo curado de explicações). Páginas em `src/site/votacoes.js` (lista + página do projeto), ligadas no gerador (`src/gerar-site.js`). Dois arquivos curados em `data/referencia/`: `votacoes-explicadas.json` e `camara-mesa.json`.

**Tecnologia:** Node 22, ES modules, HTML por template strings, checagens com `node:assert` em `check/` (sem framework de teste).

**Especificação:** `docs/superpowers/specs/2026-12-01-votacoes-explicadas-design.md`.

## Regras globais

- Tudo em português do Brasil. Nunca CPF nem RG. Vereadores aparecem pelo nome (agentes públicos).
- Fato, não opinião: explicação sem adjetivo de valor ("importante", "polêmico", "excelente", "brilhante", "absurdo", "vergonhoso").
- "A favor" só na situação completa (plenário com presença registrada no dia). Comissão: "Votação na comissão: só os membros da comissão votam. O documento oficial lista apenas quem votou contra e quem faltou." Sem presença: "Não houve registro de presença publicado para esta sessão; por isso não dá para acompanhar o voto de todos os envolvidos."
- Peça que falha não derruba o robô: arquivo curado ausente ou ilegível vira aviso (`avisar`) e a página sai com o texto oficial.
- Checagens pequenas em `check/`, rodadas com `node`; incluir o arquivo novo no script `checar` do `package.json`.
- Antes de publicar: revisor, navegador e `npm run checar` (regra do projeto). Publicar só com o ok do usuário.

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `data/referencia/camara-mesa.json` (novo) | Regra do Regimento sobre o voto do presidente e quem presidiu a Câmara em cada período |
| `data/referencia/votacoes-explicadas.json` (novo) | Explicação curada de cada projeto (resumo, tema, data da conferência) |
| `src/regras/votos.js` (novo) | `tipoProjeto`, `chaveProjeto`, `slugsDosProjetos`, `marcasDoDia`, `presidenteEm`, `votosDoEvento` |
| `src/regras/explicacoes.js` (novo) | `TEMAS`, `validarExplicacoes`, `explicacaoDe`, `semExplicacao` |
| `src/site/votacoes.js` (reescrito) | `paginaVotacoes(d, ctx)` e `paginaVotacao(pj, d, ctx)` |
| `src/gerar-site.js` | Lê os arquivos curados, gera `votacao/<slug>.html`, avisa o que falta |
| `src/site/vereador.js` | Itens de votação ligam para a página do projeto; aviso novo |
| `src/site/fontes.js` | Regra do "a favor" explicada |
| `src/vistoria.js` | Página `votacao/*` vazia ou sem título bloqueia |
| `site/busca.js`, `site/estilo.css` | Filtro por tipo e busca na lista; estilos dos votos |
| `check/votos.mjs` (novo), `check/vistoria.mjs` | Checagens |
| `OPERACAO.md` | Arquivos curados novos e o passo na revisão semanal |

---

### Tarefa 1: Regimento e presidentes da Câmara

**Arquivos:**
- Criar: `data/referencia/camara-mesa.json`

**Interfaces:**
- Produz: o formato abaixo, lido por `presidenteEm(mesa, data)` (Tarefa 2).

- [ ] **Passo 1: achar o Regimento Interno da Câmara de Salto**

No site oficial (https://www.camarasalto.sp.gov.br, seção de legislação ou Regimento Interno), localizar o artigo sobre o voto do presidente (procurar "Presidente", "voto de qualidade", "desempate", "quórum"). Guardar URL do PDF, número do artigo e o trecho literal (curto).

- [ ] **Passo 2: achar quem presidiu a Câmara em cada período desde 01/01/2025**

Na página da Mesa Diretora do site da Câmara (ou ato de posse/eleição da Mesa). Ligar o nome ao `id` do vereador em `data/processado/dados.json` (`vereadores[].id`).

- [ ] **Passo 3: gravar o arquivo**

```json
{
  "_leia": "Regra do Regimento Interno sobre o voto do presidente e quem presidiu a Câmara em cada período. Usado em src/regras/votos.js (presidenteEm). Conferir a cada nova Mesa (janeiro dos anos ímpares).",
  "regimento": { "url": "<URL do PDF oficial>", "artigo": "<art. N>", "trecho": "<trecho literal curto>", "conferidoEm": "2026-12-01" },
  "presidenteVotaSoEmEmpate": true,
  "presidentes": [
    { "id": "<id do vereador>", "de": "2025-01-01", "ate": "2026-12-31", "fonte": "<URL oficial>" }
  ]
}
```

Se o Regimento não restringir o voto do presidente, gravar `"presidenteVotaSoEmEmpate": false` (o presidente conta como os demais). Se não achar o Regimento, parar e avisar o usuário (não inventar).

- [ ] **Passo 4: commit**

```bash
git add data/referencia/camara-mesa.json
git commit -m "dados: regra do voto do presidente e Mesa da Câmara (referência curada)"
```

---

### Tarefa 2: Regras dos votos (`src/regras/votos.js`)

**Arquivos:**
- Criar: `src/regras/votos.js`
- Criar: `check/votos.mjs`
- Modificar: `package.json` (script `checar`: acrescentar `&& node check/votos.mjs` antes de `check/vistoria.mjs`)

**Interfaces:**
- Consome: `normalizar`, `slug` de `src/util/texto.js`; formato de `camara-mesa.json` (Tarefa 1); evento `{ data, turno, resultado, contra[], ausentes[], url }`; `presenca[id].sessoes[] = { data, marca }`.
- Produz:
  - `TIPOS: Record<string, { grupo: 'lei'|'veto'|'mocao'|'emenda'|'outros', nome: string, oQueE: string }>`
  - `GRUPOS_VOTACAO: Record<grupo, string>` (rótulos dos filtros)
  - `tipoProjeto(rotulo: string): keyof TIPOS`
  - `chaveProjeto(rotulo: string): string`
  - `slugsDosProjetos(projetos): Map<rotulo, slug>`
  - `marcasDoDia(presenca, data): Map<id, 'P'|'A'|'AJ'>`
  - `presidenteEm(mesa, data): string|null`
  - `votosDoEvento(evento, presenca, mesa): { situacao: 'completa'|'comissao'|'sem-presenca', aFavor: string[], contra: string[], ausentes: string[], faltaramSessao: string[], presidiu: string|null, unanimidade: boolean }`

- [ ] **Passo 1: escrever a checagem (falha antes de existir o módulo)**

`check/votos.mjs`:

```js
import assert from 'node:assert/strict';
import { tipoProjeto, chaveProjeto, slugsDosProjetos, marcasDoDia, presidenteEm, votosDoEvento, TIPOS } from '../src/regras/votos.js';

// Tipo pelo rótulo oficial
assert.equal(tipoProjeto('Veto Parcial ao Autógrafo nº 12/2025'), 'veto');
assert.equal(tipoProjeto('Moção de Congratulações nº 3/2026'), 'mocao');
assert.equal(tipoProjeto('Emenda Modificativa nº 01 ao Projeto de Lei nº 84/2025'), 'emenda');
assert.equal(tipoProjeto('Projeto de Emenda à Lei Orgânica nº 01/2025'), 'organica');
assert.equal(tipoProjeto('Projeto de Lei Complementar nº 2/2026'), 'complementar');
assert.equal(tipoProjeto('Projeto de Lei nº 50/2026'), 'lei');
assert.equal(tipoProjeto('Projeto de decreto Legislativo nº 11/2025'), 'decreto');
assert.equal(tipoProjeto('Projeto de Resolução nº 03/2025'), 'resolucao');
assert.equal(tipoProjeto('Algo novo'), 'outros');
assert.equal(TIPOS.organica.grupo, 'lei');

// Chave estável (sem acento, minúscula, espaços únicos)
assert.equal(chaveProjeto('  Moção  nº 11/2026 '), 'mocao nº 11/2026');

// Slug: curto, único e estável pela data da primeira votação
const s = slugsDosProjetos([
  { rotulo: 'Projeto de Lei nº 5/2025', eventos: [{ data: '2025-03-01' }] },
  { rotulo: 'Projeto de Lei n º 5/2025', eventos: [{ data: '2025-02-01' }] },
  { rotulo: 'X'.repeat(200), eventos: [{ data: '2025-01-01' }] },
]);
assert.equal(s.get('Projeto de Lei n º 5/2025'), 'projeto-de-lei-n-5-2025');
assert.equal(s.get('Projeto de Lei nº 5/2025'), 'projeto-de-lei-n-5-2025-2');
assert.ok(s.get('X'.repeat(200)).length <= 80);

// Presença do dia
const presenca = {
  ana: { sessoes: [{ data: '2026-05-05', marca: 'P' }] },
  bia: { sessoes: [{ data: '2026-05-05', marca: 'P' }] },
  caio: { sessoes: [{ data: '2026-05-05', marca: 'A' }] },
  davi: { sessoes: [{ data: '2026-05-05', marca: 'P' }] },
  eva: { sessoes: [{ data: '2026-05-05', marca: '' }] },
};
assert.deepEqual([...marcasDoDia(presenca, '2026-05-05')], [['ana', 'P'], ['bia', 'P'], ['caio', 'A'], ['davi', 'P']]);

// Presidente: só quando o Regimento restringe o voto
const mesa = { presidenteVotaSoEmEmpate: true, presidentes: [{ id: 'davi', de: '2025-01-01', ate: '2026-12-31' }] };
assert.equal(presidenteEm(mesa, '2026-05-05'), 'davi');
assert.equal(presidenteEm({ ...mesa, presidenteVotaSoEmEmpate: false }, '2026-05-05'), null);
assert.equal(presidenteEm(mesa, '2027-01-02'), null);

// Situação completa: a favor = presentes − contra − ausentes − presidente
const ev = { data: '2026-05-05', resultado: 'Projeto aprovado', contra: ['bia'], ausentes: [] };
const v = votosDoEvento(ev, presenca, mesa);
assert.equal(v.situacao, 'completa');
assert.deepEqual(v.aFavor, ['ana']);
assert.deepEqual(v.contra, ['bia']);
assert.deepEqual(v.faltaramSessao, ['caio']);
assert.equal(v.presidiu, 'davi');
// Presidente que votou contra (empate) não aparece como "presidiu"
assert.equal(votosDoEvento({ ...ev, contra: ['davi'] }, presenca, mesa).presidiu, null);
// Unanimidade
assert.equal(votosDoEvento({ ...ev, contra: [], resultado: 'Aprovado por unanimidade de votos' }, presenca, mesa).unanimidade, true);
// Comissão: sem dedução
const c = votosDoEvento({ ...ev, resultado: 'Aprovado na Comissão de Constituição' }, presenca, mesa);
assert.equal(c.situacao, 'comissao');
assert.deepEqual(c.aFavor, []);
// Dia sem presença registrada: sem dedução
const sp = votosDoEvento({ ...ev, data: '2026-05-06' }, presenca, mesa);
assert.equal(sp.situacao, 'sem-presenca');
assert.deepEqual(sp.aFavor, []);
// Sem arquivo da Mesa: presidente conta como os demais
assert.deepEqual(votosDoEvento(ev, presenca, null).aFavor, ['ana', 'davi']);

console.log('ok: votos');
```

- [ ] **Passo 2: rodar e ver falhar**

Rodar: `node check/votos.mjs`
Esperado: erro `Cannot find module ... src/regras/votos.js`.

- [ ] **Passo 3: implementar `src/regras/votos.js`**

```js
// Votações explicadas (spec 2026-12-01): tipo do projeto, chave/slug estáveis e quem votou como em cada evento.
// O PDF oficial só lista contra e ausentes; "a favor" é deduzido só em plenário com presença registrada no dia.
import { normalizar, slug } from '../util/texto.js';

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
  if (/^mocao/.test(r)) return 'mocao';
  if (/^(projeto de )?emenda a lei organica/.test(r)) return 'organica';
  if (/^(sub)?emenda/.test(r)) return 'emenda';
  if (/^projeto de lei complementar/.test(r)) return 'complementar';
  if (/^projeto de lei\b/.test(r)) return 'lei';
  if (/^projeto de decreto legislativo/.test(r)) return 'decreto';
  if (/^projeto de resolucao/.test(r)) return 'resolucao';
  return 'outros';
}

export const chaveProjeto = (rotulo) => normalizar(rotulo);

// Slug de até 80 caracteres; repetido ganha -2, -3... na ordem da primeira votação (estável com o tempo).
export function slugsDosProjetos(projetos) {
  const primeira = (p) => (p.eventos || []).map((e) => e.data).filter(Boolean).sort()[0] || '9999';
  const ordem = [...projetos].sort((a, b) => primeira(a).localeCompare(primeira(b)) || a.rotulo.localeCompare(b.rotulo));
  const usados = new Map();
  const saida = new Map();
  for (const p of ordem) {
    const base = slug(p.rotulo).slice(0, 80).replace(/-+$/, '') || 'votacao';
    const n = (usados.get(base) || 0) + 1;
    usados.set(base, n);
    saida.set(p.rotulo, n === 1 ? base : `${base}-${n}`);
  }
  return saida;
}

export function marcasDoDia(presenca, data) {
  const m = new Map();
  for (const [id, p] of Object.entries(presenca || {})) {
    const s = (p.sessoes || []).find((x) => x.data === data && x.marca);
    if (s) m.set(id, s.marca);
  }
  return m;
}

export function presidenteEm(mesa, data) {
  if (!mesa || !mesa.presidenteVotaSoEmEmpate) return null;
  const p = (mesa.presidentes || []).find((x) => x.de <= data && data <= x.ate);
  return p ? p.id : null;
}

export function votosDoEvento(e, presenca, mesa) {
  const contra = e.contra || [];
  const ausentes = e.ausentes || [];
  const unanimidade = /unanim/i.test(e.resultado || '');
  const base = { aFavor: [], contra, ausentes, faltaramSessao: [], presidiu: null, unanimidade };
  if (/comiss/i.test(e.resultado || '')) return { situacao: 'comissao', ...base };
  const marcas = marcasDoDia(presenca, e.data);
  if (!marcas.size) return { situacao: 'sem-presenca', ...base };
  const fora = new Set([...contra, ...ausentes]);
  const presidente = presidenteEm(mesa, e.data);
  const presidiu = presidente && marcas.get(presidente) === 'P' && !fora.has(presidente) ? presidente : null;
  const aFavor = [...marcas].filter(([id, m]) => m === 'P' && !fora.has(id) && id !== presidiu).map(([id]) => id);
  const faltaramSessao = [...marcas].filter(([id, m]) => m !== 'P' && !fora.has(id)).map(([id]) => id);
  return { situacao: 'completa', ...base, aFavor, faltaramSessao, presidiu };
}
```

- [ ] **Passo 4: rodar e ver passar**

Rodar: `node check/votos.mjs`
Esperado: `ok: votos`.

- [ ] **Passo 5: acrescentar ao `checar` e commit**

No `package.json`, no script `checar`, inserir ` && node check/votos.mjs` logo antes de ` && node check/vistoria.mjs`.

```bash
git add src/regras/votos.js check/votos.mjs package.json
git commit -m "feat: regras das votações explicadas (tipo, slug e votos de cada evento)"
```

---

### Tarefa 3: Explicações curadas (`src/regras/explicacoes.js` + arquivo)

**Arquivos:**
- Criar: `src/regras/explicacoes.js`
- Criar: `data/referencia/votacoes-explicadas.json`
- Modificar: `check/votos.mjs` (assertivas no fim, antes do `console.log`)

**Interfaces:**
- Consome: `chaveProjeto` (Tarefa 2).
- Produz:
  - `TEMAS: Record<string, string>`
  - `validarExplicacoes(arq): string[]` (erros)
  - `explicacaoDe(arq, rotulo): { resumo, tema, conferidoEm } | null`
  - `semExplicacao(arq, projetos): string[]` (rótulos)

- [ ] **Passo 1: assertivas (falham antes do módulo)**

Acrescentar em `check/votos.mjs`, antes de `console.log('ok: votos');`:

```js
const { TEMAS, validarExplicacoes, explicacaoDe, semExplicacao } = await import('../src/regras/explicacoes.js');
const arq = { projetos: { 'mocao nº 11/2026': { resumo: 'A Câmara parabeniza o atleta Leandro Dias pelo desempenho no kickboxing.', tema: 'homenagem', conferidoEm: '2026-12-01' } } };
assert.deepEqual(validarExplicacoes(arq), []);
assert.equal(explicacaoDe(arq, 'Moção nº 11/2026').tema, 'homenagem');
assert.equal(explicacaoDe(arq, 'Moção nº 12/2026'), null);
assert.deepEqual(semExplicacao(arq, [{ rotulo: 'Moção nº 11/2026' }, { rotulo: 'Moção nº 12/2026' }]), ['Moção nº 12/2026']);
assert.ok(TEMAS.saude);
const ruim = { projetos: { a: { resumo: 'Projeto importante.', tema: 'xyz', conferidoEm: 'ontem' }, b: { resumo: '', tema: 'saude', conferidoEm: '2026-12-01' } } };
assert.equal(validarExplicacoes(ruim).length, 4); // adjetivo, tema, data, resumo vazio
assert.deepEqual(validarExplicacoes(null), []);
```

- [ ] **Passo 2: rodar e ver falhar**

Rodar: `node check/votos.mjs`
Esperado: erro `Cannot find module ... src/regras/explicacoes.js`.

- [ ] **Passo 3: implementar `src/regras/explicacoes.js`**

```js
// Explicação curada de cada projeto votado (data/referencia/votacoes-explicadas.json). Fato, não opinião.
import { chaveProjeto } from './votos.js';

export const TEMAS = {
  saude: 'Saúde', educacao: 'Educação', transito: 'Trânsito e mobilidade', obras: 'Obras e urbanismo',
  'meio-ambiente': 'Meio ambiente', seguranca: 'Segurança', assistencia: 'Assistência social',
  'cultura-esporte': 'Cultura, esporte e lazer', financas: 'Finanças e impostos', administracao: 'Administração e servidores',
  homenagem: 'Homenagem', outros: 'Outros',
};
const ADJETIVO = /\b(importante|polemic|polêmic|excelente|brilhante|absurd|vergonh)/i;
const MAX_RESUMO = 320;

export function validarExplicacoes(arq) {
  const erros = [];
  for (const [chave, x] of Object.entries((arq && arq.projetos) || {})) {
    if (!x || !String(x.resumo || '').trim()) { erros.push(`${chave}: resumo vazio.`); continue; }
    if (x.resumo.length > MAX_RESUMO) erros.push(`${chave}: resumo com mais de ${MAX_RESUMO} caracteres.`);
    if (ADJETIVO.test(x.resumo)) erros.push(`${chave}: resumo com adjetivo de valor.`);
    if (!TEMAS[x.tema]) erros.push(`${chave}: tema "${x.tema}" fora da lista.`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.conferidoEm || ''))) erros.push(`${chave}: conferidoEm deve ser AAAA-MM-DD.`);
  }
  return erros;
}

export const explicacaoDe = (arq, rotulo) => (arq && arq.projetos && arq.projetos[chaveProjeto(rotulo)]) || null;
export const semExplicacao = (arq, projetos) => projetos.filter((p) => !explicacaoDe(arq, p.rotulo)).map((p) => p.rotulo);
```

- [ ] **Passo 4: rodar e ver passar**

Rodar: `node check/votos.mjs` → `ok: votos`.

- [ ] **Passo 5: exportar a lista dos 304 projetos para escrever**

```bash
node -e "
import('./src/regras/votos.js').then(({ chaveProjeto, tipoProjeto }) => {
  const d = JSON.parse(require('fs').readFileSync('data/processado/dados.json', 'utf8'));
  const lista = d.votacoes.map((p) => ({ chave: chaveProjeto(p.rotulo), rotulo: p.rotulo, tipo: tipoProjeto(p.rotulo), ementa: p.ementa, autor: p.autor, url: p.url, resultados: p.eventos.map((e) => e.data + ' ' + e.resultado) }));
  require('fs').writeFileSync(process.env.SAIDA, JSON.stringify(lista, null, 1));
  console.log(lista.length);
})"
```
(com `SAIDA` apontando para um arquivo no scratchpad). Esperado: `304`.

- [ ] **Passo 6: escrever as explicações**

Dividir a lista em lotes de ~75 e escrever cada lote (pode ser em paralelo, um agente por lote), gerando `{ chave: { resumo, tema, conferidoEm: '2026-12-01' } }`. Regras de escrita (iguais para todos os lotes):
- 1 ou 2 frases, até 320 caracteres, a partir da ementa oficial; se a ementa for vaga ("Dispõe sobre alteração da Lei X"), abrir a ficha oficial (`url`) e ler o texto do projeto.
- Dizer o que muda para o morador, sem opinião e sem adjetivo de valor.
- Veto: "O prefeito vetou [parte/todo] do projeto que [o que o projeto fazia]. A Câmara decide se mantém ou derruba o veto."
- Emenda: o que a emenda muda e em qual projeto.
- Moção: quem é homenageado, apoiado ou repudiado, e por quê, como no texto oficial.
- Decreto legislativo de título/honraria: quem recebe e qual título.
- Tema: uma das chaves de `TEMAS`.
- Não inventar fato que não está na ementa nem no texto oficial.

- [ ] **Passo 7: juntar, validar e revisar**

Juntar os lotes em `data/referencia/votacoes-explicadas.json`:

```json
{
  "_leia": "Explicação em português simples de cada projeto votado na Câmara (chave = rótulo oficial normalizado, como em chaveProjeto). Escrita a partir da ementa e do texto oficial; sem opinião. Projetos novos: a revisão semanal escreve e abre PR para aprovação. Validação: src/regras/explicacoes.js.",
  "projetos": { "...": { "resumo": "...", "tema": "...", "conferidoEm": "2026-12-01" } }
}
```

Validar: `node -e "import('./src/regras/explicacoes.js').then(async (m) => { const a = JSON.parse(require('fs').readFileSync('data/referencia/votacoes-explicadas.json','utf8')); const d = JSON.parse(require('fs').readFileSync('data/processado/dados.json','utf8')); console.log(m.validarExplicacoes(a), m.semExplicacao(a, d.votacoes).length); })"` → `[] 0`.

Revisão independente (revisor com o arquivo e a lista de ementas, sem as conclusões de quem escreveu): fidelidade à ementa, neutralidade e clareza. Corrigir o que ele apontar.

- [ ] **Passo 8: commit**

```bash
git add src/regras/explicacoes.js check/votos.mjs data/referencia/votacoes-explicadas.json
git commit -m "feat: explicações em português simples dos projetos votados (referência curada)"
```

---

### Tarefa 4: Páginas (`src/site/votacoes.js`)

**Arquivos:**
- Modificar (reescrever): `src/site/votacoes.js`
- Modificar: `site/estilo.css` (fim do bloco `.votacao`, linha ~162)
- Modificar: `site/busca.js` (bloco novo depois do índice de bairros, linha ~197)

**Interfaces:**
- Consome: `TIPOS`, `GRUPOS_VOTACAO`, `tipoProjeto`, `votosDoEvento` (Tarefa 2); `explicacaoDe`, `TEMAS` (Tarefa 3); `layout`, `dataBR`, `seloFonte`, `aviso`, `numero`, `ENDERECO`, `ORGANIZACAO` de `./base.js`; `esc`, `normalizar` de `../util/texto.js`.
- Produz:
  - `paginaVotacoes(d, ctx = {})` → HTML de `votacoes.html`
  - `paginaVotacao(pj, d, ctx = {})` → HTML de `votacao/<slug>.html`
  - `ctx = { explicacoes, mesa, slugs: Map<rotulo, slug> }`
  - Texto fixo das situações: `FRASE_SITUACAO` (exportado, usado em `fontes.js`).

- [ ] **Passo 1: reescrever `src/site/votacoes.js`**

```js
import { esc, normalizar } from '../util/texto.js';
import { layout, dataBR, seloFonte, aviso, numero, ENDERECO, ORGANIZACAO } from './base.js';
import { TIPOS, GRUPOS_VOTACAO, tipoProjeto, votosDoEvento } from '../regras/votos.js';
import { explicacaoDe, TEMAS } from '../regras/explicacoes.js';

export const FRASE_SITUACAO = {
  comissao: 'Votação na comissão: só os membros da comissão votam. O documento oficial lista apenas quem votou contra e quem faltou.',
  'sem-presenca': 'Não houve registro de presença publicado para esta sessão; por isso não dá para acompanhar o voto de todos os envolvidos.',
};

const ultimo = (pj) => pj.eventos[pj.eventos.length - 1];
const contagem = (v) => [
  v.situacao === 'completa' ? `${v.aFavor.length} a favor` : '',
  v.contra.length ? `${v.contra.length} contra` : '',
  v.ausentes.length ? `${v.ausentes.length} ${v.ausentes.length === 1 ? 'ausente' : 'ausentes'}` : '',
].filter(Boolean).join(' · ');

function nomesDe(d, prefixo) {
  const nome = Object.fromEntries(d.vereadores.map((v) => [v.id, v.nome]));
  const ordem = new Map(d.vereadores.map((v, i) => [v.id, i]));
  return (ids) => [...ids].sort((a, b) => (ordem.get(a) ?? 99) - (ordem.get(b) ?? 99))
    .map((id) => `<a href="${prefixo}vereador/${esc(id)}.html">${esc(nome[id] || id)}</a>`).join(', ');
}

function blocoEvento(e, d, ctx, prefixo) {
  const v = votosDoEvento(e, d.presenca, ctx.mesa);
  const nomes = nomesDe(d, prefixo);
  const linha = (classe, rotulo, ids) => (ids.length ? `<p><span class="etiqueta etiqueta-${classe}">${rotulo}</span> ${nomes(ids)}</p>` : '');
  return `<li>
<p class="resultado"><span class="data">${dataBR(e.data)}</span> ${e.turno ? `${esc(e.turno)}: ` : ''}${esc(e.resultado)}${v.unanimidade ? ' <span class="etiqueta etiqueta-unanime">unanimidade</span>' : ''}</p>
${linha('favor', 'A favor', v.aFavor)}${linha('contra', 'Contra', v.contra)}${linha('ausentes', 'Ausentes na votação', v.ausentes)}${linha('ausentes', 'Faltaram à sessão', v.faltaramSessao)}
${v.presidiu ? `<p><span class="etiqueta etiqueta-presidiu">Presidiu a sessão</span> ${nomes([v.presidiu])} (pelo Regimento, só vota em empate)</p>` : ''}
${FRASE_SITUACAO[v.situacao] ? `<p class="nota">${esc(FRASE_SITUACAO[v.situacao])}</p>` : ''}
<p>${seloFonte(e.url, 'PDF oficial')}</p>
</li>`;
}

export function paginaVotacao(pj, d, ctx = {}) {
  const tipo = TIPOS[tipoProjeto(pj.rotulo)];
  const x = explicacaoDe(ctx.explicacoes, pj.rotulo);
  const caminho = `votacao/${ctx.slugs.get(pj.rotulo)}.html`;
  const titulo = x ? x.resumo.replace(/\.$/, '') : pj.rotulo;
  const corpo = `<h1>${esc(pj.rotulo)}</h1>
${x ? `<p class="explicacao">${esc(x.resumo)}</p><p class="partido">Tema: ${esc(TEMAS[x.tema] || 'Outros')}</p>` : aviso('Explicação em preparação. Abaixo, o texto oficial da Câmara.')}
<section class="secao cartao"><h2>${esc(tipo.nome)}: o que é</h2><p>${esc(tipo.oQueE)}</p></section>
<section class="secao cartao"><h2>Como foi a votação</h2><ul class="eventos">${pj.eventos.map((e) => blocoEvento(e, d, ctx, '../')).join('')}</ul></section>
<section class="secao cartao"><h2>Texto oficial</h2><p>${esc(pj.ementa)}</p><p class="partido">Autor: ${esc(pj.autor)}</p>${pj.url ? `<p>${seloFonte(pj.url, 'ficha na Câmara')}</p>` : ''}</section>
<p><a href="../votacoes.html">← Todas as votações</a> · <a href="../fontes.html#votacoes">Como contamos os votos</a></p>`;
  return layout({
    titulo: `${pj.rotulo}: ${titulo}`,
    descricao: `${x ? x.resumo : pj.ementa}`.slice(0, 155),
    caminho,
    prefixo: '../',
    trilha: [{ nome: 'Câmara', caminho: 'camara.html' }, { nome: 'Votações', caminho: 'votacoes.html' }, { nome: pj.rotulo, caminho }],
    jsonld: { '@context': 'https://schema.org', '@type': 'Article', headline: pj.rotulo, description: x ? x.resumo : pj.ementa, url: `${ENDERECO}${caminho}`, inLanguage: 'pt-BR', dateModified: ultimo(pj).data, about: { '@type': 'Legislation', name: pj.rotulo, legislationJurisdiction: 'Salto/SP' }, publisher: ORGANIZACAO },
    corpo,
    atualizadoEm: d.meta.atualizadoEm,
  });
}

export function paginaVotacoes(d, ctx = {}) {
  const ordenados = [...d.votacoes].sort((a, b) => ultimo(b).data.localeCompare(ultimo(a).data));
  const totalEventos = d.votacoes.reduce((s, p) => s + p.eventos.length, 0);
  const cartoes = ordenados.map((pj) => {
    const grupo = TIPOS[tipoProjeto(pj.rotulo)].grupo;
    const x = explicacaoDe(ctx.explicacoes, pj.rotulo);
    const e = ultimo(pj);
    const v = votosDoEvento(e, d.presenca, ctx.mesa);
    const texto = normalizar(`${pj.rotulo} ${pj.ementa} ${x ? x.resumo : ''}`);
    return `<article class="cartao votacao" data-tipo="${grupo}" data-texto="${esc(texto)}">
<h2 class="votacao-titulo"><a href="votacao/${esc(ctx.slugs.get(pj.rotulo))}.html">${esc(x ? x.resumo : pj.ementa)}</a></h2>
<p class="partido">${esc(pj.rotulo)}${x ? ` · ${esc(TEMAS[x.tema] || 'Outros')}` : ''}</p>
<p class="resultado"><span class="data">${dataBR(e.data)}</span> ${esc(e.resultado)}${v.unanimidade ? ' <span class="etiqueta etiqueta-unanime">unanimidade</span>' : ''}</p>
<p>${esc(contagem(v)) || ''}${FRASE_SITUACAO[v.situacao] ? ` <span class="nota">${v.situacao === 'comissao' ? 'Votação na comissão.' : 'Sem registro de presença nesta sessão.'}</span>` : ''}</p>
</article>`;
  }).join('\n');
  const chips = [['todos', 'Todas'], ...Object.entries(GRUPOS_VOTACAO)].map(([k, nome]) => `<button type="button" class="chip" data-filtro-tipo="${k}" aria-pressed="${k === 'todos'}">${esc(nome)}</button>`).join('');
  const corpo = `<h1>Votações</h1>
<p>${numero(d.votacoes.length)} projetos e ${numero(totalEventos)} votações registradas no documento oficial da Câmara, cada uma explicada em português simples. Abra uma votação para ver quem votou a favor, contra ou faltou.</p>
${aviso('A Câmara publica só quem votou contra e quem faltou. "A favor" é deduzido apenas em votação de plenário com presença registrada no dia: são os presentes que não votaram contra nem faltaram à votação. <a href="fontes.html#votacoes">Veja a regra</a>.')}
<div class="filtros-votacoes"><div class="chips" role="group" aria-label="Tipo de votação">${chips}</div>
<label for="filtro-votacoes" class="sr-only">Buscar votação</label><input id="filtro-votacoes" type="search" placeholder="Buscar por assunto, número ou nome"><p id="contagem-votacoes" aria-live="polite"></p></div>
<div id="lista-votacoes">${cartoes}</div>`;
  return layout({ titulo: 'Votações da Câmara de Salto/SP explicadas', trilha: [{ nome: 'Câmara', caminho: 'camara.html' }, { nome: 'Votações', caminho: 'votacoes.html' }], mostrarAtualizado: true, descricao: 'Cada projeto votado na Câmara de Salto/SP explicado em português simples: o resultado e quem votou a favor, contra ou faltou, com o PDF oficial.', caminho: 'votacoes.html', corpo, atualizadoEm: d.meta.atualizadoEm });
}
```

- [ ] **Passo 2: estilos** — em `site/estilo.css`, depois de `.etiqueta-ausentes { ... }`:

```css
.etiqueta-favor { background: #DFF3E4; color: #1D5E2E; }
.etiqueta-unanime { background: #E3ECF7; color: var(--rio-escuro); }
.etiqueta-presidiu { background: #EEE; color: #333; }
.explicacao { font-size: 1.1rem; }
.votacao-titulo a { color: inherit; }
.filtros-votacoes { margin: 1rem 0; }
.filtros-votacoes .chips { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: .6rem; }
.filtros-votacoes input { width: 100%; min-height: 44px; padding: .5rem .8rem; border: 1px solid var(--linha); border-radius: 8px; font: inherit; }
```

- [ ] **Passo 3: filtro** — em `site/busca.js`, logo depois do bloco do índice de bairros (que termina na linha ~197):

```js
  // Votações: filtro por tipo e busca por texto (sem JS a lista toda aparece).
  const listaVotacoes = document.getElementById('lista-votacoes');
  if (listaVotacoes) {
    const campo = document.getElementById('filtro-votacoes');
    const contagemV = document.getElementById('contagem-votacoes');
    const botoesTipo = [...document.querySelectorAll('[data-filtro-tipo]')];
    const cartoesV = [...listaVotacoes.children];
    let tipoAtual = 'todos';
    const aplicar = () => {
      const q = norm(campo.value);
      let n = 0;
      for (const c of cartoesV) {
        const ok = (tipoAtual === 'todos' || c.dataset.tipo === tipoAtual) && (!q || c.dataset.texto.includes(q));
        c.hidden = !ok;
        if (ok) n++;
      }
      contagemV.textContent = q || tipoAtual !== 'todos' ? (n ? `${n} ${n === 1 ? 'votação' : 'votações'}` : 'Nenhuma votação encontrada.') : '';
    };
    for (const b of botoesTipo) b.addEventListener('click', () => {
      tipoAtual = b.dataset.filtroTipo;
      for (const x of botoesTipo) x.setAttribute('aria-pressed', String(x === b));
      aplicar();
    });
    campo.addEventListener('input', aplicar);
  }
```

(`norm` já existe na linha 3 de `site/busca.js`.)

- [ ] **Passo 4: assertivas das páginas** — em `check/votos.mjs`, antes do `console.log` final:

```js
const { paginaVotacoes, paginaVotacao } = await import('../src/site/votacoes.js');
const dPag = {
  meta: { atualizadoEm: '2026-12-01T06:00:00Z' },
  vereadores: [{ id: 'ana', nome: 'Ana' }, { id: 'bia', nome: 'Bia' }],
  presenca: { ana: { sessoes: [{ data: '2026-05-05', marca: 'P' }] }, bia: { sessoes: [{ data: '2026-05-05', marca: 'P' }] } },
  votacoes: [
    { rotulo: 'Moção nº 11/2026', ementa: 'Moção de Congratulações ao atleta', autor: 'Ana', url: 'https://x', eventos: [{ data: '2026-05-05', turno: '', resultado: 'Aprovado', contra: ['bia'], ausentes: [], url: 'https://pdf' }] },
    { rotulo: 'Veto Total nº 2/2026', ementa: 'Veto ao PL 9', autor: 'Prefeito', url: '', eventos: [{ data: '2026-05-06', turno: '', resultado: 'Veto mantido', contra: [], ausentes: [], url: 'https://pdf' }] },
  ],
};
const ctxPag = { explicacoes: arq, mesa: null, slugs: slugsDosProjetos(dPag.votacoes) };
const lista = paginaVotacoes(dPag, ctxPag);
assert.ok(lista.includes('A Câmara parabeniza o atleta'), 'resumo na lista');
assert.ok(lista.includes('1 a favor · 1 contra'), 'contagem completa');
assert.ok(lista.includes('Sem registro de presença nesta sessão.'), 'situação sem presença');
assert.ok(lista.includes('href="votacao/mocao-n-11-2026.html"'));
const pag = paginaVotacao(dPag.votacoes[1], dPag, ctxPag);
assert.ok(pag.includes('Explicação em preparação'), 'sem explicação: texto oficial');
assert.ok(pag.includes('Não houve registro de presença publicado para esta sessão'));
assert.ok(pag.includes('Veto: o que é'));
```

Rodar: `node check/votos.mjs` → `ok: votos`.

- [ ] **Passo 5: commit**

```bash
git add src/site/votacoes.js site/estilo.css site/busca.js check/votos.mjs
git commit -m "feat: lista de votações explicadas e página de cada projeto"
```

---

### Tarefa 5: Ligar no gerador, vereador, fontes e vistoria

**Arquivos:**
- Modificar: `src/gerar-site.js:69` (pasta `votacao`), `:160-161` (gerar páginas)
- Modificar: `src/site/vereador.js` (função `votos`, ~linha 113; seção Votações, ~linha 150)
- Modificar: `src/site/fontes.js` (seção `#votacoes`, ~linha 67)
- Modificar: `src/vistoria.js` (laço por página, depois do bloqueio de `{{`)
- Modificar: `check/vistoria.mjs`

**Interfaces:**
- Consome: `paginaVotacoes`, `paginaVotacao`, `FRASE_SITUACAO` (Tarefa 4); `slugsDosProjetos` (Tarefa 2); `validarExplicacoes`, `semExplicacao` (Tarefa 3).
- Produz: páginas `votacao/<slug>.html` no `dist/` e no sitemap; aviso "Votações sem explicação" em `conferencia.md`.

- [ ] **Passo 1: gerador** — em `src/gerar-site.js`:
  - linha 69: acrescentar `'votacao'` na lista de pastas.
  - imports: `import { paginaVotacoes, paginaVotacao } from './site/votacoes.js';`, `import { slugsDosProjetos } from './regras/votos.js';`, `import { validarExplicacoes, semExplicacao } from './regras/explicacoes.js';`
  - antes do laço dos vereadores (linha 160):

```js
  // Votações explicadas (spec 2026-12-01): arquivos curados; sem eles, as páginas saem com o texto oficial.
  let explicacoes = null;
  try {
    explicacoes = JSON.parse(await readFile('data/referencia/votacoes-explicadas.json', 'utf8'));
    for (const e of validarExplicacoes(explicacoes)) avisar(`Votações explicadas: ${e}`);
  } catch (e) { avisar(`Votações explicadas: arquivo não lido (${e.message}); páginas saem só com o texto oficial.`); }
  let mesa = null;
  try { mesa = JSON.parse(await readFile('data/referencia/camara-mesa.json', 'utf8')); }
  catch (e) { avisar(`Mesa da Câmara: arquivo não lido (${e.message}); o presidente conta como os demais vereadores.`); }
  const slugsVotacao = slugsDosProjetos(d.votacoes);
  const ctxVotacoes = { explicacoes, mesa, slugs: slugsVotacao };
  const faltamExplicar = semExplicacao(explicacoes, d.votacoes);
  if (faltamExplicar.length) avisar(`Votações sem explicação (${faltamExplicar.length}): ${faltamExplicar.slice(0, 15).join('; ')}${faltamExplicar.length > 15 ? '…' : ''}. Escrever em data/referencia/votacoes-explicadas.json (OPERACAO.md).`);
```

  - linha 160: passar `slugsVotacao` ao vereador: `paginaVereador(v, d, { bairros, cartao: cartoes.has(v.id), slugsVotacao })`.
  - linha 161: trocar por:

```js
  await pagina('votacoes.html', paginaVotacoes(d, ctxVotacoes));
  for (const pj of d.votacoes) await tentar(`Votação ${pj.rotulo}`, () => pagina(`votacao/${slugsVotacao.get(pj.rotulo)}.html`, paginaVotacao(pj, d, ctxVotacoes)));
```

- [ ] **Passo 2: vereador** — em `src/site/vereador.js`, `paginaVereador(v, d, opcoes = {})` (linha 96): logo no início do corpo, `const slugsVotacao = opcoes.slugsVotacao || new Map();`. Na função `votos`, trocar `${esc(pj.rotulo)}` por:

```js
${slugsVotacao.has(pj.rotulo) ? `<a href="../votacao/${esc(slugsVotacao.get(pj.rotulo))}.html">${esc(pj.rotulo)}</a>` : esc(pj.rotulo)}
```

e o aviso da seção Votações por:

```js
${aviso(`Leitura do documento oficial de votações, que só cita quem votou contra ou faltou. Abra cada votação para ver a explicação e quem votou a favor (deduzido só em plenário com presença registrada). ${AVISO_NOMES}`)}
```

- [ ] **Passo 3: fontes** — em `src/site/fontes.js`, na seção `#votacoes`, trocar a frase "O site não deduz votos a favor. As votações incluem as das comissões da Câmara, que também aparecem no PDF oficial." por:

```
"A favor" é deduzido só em votação de plenário com presença registrada no dia: são os vereadores presentes (P no PDF de presença) que não votaram contra nem constam como ausentes na votação. Quem presidiu a sessão aparece à parte quando o Regimento Interno diz que o presidente só vota em empate. Votação de comissão: só os membros votam e o PDF lista apenas contra e ausentes, então o site não deduz o "a favor". Dia sem presença registrada: o site avisa que não dá para acompanhar o voto de todos. Cada projeto tem uma explicação em português simples, escrita a partir do texto oficial, que aparece logo abaixo.
```

- [ ] **Passo 4: vistoria** — em `src/vistoria.js`, depois do laço do placeholder `{{`:

```js
  // Página de cada votação (spec 2026-12-01): vazia ou sem título bloqueia.
  for (const { caminho, html } of paginas) {
    if (caminho.startsWith('votacao/') && (!/<h1[\s>]/.test(html) || textoVisivel(html).length < 300)) bloqueios.push(`${caminho}: página de votação vazia ou sem título.`);
  }
```

Em `check/vistoria.mjs`, acrescentar antes do `console.log` final (usar a forma de montar `paginas`/`arquivos` que o arquivo já usa):

```js
// Página de votação vazia bloqueia; com conteúdo, passa
assert.ok(vistoriar([...base, { caminho: 'votacao/x.html', html: '<html><body><p>oi</p></body></html>' }], [...arquivos, 'votacao/x.html']).bloqueios.some((b) => b.startsWith('votacao/x.html')));
assert.equal(vistoriar([...base, { caminho: 'votacao/y.html', html: corpo() }], [...arquivos, 'votacao/y.html']).bloqueios.length, 0);
```

- [ ] **Passo 5: rodar tudo**

Rodar: `npm run checar` → todas as linhas `ok`, saída 0. Depois `npm run gerar` e conferir: `ls dist/votacao | wc -l` → `304`; `grep -c "votacao/" dist/sitemap.xml` → `304`.

- [ ] **Passo 6: commit**

```bash
git add src/gerar-site.js src/site/vereador.js src/site/fontes.js src/vistoria.js check/vistoria.mjs
git commit -m "feat: páginas de votação no site, ligadas ao vereador, às fontes e à vistoria"
```

---

### Tarefa 6: Registro e revisão semanal

**Arquivos:**
- Modificar: `OPERACAO.md` (tabela de arquivos curados e seção da revisão semanal)
- Rotina na nuvem `trig_018Fb3LRdAqgF4c4v81d5WeG` (revisão semanal)

- [ ] **Passo 1: OPERACAO.md** — acrescentar os dois arquivos curados à lista de arquivos de referência, com: o que contêm, quem atualiza, quando (`votacoes-explicadas.json`: toda semana, para os projetos que aparecem em "Votações sem explicação" no `conferencia.md`; `camara-mesa.json`: em janeiro dos anos ímpares, nova Mesa, e se o Regimento mudar).

- [ ] **Passo 2: rotina semanal** — ler a rotina com `RemoteTrigger` (get) e acrescentar ao prompt: "Se o conferencia.md da última atualização listar 'Votações sem explicação', escreva as explicações seguindo as regras de `docs/superpowers/plans/2026-12-01-votacoes-explicadas.md` (Tarefa 3, passo 6) em `data/referencia/votacoes-explicadas.json`, rode `node check/votos.mjs`, crie o branch `explicacoes-AAAA-MM-DD`, faça commit e abra um pull request para o dono aprovar. Nunca faça merge." Atualizar com `RemoteTrigger` (update) e mostrar o texto ao usuário.

- [ ] **Passo 3: commit**

```bash
git add OPERACAO.md
git commit -m "docs: votações explicadas no registro de operação"
```

---

### Tarefa 7: Verificação final e publicação

- [ ] **Passo 1:** `npm run atualizar` local (dado de hoje). Esperado: "Tudo certo. Pode publicar" e "Nada que impeça publicar" em `conferencia.md`, sem "Votações sem explicação".
- [ ] **Passo 2:** revisor independente sobre `git diff` desde o início do plano (bugs, texto falso ao leitor, dado pessoal).
- [ ] **Passo 3:** navegador (`preview_start` com `radar-saltense`): `votacoes.html` (filtros e busca funcionando, celular 375 px), uma página de lei com situação completa, uma de comissão, uma de dia sem presença, a página de um vereador com os links; console sem erro além do Cloudflare em localhost.
- [ ] **Passo 4:** mostrar ao usuário e publicar só com o ok: `git push` e disparar "Só publicar"; conferir no ar `votacoes.html` e uma página `votacao/`.
