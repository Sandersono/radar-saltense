import { AUTOR, SALARIO, ANO_INICIO } from '../config.js';
import { esc } from '../util/texto.js';
import { layout, link, aviso, seloFonte, dataBR } from './base.js';
import { NOMES_MES } from './impostometro.js';
import { SERIES } from '../regras/lacunas.js';
import { fraseDivergencia, rotuloRegistro } from '../regras/presenca-divergencias.js';

// Dados que faltam na fonte: só o que foi conferido na página oficial (data/processado/lacunas.json).
function secaoFaltam(lacunas) {
  const itens = lacunas.map((l) => {
    const [ano, mes] = l.mes.split('-').map(Number);
    const s = SERIES[l.serie];
    return `<li><strong>${esc(s.nome)}, ${esc(NOMES_MES[mes - 1])} de ${ano}</strong> (${esc(s.orgao)}). ${esc(l.oQueAFonteMostra)} Primeiro registro da falta: ${esc(dataBR(l.primeiroRegistro))}. Conferido na fonte em ${esc(dataBR(l.conferidaEm))}. ${seloFonte(l.evidencia, 'página oficial consultada')}</li>`;
  });
  return `<section id="faltam" class="secao cartao">
<h2>Dados que faltam na fonte</h2>
<p>Meses em que o órgão não publicou o dado, ou publicou só uma parte. Só entra aqui o que já foi conferido na página oficial, na data indicada. O robô volta a ler esses meses e, quando o órgão publica, o item sai desta lista.</p>
${itens.length ? `<ul>${itens.join('')}</ul>
<p class="nota">"Primeiro registro" é o dia em que o robô do Radar leu a fonte e anotou a falta pela primeira vez. O dado pode faltar desde antes.</p>` : '<p>Nenhum item conferido na fonte até agora.</p>'}
</section>`;
}

// Presença: sessões em que outro registro oficial diz outra coisa que a lista, e reuniões com ata publicada que
// ficaram fora das listas. Cada item com o link do registro. Sem itens, o bloco some.
function blocosPresenca(d, divergencias, semLista) {
  const nome = new Map(d.vereadores.map((v) => [v.id, v.nome]));
  const itens = divergencias.map((x) =>
    `<li>${esc(dataBR(x.data))}, <a href="vereador/${esc(x.vereador)}.html#presenca">${esc(nome.get(x.vereador) || x.vereador)}</a>: ${esc(fraseDivergencia(x))}. ${x.url ? seloFonte(x.url, rotuloRegistro(x)) : ''}</li>`).join('');
  const grupos = semLista.map((g) => {
    const [ano, mes] = g.mes.split('-').map(Number);
    const m = NOMES_MES[mes - 1];
    const atas = g.sessoes.map((s) => `${esc(s.sessao)}, de ${esc(dataBR(s.data))} ${seloFonte(s.url, 'ata')}`).join('; ');
    return `<li><strong>${esc(m.charAt(0).toUpperCase() + m.slice(1))} de ${ano}:</strong> ${esc(g.motivo)}. ${g.lista ? `${seloFonte(g.lista, 'lista de presença publicada')} ` : ''}Atas publicadas e fora da conta: ${atas}. Conferido em ${esc(dataBR(g.conferidaEm))}.</li>`;
  }).join('');
  return `<h3>Quando outro registro oficial diz outra coisa</h3>
<p>A contagem segue sempre a lista de presença. Quando outro registro oficial da mesma sessão diz outra coisa, o site não troca a marca: mostra o aviso "Registros oficiais divergem" na página do vereador, com o link do outro registro. Entram dois casos, para qualquer vereador e nos dois sentidos: o documento de votações lista voto contra, em votação de plenário, de quem a lista marca falta em todas as sessões do dia (achado por regra); e a ata da sessão registra presença ou ausência diferente da lista (anotado à mão, depois de ler a ata publicada pela Câmara). O robô não lê as atas; por isso pode haver divergência que ainda não foi anotada.</p>
${itens ? `<ul>${itens}</ul>` : '<p>Nenhum caso anotado até agora.</p>'}
${grupos ? `<h3>Reuniões com ata publicada e fora da contagem</h3>
<p>Estas reuniões têm ata no site da Câmara, mas não estão em nenhuma lista de presença que o site conseguiu ler. Elas não contam para nenhum vereador, nem como presença nem como falta.</p>
<ul>${grupos}</ul>` : ''}`;
}

export function paginaFontes(d, { lacunas = [], divergenciasPresenca = [], sessoesSemLista = [] } = {}) {
  const avisos = d.avisos && d.avisos.length
    ? `<ul>${d.avisos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`
    : '<p>Nenhum aviso.</p>';
  const contagemNomes = new Map();
  for (const x of d.naoAtribuidos || []) if (x.fonte.startsWith('votação')) contagemNomes.set(x.nome, (contagemNomes.get(x.nome) || 0) + 1);
  const nomesSoltos = [...contagemNomes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'));
  const nomesHtml = nomesSoltos.length
    ? `<ul>${nomesSoltos.map(([nome, c]) => `<li>"${esc(nome)}": ${c} ${c === 1 ? 'registro' : 'registros'}</li>`).join('')}</ul>`
    : '<p>Nenhum.</p>';
  const corpo = `<h1>De onde vêm os números</h1>
<p>Tudo sai de fontes oficiais e o robô refaz o site todo dia de madrugada. Os poucos dados fixos ficam registrados com a fonte: população (IBGE), campanha de 2024 (TSE), a base de 2024 do Raio-X e as grafias de nomes conferidas à mão.</p>
<nav class="sumario" aria-label="Nesta página"><a class="chip" href="#fontes">Fontes</a><a class="chip" href="#regras">A regra das propostas</a><a class="chip" href="#ruas">Ruas e bairros</a><a class="chip" href="#presenca">Presença</a><a class="chip" href="#votacoes">Votações</a><a class="chip" href="#avisos">Avisos</a><a class="chip" href="#faltam">Dados que faltam</a><a class="chip" href="#privacidade">Privacidade</a><a class="chip" href="#creditos">Fotos e fontes</a></nav>
<section id="fontes" class="secao cartao">
<h2>Fontes</h2>
<ul>
<li><strong>Propostas:</strong> <a href="https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=742:92">portal de proposituras da Câmara</a>. Cada proposta tem link para a ficha oficial.</li>
<li><strong>Presença:</strong> <a href="https://www.camarasalto.sp.gov.br/sessoes/presenca-dos-vereadores">PDFs mensais de presença</a>. P = presença, A = ausência, AJ = ausência justificada.</li>
<li><strong>Votações:</strong> <a href="https://www.camarasalto.sp.gov.br/sessoes/votacao-tramitacao-dos-projetos">PDF anual "Resultado das votações"</a>.</li>
<li><strong>Impostos e receitas:</strong> <a href="impostometro.html#fontes-impostometro">API de receitas do TCE-SP</a>, usada no impostômetro.</li>
<li><strong>Gastos:</strong> <a href="gastos.html#fontes-gastos">API de despesas do TCE-SP e SICONFI (Tesouro Nacional)</a>, usados no Raio-X dos gastos.</li>
${d.origem ? '<li><strong>De onde vem e para onde vai o dinheiro:</strong> <a href="origem.html#fontes-origem">Matriz de Saldos Contábeis (MSC) do Tesouro Nacional (SICONFI)</a>, com receita e despesa por fonte de recurso, e a <a href="https://www.gov.br/tesouronacional/pt-br/contabilidade-e-custos/federacao/fonte-ou-destinacao-de-recursos">tabela oficial de fontes de recursos</a>. Ano fechado pela matriz de encerramento; ano corrente pela última matriz mensal.</li>' : ''}
<li><strong>Custo da Câmara:</strong> <a href="https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=839:8">folha de pagamento no portal da Transparência da Câmara</a> (só totais por grupo e o salário de cada vereador) e os <a href="https://www.camarasalto.sp.gov.br/contas-publicas/category/619-despesas-viagens-vereadores-servidores">PDFs de diárias e viagens</a>.</li>
<li><strong>Respostas a requerimentos:</strong> anexo "Resposta Requerimento", ou anexo sem tipo cujo nome começa com "Resp. Req." ou "Resposta Requerimento", na ficha oficial de cada requerimento, no <a href="https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=742:92">portal de proposituras</a>. Os dias contados vão da data do requerimento até a "Data Documento" desse anexo; a ficha não mostra o dia em que a resposta foi entregue. O robô confere até 150 fichas por dia. O percentual de resposta só conta requerimentos dirigidos à Prefeitura ou ao SAAE, conforme o destinatário escrito na ementa; requerimentos sem destinatário na ementa ou rejeitados em plenário ficam fora.</li>
<li><strong>Campanha de 2024:</strong> <a href="https://divulgacandcontas.tse.jus.br/divulga/">prestação de contas no TSE</a> (dados abertos). Só os totais por origem e a quantidade de doadores; os nomes ficam no TSE.</li>
<li><strong>Bens declarados e candidaturas:</strong> <a href="https://divulgacandcontas.tse.jus.br/divulga/">registro de candidatura no TSE</a> do prefeito, do vice-prefeito e dos vereadores, em cada eleição que o TSE lista. Só o tipo e o valor de cada bem; a descrição fica no TSE. Lido por uma ferramenta rodada à mão.</li>
<li><strong>Votos de 2024:</strong> <a href="https://resultados.tse.jus.br/oficial/app/index.html#/eleicao;e=e619;uf=sp;mu=70050/resultados">resultado oficial da eleição de 2024 no TSE</a>: votos, percentual calculado pelo TSE e posição pela votação entre as candidaturas que aparecem na apuração. Para o vice-prefeito valem os votos da chapa. Lido pela mesma ferramenta dos bens declarados.</li>
<li><strong>Mandato de vereador do vice-prefeito (2021 a 2024):</strong> <a href="https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=742:92">portal de proposituras da Câmara</a>, lido uma vez por ferramenta manual: propostas com o nome entre os autores, por grupo e por ano, e as propostas de lei com o registro da ficha.</li>
<li><strong>Mandato de 2021 a 2024:</strong> eleitos de 2020 no <a href="https://divulgacandcontas.tse.jus.br/divulga/">TSE</a>, propostas no <a href="https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=742:92">portal de proposituras da Câmara</a> e receitas e despesas pagas no <a href="https://transparencia.tce.sp.gov.br/">TCE-SP</a>, lidos uma vez por ferramenta manual e com os mesmos critérios do mandato atual.</li>
<li><strong>Projetos e vetos do Executivo:</strong> <a href="https://cmsalto.sisvetor.com.br/ords/cmsalto/f?p=742:92">portal de proposituras da Câmara</a>: propostas com a Prefeitura como autora e o campo "solução" da ficha oficial, que registra o resultado da votação e dos vetos.</li>
<li><strong>Nota da gestão (IEGM):</strong> <a href="https://iegm.tce.sp.gov.br/">painel do IEG-M do TCE-SP</a>. Só a faixa (A, B+, B, C+ ou C) de Salto e de cinco cidades vizinhas.</li>
<li><strong>Obras:</strong> a <a href="obras.html">página de obras</a> junta quatro fontes oficiais: a <a href="https://pncp.gov.br/api/consulta/v1/">API do PNCP</a> (licitações e contratos de obra da Prefeitura, do SAAE e do Consórcio do Ribeirão Piraí), a <a href="https://api-publica.obrasgov.gestao.gov.br/obras/docs">API do Obrasgov.br</a> (obras com dinheiro federal e quanto já foi feito), o <a href="https://paineldeobras.tce.sp.gov.br/">Painel de Obras do TCE-SP</a> (no prazo, atrasada ou paralisada, só para as obras que a Prefeitura declarou ao Tribunal) e a página <a href="https://salto.sp.gov.br/consulta-de-obras-paralisadas/">Consulta de Obras Paralisadas</a> da Prefeitura.</li>
<li><strong>Compras da Prefeitura:</strong> <a href="https://pncp.gov.br/api/consulta/v1/">API pública do Portal Nacional de Contratações Públicas (PNCP)</a>, órgão CNPJ 46.634.507/0001-06. Só empresas com CNPJ aparecem pelo nome.</li>
<li><strong>Notícias da Prefeitura:</strong> <a href="https://salto.sp.gov.br/noticias/">site da Prefeitura</a>. Só o título, o dia e o link, como aviso do que está acontecendo. É a versão da própria Prefeitura: o Radar não confere o conteúdo e não tira números dali.</li>
<li><strong>Emendas ao orçamento:</strong> <a href="https://www.camarasalto.sp.gov.br/orcamento-publico/emendas-impositivas">PDFs de emendas impositivas no site da Câmara</a>: o relatório do 4º trimestre de 2025 (execução), que é a prestação de contas feita pela Prefeitura (Lei 4.124) e republicada pela Câmara, e a tabela de 2026 (planejado). A execução de 2026 está nos relatórios trimestrais da <a href="https://salto.sp.gov.br/prestacao-de-contas-2026">Prestação de Contas 2026 da Prefeitura</a> e ainda não entra no site. Os PDFs são lidos por uma ferramenta rodada à mão quando a Câmara publica arquivo novo; o robô avisa quando isso acontece.</li>
<li><strong>Promessas do prefeito:</strong> <a href="https://divulgacandcontas.tse.jus.br/divulga/">plano de governo registrado no TSE</a> em 2024 (dados abertos). O status de cada promessa é atualizado à mão, só com prova oficial.</li>
<li><strong>Resumo da semana:</strong> <a href="semana.html">refeito todo dia</a> com os dados desta lista, também como <a href="feed.xml">feed RSS</a>.</li>
<li><strong>Nome oficial dos bairros:</strong> cadastro da Prefeitura no Anexo I da <a href="https://salto.sp.gov.br/download/leis/Lei_3227_de_2013-PGV-Consolidada.pdf">Planta Genérica de Valores (Lei 3.227/2013, atualizada até 2017)</a>, mais os decretos e leis de loteamento publicados no site da Prefeitura de 2015 a 2021. Não achamos lei de Salto que delimite os bairros, e o IBGE não tem bairros de Salto no Censo 2022.</li>
<li><strong>Vereadores e partidos:</strong> <a href="https://www.camarasalto.sp.gov.br/">página inicial da Câmara</a>.</li>
<li><strong>Dados abertos:</strong> os números do site em arquivos JSON e CSV, para baixar e reutilizar com citação, estão na página <a href="dados.html">Dados abertos</a>.</li>
</ul>
</section>
<section id="regras" class="secao cartao">
<h2>Homenagem ou trabalho: a regra</h2>
<table><thead><tr><th>Tipo de documento</th><th>Grupo</th></tr></thead><tbody>
<tr><td>Indicação</td><td>Pedidos de melhoria nos bairros</td></tr>
<tr><td>Requerimento</td><td>Perguntas e cobranças</td></tr>
<tr><td>Moção de aplauso, congratulação, parabéns, pesar, homenagem ou reconhecimento</td><td>Homenagens</td></tr>
<tr><td>Moção de apelo, repúdio ou apoio</td><td>Outros</td></tr>
<tr><td>Decreto Legislativo de título de cidadão, honra ao mérito, honraria, medalha, comenda ou diploma</td><td>Homenagens</td></tr>
<tr><td>Lei ou resolução que dá nome a rua ou prédio, ou cria dia, semana ou data comemorativa</td><td>Homenagens</td></tr>
<tr><td>Demais leis, resoluções, decretos legislativos, emendas à Lei Orgânica e iniciativa popular</td><td>Propostas de lei</td></tr>
<tr><td>Ato da Presidência, Atos da Mesa e Portaria</td><td>Não contam para nenhum vereador</td></tr>
</tbody></table>
<p>Proposta com mais de um autor conta para cada autor. Propostas de comissões, da Mesa, de frentes parlamentares e da Prefeitura não contam para nenhum vereador.</p>
</section>
<section id="ruas" class="secao cartao">
<h2>Ruas e bairros</h2>
<p>O nome da rua e do bairro é lido do próprio texto do pedido. Quando o texto não deixa claro o lugar, o pedido continua no site, mas fica fora da busca por bairro. "O problema que não some" junta pedidos do mesmo tipo (buraco, asfalto, iluminação, limpeza, bueiro, sinalização, poda, lixo) para a mesma rua, a partir de 2 pedidos.</p>
<p>A página de cada bairro usa o nome que aparece nos documentos da Câmara. Quando o nome está no cadastro oficial da Prefeitura, a página diz; quando o cadastro escreve de outro jeito, a página mostra os dois; quando o nome não está no cadastro, a página diz isso também. A conferência é feita à mão, com a lista oficial.</p>
<p>O nome da rua vai até a última palavra que é de nome: palavra com inicial maiúscula ou número, e "de", "da", "do", "dos", "das" ou "e" quando o que vem depois também é de nome. O resto da frase fica de fora ("Rua Japão que interliga o bairro" é lido como "Rua Japão"; "Avenida A com a Rua B" vira as duas ruas). Na página de um bairro, quando os pedidos trazem um nome curto e um único nome mais longo que o continua com "de", "da", "do", "dos" ou "das" ("Rua Marechal Deodoro" e "Rua Marechal Deodoro da Fonseca"), os dois contam juntos e a página diz quantos vieram da grafia curta. Na busca e em "O problema que não some", cada grafia continua separada.</p>
${aviso('Pedido repetido não prova que a Prefeitura ignorou. Pedido não é obra feita.')}
</section>
<section id="presenca" class="secao cartao">
<h2>Presença</h2>
<p>Contamos as marcas P, A e AJ dos PDFs oficiais. "Quem mais faltou" conta só as ausências sem justificativa (A). Dado ausente não é falta: célula vazia não conta. As sessões extraordinárias aparecem junto com as ordinárias. Só contam as sessões que estão nos PDFs publicados: quando a Câmara publica um mês incompleto (agosto de 2025, por exemplo, só traz 05/08 e 12/08), as sessões que faltam não contam para nenhum vereador.</p>
${blocosPresenca(d, divergenciasPresenca, sessoesSemLista)}
</section>
<section id="votacoes" class="secao cartao">
<h2>Votações</h2>
<p>O PDF oficial informa o resultado e cita, às vezes só pelo primeiro nome, quem votou contra ou faltou. O primeiro nome ou o apelido oficial (o que aparece na página do vereador no site da Câmara) é ligado ao vereador; alguns erros de digitação conferidos à mão também (ex.: “Preo” por “Preto”). Se um nome não bater com exatamente um vereador, ele fica de fora. Um voto só é ligado ao vereador se ele aparece na tabela de presença daquele mês (quando ela existe). "A favor" é deduzido só em votação de plenário com presença registrada no dia: são os vereadores presentes (P no PDF de presença) que não votaram contra nem constam como ausentes na votação. Quem presidiu a sessão aparece à parte, porque o Regimento Interno (art. 11, § 2º) e a Lei Orgânica (art. 25, parágrafo único) dizem que o presidente só vota em empate, em matéria que exige dois terços, na eleição da Mesa e em votação secreta; quando o PDF registra voto de desempate, o voto dele é contado. Quando o PDF diz "rejeitado por unanimidade" sem listar nomes, todos os presentes (menos o presidente) contam como contra. Rejeição sem unanimidade e sem lista de quem votou contra: o site não deduz os votos. Projeto retirado não é votação: ninguém votou a favor ou contra. Em dia com duas sessões, o vereador que tem marcas diferentes nas duas fica fora da dedução. Em veto, "a favor" quer dizer manter o veto e "contra" quer dizer derrubar. Votação de comissão: só os membros votam e o PDF lista apenas contra e ausentes, então o site não deduz o "a favor". Dia sem presença registrada: o site avisa que não dá para acompanhar o voto de todos. A explicação em português simples, quando já existe, é escrita a partir do texto oficial, que aparece logo abaixo.</p>
<p>Presença na lista não garante presença na hora do voto: o vereador pode ter saído antes da votação, e por isso o "a favor" aparece como "deduzido pela presença". A ficha do projeto no portal de proposituras (campo "solução") é um terceiro registro oficial da mesma votação. Quando o PDF traz um dia sem lista de presença e a frase da ficha sobre aquela votação cita a sessão da véspera ou do dia seguinte, o site usa a data e a presença desse dia e avisa "Data ajustada". Quando os registros não batem (o PDF diz unanimidade e a ficha diz maioria, a ficha cita contrários que o PDF não lista, a ficha registra ausente quem a lista de presença marca presente, ou o PDF lista voto contra de quem a lista marca falta), a página mostra "Registros oficiais divergem", cita a frase da ficha e não fecha o placar; o vereador em dúvida aparece em "Sem voto deduzido". O robô não lê as atas das sessões. Quando uma ata conferida à mão diz outra coisa que o documento de votações, o caso é anotado com a sessão, a data e o link da ata, e a página da votação mostra o mesmo aviso "Registros oficiais divergem"; pode haver ata com registro diferente que ainda não foi anotada.</p>
</section>
<section id="avisos" class="secao cartao">
<h2>Avisos sobre os dados oficiais</h2>
<p>Quando um documento oficial traz algo fora do padrão, o site avisa aqui em vez de esconder.</p>
${avisos}
${sessoesSemLista.length || divergenciasPresenca.length ? '<p>As reuniões com ata publicada que ficaram fora da contagem de presença e as sessões em que a ata ou o documento de votações diz outra coisa que a lista estão em <a href="#presenca">Presença</a>.</p>' : ''}
<h3>Nomes nas votações que não deu para ligar a um vereador</h3>
<p>Estes nomes aparecem nos PDFs de votação, mas não bateram com exatamente um vereador (grafias diferentes ou vereador fora da tabela de presença do mês). O site não atribui esses votos a ninguém.</p>
${nomesHtml}
</section>
${secaoFaltam(lacunas)}
<section id="privacidade" class="secao cartao">
<h2>Privacidade e audiência</h2>
<p>Para saber se o site está ajudando, contamos as visitas de duas formas:</p>
<ul>
<li><strong>Cloudflare Web Analytics</strong>, para todo mundo: conta páginas vistas, de onde a pessoa chegou (Instagram, WhatsApp, Google…), país, cidade e se é celular ou computador. Não usa cookie e não identifica ninguém.</li>
<li><strong>Google Analytics</strong>, só se você clicar em "Aceitar" na barra de cookies: mostra também o caminho dentro do site e quais links de fonte oficial são abertos. Antes do "Aceitar" o site não chama o Google.</li>
</ul>
<p>O que nunca é coletado: o texto que você digita nas buscas, seu nome, documento ou qualquer dado de cadastro (o site não tem cadastro).</p>
<p>Para mudar sua escolha, use o botão "Cookies" no rodapé de qualquer página. Ao recusar, os cookies do Google Analytics são apagados.</p>
</section>
<section id="creditos" class="secao cartao">
<h2>Fotos e fontes</h2>
<p>Fotos dos vereadores: Câmara Municipal de Salto (site oficial).</p>
<p>Fotos do prefeito e do vice-prefeito: Prefeitura de Salto (<a href="https://salto.sp.gov.br/prefeito/">página oficial do governo</a>).</p>
${d.avisosFotos && d.avisosFotos.length ? `<ul>${d.avisosFotos.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}
<p>Fontes tipográficas: Nunito e Inter, sob a licença SIL Open Font License.</p>
</section>
${SALARIO ? `<section class="secao cartao"><h2>Salário</h2><p>O contador multiplica o salário mensal oficial pelo número de vereadores, desde 1º de janeiro de ${ANO_INICIO}. É uma estimativa. ${link(SALARIO.fonte, 'Fonte oficial do valor')}.</p></section>` : ''}
<section class="secao cartao">
<h2>Achou um erro?</h2>
<p>Me chama no Instagram <a href="https://instagram.com/${AUTOR.instagram}">@${AUTOR.instagram}</a>. Se a Câmara corrigir o dado na fonte, o site se corrige sozinho na próxima atualização.</p>
</section>`;
  return layout({ titulo: 'Fontes oficiais dos números de Salto/SP', descricao: 'As fontes oficiais e as regras usadas para contar propostas, presença, votações, impostos e gastos de Salto/SP, para você conferir cada número.', caminho: 'fontes.html', corpo, atualizadoEm: d.meta.atualizadoEm });
}
