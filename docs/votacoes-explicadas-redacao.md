# Regras de redação: votações explicadas

Usadas para escrever `data/referencia/votacoes-explicadas.json` (validação em `src/regras/explicacoes.js`, checagem em `check/votos.mjs`). Projeto novo sem explicação aparece em "Votações sem explicação" no `conferencia.md`.

Para cada projeto, escrever { "resumo", "tema", "conferidoEm": "2026-12-01" }, com a chave = `chaveProjeto(rótulo)` (rótulo oficial normalizado); se dois projetos têm o mesmo rótulo, a chave é `chaveComEmenta(rótulo, ementa)`.

## Resumo
- 1 ou 2 frases, no máximo 320 caracteres, em português simples (quem não acompanha política precisa entender).
- Dizer o que muda para o morador ou o que a Câmara decidiu. Começar pelo efeito: "Proíbe a Prefeitura de...", "Cria...", "Dá o nome de... à rua...", "Muda a lei que...".
- Fato, não opinião. Proibido adjetivo de valor: importante, polêmico, excelente, brilhante, absurdo, vergonhoso, histórico, merecido.
- Não inventar nada que não esteja na ementa ou no texto oficial. Se a ementa só diz "Altera a Lei nº X" sem dizer o assunto, tente achar o assunto: procure a propositura em C:\Dev\Site Radar Saltense\data\processado\dados.json (campo proposituras; compare tipo, número e ano) e abra a ficha oficial (url) — portal cmsalto.sisvetor.com.br, uma requisição por vez, pausa de 2 s, User-Agent "RadarSaltense/1.0 (projeto civico independente; contato: instagram.com/sandersonoliveira1)". Se mesmo assim não der para saber o assunto, escreva só o que é certo ("Muda a Lei nº X de 2019.") e marque o item na lista "duvidosos" do seu relatório.
- Veto: "O prefeito vetou [o projeto inteiro / parte do projeto] que [o que o projeto fazia]. A Câmara decide se mantém ou derruba o veto."
- Emenda / subemenda: o que a emenda muda e em qual projeto ("Muda o projeto de lei nº 84/2025 para...").
- Moção: quem é homenageado, apoiado ou repudiado e por quê, como no texto oficial ("A Câmara parabeniza... pela...").
- Decreto legislativo de título ou honraria: quem recebe e qual título ("Dá o título de Cidadão Saltense a...").
- Emenda à Lei Orgânica: o que muda na "constituição" da cidade.
- Nomes de pessoas homenageadas e de empresas: como no texto oficial. Nunca CPF ou RG.
- Siglas: explicar na primeira vez (ex.: "APAE (associação de apoio a pessoas com deficiência)") só se a sigla for pouco conhecida; não explicar o óbvio.

## Tema (uma destas chaves, exatamente)
saude, educacao, transito, obras, meio-ambiente, seguranca, assistencia, cultura-esporte, financas, administracao, homenagem, outros
- homenagem: moções de aplauso/congratulação/pesar, títulos, honrarias, nomes de rua e de prédios públicos.
- administracao: servidores, estrutura da Prefeitura ou da Câmara, regimento, cargos.
- financas: impostos, taxas, orçamento, créditos, empréstimos.
- obras: urbanismo, zoneamento, loteamento, plano diretor, obras.
- transito: trânsito, transporte, estacionamento, mobilidade.

## Privacidade
- Nome de vítima de crime ou de pessoa em situação sensível não entra no resumo (a ementa oficial aparece abaixo, como a Câmara publica).

## Projeto rejeitado
- Escrever no condicional ("Criaria...") e dizer que foi rejeitado. Em veto, não afirmar se foi mantido ou derrubado (o resultado aparece na página).
