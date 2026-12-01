# Votações explicadas — desenho

Data: 01/12/2026. Aprovado pelo usuário na conversa (escolhas: explicação escrita e revisada por nós; "a favor" deduzido com cuidado; lista + página de cada projeto).

## Objetivo

Quem não acompanha política precisa entender, em segundos, o que foi votado na Câmara de Salto, o resultado e como cada vereador votou. Hoje a página de votações mostra só o rótulo oficial ("Veto Parcial ao Autógrafo nº…"), o resultado e quem votou contra ou faltou.

## Dados de hoje (dados.json, 01/12/2026)

- 304 projetos com votação e 332 eventos de votação.
- 84 eventos são de comissão (o resultado cita "Comissão"); 248 de plenário.
- 197 dos 248 de plenário caem em dia com presença registrada no PDF de presença.
- 244 eventos dizem "por unanimidade".
- Cada projeto: `rotulo`, `ementa`, `autor`, `url`, `eventos[]`; cada evento: `data`, `turno`, `resultado`, `contra[]`, `ausentes[]`, `url` (PDF).
- Presença por vereador: `presenca[id].sessoes[]` com `data` e `marca` (P, A, AJ ou vazio).

## 1. Explicação de cada projeto

- Arquivo curado `data/referencia/votacoes-explicadas.json`, chave = rótulo normalizado do projeto (sem acento, minúsculo, número/ano), valor `{ resumo, tema, conferidoEm }`.
- `resumo`: 1 ou 2 frases em português simples, escritas a partir da ementa oficial (e do texto do projeto no portal quando a ementa for vaga). Regras: dizer o que muda para o morador; sem opinião nem adjetivo de valor ("importante", "polêmico"); nos vetos, dizer que o prefeito barrou o projeto e que a Câmara decide se mantém ou derruba o veto; nas emendas, dizer o que a emenda muda no projeto e qual é o projeto; nas moções, dizer quem é homenageado, apoiado ou repudiado e por quê, como no texto oficial.
- `tema`: uma lista fechada (saúde, educação, trânsito e mobilidade, obras e urbanismo, meio ambiente, segurança, assistência social, cultura e esporte, finanças e impostos, administração e servidores, homenagem, outros).
- A ementa oficial aparece sempre logo abaixo do resumo.
- Projeto sem explicação: mostra a ementa oficial com o aviso "explicação em preparação". O relatório de conferência (`conferencia.md`) lista os projetos sem explicação; elas são escritas na revisão semanal.
- Primeira carga: as 304 explicações, escritas e revisadas antes de publicar.

## 2. Quem votou como

Função pura `votosDoEvento(evento, presenca, vereadores, regras)` devolve `{ situacao, aFavor[], contra[], ausentes[], presidiu }`:

- `situacao = 'comissao'` se o resultado cita comissão: só contra e ausentes, com a frase "Votação na comissão: só os membros da comissão votam. O documento oficial lista apenas quem votou contra e quem faltou."
- `situacao = 'sem-presenca'` se é plenário e nenhum vereador tem marca de presença nessa data: só contra e ausentes, com a frase "Não houve registro de presença publicado para esta sessão; por isso não dá para acompanhar o voto de todos os envolvidos."
- `situacao = 'completa'` nos demais casos: a favor = vereadores com marca P nessa data, menos contra, menos ausentes, menos quem presidiu (quando o Regimento disser que o presidente só vota em empate).
- Presidente: confirmar no Regimento Interno da Câmara de Salto (primeira tarefa da implementação). Se o presidente só vota em empate ou quórum especial, ele aparece como "presidiu a sessão" e não entra em "a favor"; quem é o presidente em cada período (Mesa 2025–2026 e seguintes) fica num arquivo curado com datas e link oficial. Se o Regimento não restringir o voto do presidente, ele conta como os demais.
- "Por unanimidade" aparece como selo junto do resultado.
- Contagem no cartão: "9 a favor · 1 contra · 1 ausente" (só na situação completa); nas outras, "1 contra · 1 ausente" mais a frase da situação.

## 3. Páginas

- `votacoes.html` vira a lista: filtros por tipo (leis, vetos, moções, emendas, outros) e busca por palavra, com JavaScript pequeno e progressivo (sem JS, a lista inteira aparece). Cada cartão: resumo (ou ementa com aviso), rótulo oficial, data da última votação, resultado, contagem, link para a página do projeto. Ordem: mais recente primeiro.
- `votacao/<slug>.html` (uma por projeto, ~304): resumo; parágrafo curto sobre o tipo ("O que é um veto", "O que é uma moção", "O que é uma emenda", "O que é um projeto de decreto legislativo", "O que é a Lei Orgânica"), em texto fixo revisado; cada evento (data, turno, resultado) com as listas nominais a favor / contra / ausentes / presidiu e a frase da situação; ementa oficial; autor; links para o PDF de votação e a ficha da Câmara. Trilha, título até 70 caracteres com " | Radar Saltense", descrição, JSON-LD (`Article` com `about` o projeto) e entrada no sitemap com lastmod da última votação.
- Página de cada vereador: a seção "Votações" passa a ligar cada item para a página do projeto.
- Página de fontes (`fontes.html#votacoes`): explica a regra do "a favor", a comissão, o dia sem presença e o presidente.

## 4. Atualização e segurança

- O robô gera a lista e as páginas todo dia a partir de `dados.json` e do arquivo curado.
- Vistoria: página de votação sem título ou vazia é bloqueio; projeto sem explicação é aviso no relatório (não no site).
- A revisão semanal na nuvem passa a escrever as explicações que faltam e a deixar para aprovação do usuário (não publica sozinha).
- Checagens pequenas em `check/`: `votosDoEvento` (completa, comissão, sem presença, presidente fora do "a favor", unanimidade), slug estável, fallback sem explicação.

## Fora do escopo

- Votações nominais detalhadas que a Câmara não publica (painel eletrônico).
- Reescrever o leitor de PDF de votações (corrigido no pente fino de 01/12/2026).
