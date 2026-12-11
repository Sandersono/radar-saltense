import { readFileSync } from 'node:fs';
import { normalizar } from '../util/texto.js';
import { chaveBairro } from './bairros.js';

// Minúsculas e sem acento, com o MESMO comprimento do original, para os índices baterem.
const semAcento = (s) => s.split('').map((c) => c.normalize('NFD')[0]).join('').toLowerCase();

const PREFIXO_RUA = {
  rua: 'Rua', ruas: 'Rua', avenida: 'Avenida', avenidas: 'Avenida', av: 'Avenida',
  travessa: 'Travessa', estrada: 'Estrada', alameda: 'Alameda', praca: 'Praça', rodovia: 'Rodovia',
};
const PREFIXO_BAIRRO = {
  bairro: '', jardim: 'Jardim', jd: 'Jardim', vila: 'Vila', parque: 'Parque', residencial: 'Residencial',
  chacara: 'Chácara', chacaras: 'Chácaras', condominio: 'Condomínio', loteamento: 'Loteamento',
};

const RUA = /\b(ruas|rua|avenidas|avenida|av|travessa|estrada|alameda|praca|rodovia)\.?\s+(.+?)(?=\s*[,;.()]|\s+(?:no|na|nos|nas|em|ate|entre|esquina|proximo|altura|ao lado|desde|sentido|bairro|jardim|jd|vila|parque)\b|\s+e\s+(?:rua|ruas|av|avenida|avenidas|na|no|nas|nos)\b|$)/g;
// " - " (com espaço dos dois lados) separa dois nomes: "Bairro Smart City - Vila Flora". "Arco-Íris" não é cortado.
const BAIRRO = /\b(bairro|jardim|jd|vila|parque|residencial|chacaras|chacara|condominio|loteamento)\.?\s+(.+?)(?=\s*[,;.()]|\s+[-–—]\s+|\s+(?:e|no|na|nos|nas|em|ate|entre|proximo|especialmente|sentido|onde|para|com|que)\b|$)/g;
const CENTRO = /\b(no|na) centro\b(?!\s+de\b)/;

// Lugar com cara de bairro que não é bairro (chave normalizada; vale também para o que vem depois: "Parque Ecológico do Rio").
const NAO_BAIRRO = ['parque ecologico'];
const naoBairro = (chave) => NAO_BAIRRO.some((n) => chave === n || chave.startsWith(`${n} `));

// Lista depois de "Bairros": "Bairros Jardim das Nações, Planalto e Nair Maria". Vai até ponto, parêntese, dois-pontos ou " - ".
const LISTA = /\bbairros:?\s+/g;
const FIM_LISTA = /(?<!\b(?:jd|vl))[.():]|\s+[-–—]\s+/;
const SEPARA_LISTA = /\s*[,;]\s*|\s+e\b\s*/g;
// Depois de "Bairro X - " vem outro nome: "Bairro Nossa Senhora do Monte Serrat – CECAP".
const TRACO = /^\s+[-–—]\s+/;
const COM_PREFIXO = new RegExp(`^(?:${Object.keys(PREFIXO_BAIRRO).join('|')})\\b`);
const PALAVRAS_PREFIXO = Object.keys(PREFIXO_BAIRRO).filter((p) => p !== 'bairro' && p !== 'jd');

// Bairros conhecidos (apelidos, nomes fixos das páginas e cadastro oficial). Nome solto de uma lista só vira
// bairro se for um deles: igual a uma chave conhecida, ou, com UM prefixo só (Jardim, Vila...), igual a uma.
// "Iracema" fica de fora: casa com "Jardim Iracema" e com "Chácaras Iracema".
// ref: { apelidos, nomes } de bairros-apelidos.json; oficiais: nomes de bairros-oficiais.json.
export function conhecidosBairros({ apelidos = {}, nomes = {} } = {}, oficiais = []) {
  const grupo = (k) => (apelidos[k] ? chaveBairro(apelidos[k]) : k);
  // Do site (apelidos e páginas): nome igual vale direto. Do cadastro oficial: só se for o único candidato.
  const doSite = new Set([...Object.keys(apelidos), ...Object.values(apelidos).map(chaveBairro), ...Object.keys(nomes)].filter(Boolean));
  const doCadastro = new Set(oficiais.map(chaveBairro).filter(Boolean));
  return {
    grupo,
    ligar(nome) {
      const k = chaveBairro(nome);
      if (!k || naoBairro(k)) return null;
      if (doSite.has(k)) return nome;
      // candidato: grupo -> nome a guardar. "Bairro X" do cadastro é guardado como "X" (igual à regra BAIRRO).
      const alvos = new Map();
      if (doCadastro.has(k) || doCadastro.has(`bairro ${k}`)) alvos.set(k, nome);
      for (const p of PALAVRAS_PREFIXO) {
        const c = `${p} ${k}`;
        if (doSite.has(c) || doCadastro.has(c)) alvos.set(grupo(c), `${PREFIXO_BAIRRO[p]} ${nome}`);
      }
      return alvos.size === 1 ? [...alvos.values()][0] : null;
    },
  };
}

// Referência lida uma vez de data/referencia (só leitura). Arquivo ausente ou ilegível: lista vazia (nunca lança).
let referencia = null;
let conhecidosPadrao = null;
export function referenciaBairros() {
  if (!referencia) {
    const ler = (arq) => {
      try { return JSON.parse(readFileSync(new URL(`../../data/referencia/${arq}`, import.meta.url), 'utf8')); } catch { return null; }
    };
    const ref = ler('bairros-apelidos.json') || {};
    const of = ler('bairros-oficiais.json') || {};
    const itens = [...(Array.isArray(of.bairros) ? of.bairros : []), ...((of.loteamentos_posteriores && of.loteamentos_posteriores.itens) || [])];
    referencia = { apelidos: ref.apelidos || {}, nomes: ref.nomes || {}, oficiais: itens.map((b) => b && b.nome).filter((n) => typeof n === 'string') };
  }
  return referencia;
}
const padrao = () => conhecidosPadrao || (conhecidosPadrao = conhecidosBairros(referenciaBairros(), referenciaBairros().oficiais));

// Partes da lista com a posição de cada uma no texto. Para no primeiro item que começa com minúscula
// ("e na Prefeitura", "bairros adjacentes"). Item com prefixo (Jardim X) já foi lido pela regra BAIRRO.
function coletarListas(original, base, conhecidos, achados, inicios) {
  for (const ini of [...[...base.matchAll(LISTA)].map((m) => m.index + m[0].length), ...inicios]) {
    const resto = base.slice(ini);
    const corte = resto.search(FIM_LISTA);
    const fim = ini + (corte < 0 ? resto.length : corte);
    let pos = ini;
    for (const sep of [...base.slice(ini, fim).matchAll(SEPARA_LISTA), null]) {
      const ate = sep ? ini + sep.index : fim;
      const parte = original.slice(pos, ate).trim();
      const ehInicio = pos;
      pos = sep ? ate + sep[0].length : fim;
      if (!parte) continue;
      if (!maiuscula(parte[0]) && !digito(parte[0])) break;
      if (COM_PREFIXO.test(base.slice(ehInicio, ate).trim())) continue;
      const nome = conhecidos.ligar(parte.replace(/\s+/g, ' '));
      if (nome) achados.push({ pos: ehInicio, tipo: 'bairro', nome, chave: normalizar(nome), lista: true });
    }
  }
}

const TITULO_ABREVIADO = /\b(?:dr|dra|prof|profa|pe|cel|gal|eng|des|ver|sto|sta|mal|cap|ten|maj)\./gi;

const maiuscula =(c) => !!c && c !== c.toLowerCase();
const digito = (c) => /\d/.test(c || '');

// Onde termina o nome da rua dentro do trecho lido (em caracteres). Nome de rua é feito de palavras que começam com
// maiúscula ou número. "de", "da", "do", "dos", "das" e "e" só continuam o nome quando a palavra seguinte também é de
// nome (e, depois de "e", não é outra via: "Rua A e Avenida B"). Qualquer outra palavra em minúscula é da frase, não do
// nome ("que", "com", "ao", "para", "e a", "e o"...), e encerra o nome ali. Regra geral: nenhuma lista de ruas.
// Duas grafias em minúscula ficam: mês depois da partícula ("Rua 7 de setembro") e a última palavra do trecho depois
// da partícula ("Avenida dos trabalhadores").
const PARTICULAS = new Set(['de', 'da', 'do', 'dos', 'das', 'di', 'del', 'von', 'van']);
const MESES = new Set(['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']);
const ASPAS_FIM = /[”"’'»]+$/;
const deNome = (p) => maiuscula(p[0]) || digito(p[0]);
const soMinusculas = (p) => /^\p{Ll}+$/u.test(p);
const outraVia = (p) => semAcento(p).replace(/\.$/, '') in PREFIXO_RUA;
// plural: o trecho veio de "Ruas"/"Avenidas" ("Avenidas Nove de Julho e dos Migrantes": o "e" separa dois nomes).
export function fimDoNomeDeRua(trecho, plural = false) {
  const palavras = [...String(trecho ?? '').matchAll(/\S+/g)];
  const limpa = (i) => (palavras[i] ? palavras[i][0].replace(ASPAS_FIM, '') : '');
  let fim = 0;
  for (let i = 0; i < palavras.length; i++) {
    const inteira = palavras[i][0];
    const p = limpa(i);
    const baixa = semAcento(p);
    const prox = limpa(i + 1);
    const anterior = i > 0 ? semAcento(palavras[i - 1][0]) : '';
    const ultima = i === palavras.length - 1;
    const nomeAdiante = (q) => deNome(q) && !outraVia(q);
    let aceita;
    if (!p) aceita = false;
    else if (deNome(p) || /^[ªº]+$/.test(p)) aceita = true; // "Prof ª Ana"
    else if (baixa === 'e') aceita = nomeAdiante(prox) || (plural && PARTICULAS.has(semAcento(prox)) && nomeAdiante(limpa(i + 2)));
    else if (PARTICULAS.has(baixa)) aceita = nomeAdiante(prox) || MESES.has(semAcento(prox)) || (i + 2 === palavras.length && soMinusculas(prox));
    else aceita = PARTICULAS.has(anterior) && (MESES.has(baixa) || (ultima && soMinusculas(p)));
    if (!aceita) break;
    fim = palavras[i].index + p.length;
    if (p !== inteira) break; // aspas fechadas: o nome acabou
  }
  return fim;
}

// tracos: posições logo depois de " - " que segue um nome lido (o nome seguinte é lido como item de lista).
// cortar: função que diz onde o nome termina dentro do trecho lido; o que sobra volta a ser lido ("Rua A com a Rua B").
function coletar(re, prefixos, tipo, original, base, achados, tracos = [], cortar = null) {
  re.lastIndex = 0;
  for (let m = re.exec(base); m; m = re.exec(base)) {
    const ini = m.index;
    const fim = ini + m[0].length;
    const t = base.slice(fim).match(TRACO);
    if (t) tracos.push(fim + t[0].length);
    const iniNome = fim - m[2].length;
    let trecho = original.slice(iniNome, fim);
    if (cortar) {
      const n = cortar(trecho, m[1] === 'ruas' || m[1] === 'avenidas');
      if (n < trecho.length) { trecho = trecho.slice(0, n); re.lastIndex = iniNome + n; }
    }
    const nomeOriginal = trecho.trim();
    // Aceita se o prefixo está em maiúscula ("Rua", "Jardim") ou se o nome começa com maiúscula ou número.
    if (!maiuscula(original[ini]) && !maiuscula(nomeOriginal[0]) && !digito(nomeOriginal[0])) continue;
    const plural = m[1] === 'ruas' || m[1] === 'avenidas';
    for (const parte of plural ? nomeOriginal.split(/\s+e\s+/) : [nomeOriginal]) {
      const limpo = parte.trim().replace(/\s+/g, ' ');
      if (limpo.length < 2) continue;
      const prefixo = prefixos[m[1]];
      const nome = prefixo ? `${prefixo} ${limpo}` : limpo;
      if (tipo === 'bairro' && naoBairro(chaveBairro(nome))) continue;
      achados.push({ pos: ini, tipo, nome, chave: normalizar(nome) });
    }
  }
}

// conhecidos: conhecidosBairros(...); padrão: os arquivos de data/referencia.
export function extrairLocais(ementa, conhecidos = padrao()) {
  // "Rua Dr. Barros": o ponto da abreviação vira espaço (mesmo comprimento) para não cortar o nome.
  const semPontoDeTitulo = (s) => s.replace(TITULO_ABREVIADO, (m) => `${m.slice(0, -1)} `);
  const original = semPontoDeTitulo(String(ementa ?? ''));
  const base = semPontoDeTitulo(semAcento(original));
  const achados = [];
  coletar(RUA, PREFIXO_RUA, 'rua', original, base, achados, [], fimDoNomeDeRua);
  const tracos = [];
  coletar(BAIRRO, PREFIXO_BAIRRO, 'bairro', original, base, achados, tracos);
  const c = base.search(CENTRO);
  if (c >= 0) achados.push({ pos: c, tipo: 'bairro', nome: 'Centro', chave: 'centro' });
  coletarListas(original, base, conhecidos, achados, tracos);
  achados.sort((a, b) => a.pos - b.pos);
  const vistos = new Set();
  // Nome solto da lista que cai num bairro já achado ("Nações" com "Jardim das Nações") não repete.
  const grupoDe = (a) => conhecidos.grupo(chaveBairro(a.nome));
  const gruposFixos = new Set(achados.filter((a) => a.tipo === 'bairro' && !a.lista).map(grupoDe));
  return achados
    .filter((a) => {
      const k = `${a.tipo}:${a.chave}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      if (a.lista) {
        const g = grupoDe(a);
        if (gruposFixos.has(g)) return false;
        gruposFixos.add(g);
      }
      return true;
    })
    .map(({ tipo, nome, chave }) => ({ tipo, nome, chave }));
}

// Todas as alternativas começam em limite de palavra; as curtas também terminam nele
// (mato não casa em "formato", poste não casa em "posterior").
const TIPOS = [
  ['buraco', /\b(buraco|tamponamento|cratera)/],
  ['asfalto', /\b(asfalt|pavimenta|recape|paralelepipedo|nivelamento)/],
  ['iluminacao', /\b(ilumina|lampada|postes?\b)/],
  ['limpeza', /\b(limpeza|matos?\b|capina|rocada|entulho)/],
  ['drenagem', /\b(bueiro|boca de lobo|drenagem|galeria pluvial|alagamento)/],
  ['sinalizacao', /\b(sinaliza|lombada|faixa de pedestre|redutor de velocidade|semaforo)/],
  ['arvore', /\b(poda|arvore|galhos)/],
  ['lixo', /\b(coleta de lixo|lixos?\b|conteiner|cacamba|residuos)/],
];

export const TIPOS_NOME = {
  buraco: 'buracos', asfalto: 'asfalto e pavimentação', iluminacao: 'iluminação', limpeza: 'limpeza e mato',
  drenagem: 'bueiros e drenagem', sinalizacao: 'sinalização', arvore: 'poda de árvores', lixo: 'lixo e coleta',
};

export function tiposPedido(ementa) {
  const e = normalizar(ementa);
  return TIPOS.filter(([, re]) => re.test(e)).map(([t]) => t);
}
