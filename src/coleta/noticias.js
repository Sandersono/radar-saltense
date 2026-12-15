import { baixar } from './http.js';
import { lerNoticias, MAX_NOTICIAS, SITE_PREFEITURA } from '../regras/noticias.js';

const API = `${SITE_PREFEITURA}wp-json/wp/v2/posts?per_page=${MAX_NOTICIAS}&_fields=date,title,link`;

export async function coletarNoticias() {
  const itens = lerNoticias(JSON.parse((await baixar(API, { rotulo: 'Notícias da Prefeitura' })).toString('utf8')));
  if (!itens.length) throw new Error('a lista de notícias veio vazia (o site da Prefeitura mudou?)');
  return { coletadoEm: new Date().toISOString(), itens };
}
