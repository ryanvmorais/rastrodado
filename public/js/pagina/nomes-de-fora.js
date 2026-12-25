/**
 * @file O nome de um arquivo, de uma aba ou de uma coluna, pronto para ser mostrado.
 *
 * O nome vem de fora e pode trazer qualquer coisa. Um caractere que inverte a ordem faria uma frase
 * da página ser lida de trás para a frente, e um nome de mil letras empurraria o resto da tela. A
 * marcação HTML não é tratada aqui: a tela escreve o nome como texto, e ele aparece como é.
 *
 * Se o nome pode aparecer é outra pergunta, e quem a responde é o `nomes.js` do motor.
 */

// @ts-check

// Bastam para reconhecer o nome: o de uma aba tem no máximo 31.
const MAIOR_NOME = 120;

// O que separa palavras vira espaço, e não some: "Nome\nCompleto" não é "NomeCompleto".
const QUEBRAS = /[\t\n\v\f\r\u0085\u2028\u2029]+/g;

const CONTROLE_OU_INVERSAO = /[\p{Cc}\p{Bidi_Control}]/gu;

/**
 * Prepara um nome para a tela e para o resumo.
 *
 * @param {string} nome O nome, como veio.
 * @returns {string} O nome numa linha só, sem os caracteres de controle nem os que invertem a ordem
 *   do texto, e com reticências se foi cortado; vazio se não sobrou nada.
 */
export const prepararNome = (nome) => {
  const limpo = nome.replace(QUEBRAS, " ").replace(CONTROLE_OU_INVERSAO, "").trim();
  // Por caractere, e não por posição do texto: um emoji ocupa duas, e o corte o partiria.
  const caracteres = Array.from(limpo);
  return caracteres.length > MAIOR_NOME ? `${caracteres.slice(0, MAIOR_NOME).join("")}…` : limpo;
};
