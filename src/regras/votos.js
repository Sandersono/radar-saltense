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
  if (/^moco?es|^mocao/.test(r)) return 'mocao';
  if (/^(projeto de )?emenda a lei organica/.test(r)) return 'organica';
  if (/^(sub)?emenda/.test(r)) return 'emenda';
  // Subemenda ou emenda citada no fim do rótulo ("Projeto de Lei 11/2025 Subemenda") não é projeto de lei
  if (/\bsubemenda\b|\bemendas?\s*$/.test(r)) return 'emenda';
  if (/^projeto de lei complementar/.test(r)) return 'complementar';
  if (/^projeto de lei\b/.test(r)) return 'lei';
  if (/^projeto de decreto legislativo/.test(r)) return 'decreto';
  if (/^projeto de resolucao/.test(r)) return 'resolucao';
  return 'outros';
}

export const chaveProjeto = (rotulo) => normalizar(rotulo);

// Slug de até 80 caracteres, sufixo incluído; repetido ganha -2, -3... na ordem da primeira votação e nunca colide com outro slug já usado.
export function slugsDosProjetos(projetos) {
  const primeira = (p) => (p.eventos || []).map((e) => e.data).filter(Boolean).sort()[0] || '9999';
  const ordem = [...projetos].sort((a, b) => primeira(a).localeCompare(primeira(b)) || a.rotulo.localeCompare(b.rotulo));
  const emUso = new Set();
  const saida = new Map();
  for (const p of ordem) {
    const base = slug(p.rotulo) || 'votacao';
    let n = 1;
    let s;
    do {
      const sufixo = n === 1 ? '' : `-${n}`;
      s = base.slice(0, 80 - sufixo.length).replace(/-+$/, '') || 'votacao';
      s += sufixo;
      n++;
    } while (emUso.has(s));
    emUso.add(s);
    saida.set(p.rotulo, s);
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

// Matéria de dois terços (opcoes.exigeDoisTercos): o presidente vota como os demais, sem dedução.
export function votosDoEvento(e, presenca, mesa, opcoes = {}) {
  const contra = e.contra || [];
  const ausentes = e.ausentes || [];
  const unanimidade = /unanim/i.test(e.resultado || '') && !contra.length;
  const base = { aFavor: [], contra, ausentes, faltaramSessao: [], presidiu: null, unanimidade };
  if (/comiss/i.test(e.resultado || '')) return { situacao: 'comissao', ...base };
  const marcas = marcasDoDia(presenca, e.data);
  if (!marcas.size) return { situacao: 'sem-presenca', ...base };
  const fora = new Set([...contra, ...ausentes]);
  const presidente = opcoes.exigeDoisTercos ? null : presidenteEm(mesa, e.data);
  const presidiu = presidente && marcas.get(presidente) === 'P' && !fora.has(presidente) ? presidente : null;
  const aFavor = [...marcas].filter(([id, m]) => m === 'P' && !fora.has(id) && id !== presidiu).map(([id]) => id);
  const faltaramSessao = [...marcas].filter(([id, m]) => m !== 'P' && !fora.has(id)).map(([id]) => id);
  return { situacao: 'completa', ...base, aFavor, faltaramSessao, presidiu };
}
