/**
 * @file O nome de um arquivo, de uma aba ou de uma coluna, pronto para ser mostrado.
 *
 * O nome vem de fora e pode trazer qualquer coisa. Um caractere que inverte a ordem faria uma frase
 * da página ser lida de trás para a frente, e um nome de mil letras empurraria o resto da tela. A
 * marcação HTML não é tratada aqui: a tela escreve o nome como texto, e ele aparece como é.
 *
 * Se o nome pode aparecer é outra pergunta, e quem a responde é o `nomes.js` do motor. O do
 * arquivo, que o motor não conhece, passa por essa regra aqui.
 */

// @ts-check

import { nomeDaAba } from "../motor/analise/nomes.js";

// Bastam para reconhecer o nome: o de uma aba tem no máximo 31.
const MAIOR_NOME = 120;

// O que separa palavras vira espaço, e não some: "Nome\nCompleto" não é "NomeCompleto".
const QUEBRAS = /[\t\n\v\f\r\u0085\u2028\u2029]+/g;

const CONTROLE_OU_INVERSAO = /[\p{Cc}\p{Bidi_Control}]/gu;

/**
 * Tira de um nome o que mexeria com o texto em volta dele, sem o cortar: quem precisa achar o
 * arquivo precisa do nome inteiro.
 *
 * @param {string} nome O nome, como veio.
 * @returns {string} O nome numa linha só, sem os caracteres de controle nem os que invertem a ordem
 *   do texto; vazio se não sobrou nada.
 */
export const limparNome = (nome) =>
  nome.replace(QUEBRAS, " ").replace(CONTROLE_OU_INVERSAO, "").trim();

/**
 * Prepara um nome para a tela e para os textos copiados.
 *
 * @param {string} nome O nome, como veio.
 * @returns {string} O nome limpo, e com reticências se foi cortado; vazio se não sobrou nada.
 */
export const prepararNome = (nome) => {
  const limpo = limparNome(nome);
  // Por caractere, e não por posição do texto: um emoji ocupa duas, e o corte o partiria.
  const caracteres = Array.from(limpo);
  return caracteres.length > MAIOR_NOME ? `${caracteres.slice(0, MAIOR_NOME).join("")}…` : limpo;
};

/**
 * Escreve o nome de um arquivo num texto copiado.
 *
 * O motor já decidiu os das abas e os das colunas. O do arquivo, ele não conhece.
 *
 * @param {string} nome O nome, como veio.
 * @param {number} posicao A posição na lista, a partir de 1.
 * @returns {string} O nome, ou a posição se ele traz um dado ou não tem nada que apareça.
 */
export const escreverArquivo = (nome, posicao) => {
  if (nomeDaAba(nome).nomeOmitido !== null) {
    return `arquivo ${posicao} (nome omitido, porque contém um dos dados procurados)`;
  }
  return prepararNome(nome) || `arquivo ${posicao}`;
};
