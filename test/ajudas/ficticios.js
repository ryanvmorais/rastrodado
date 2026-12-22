/**
 * @file Os CPFs e CNPJs fictícios que o repositório aceita.
 *
 * São os únicos documentos com dígitos verificadores corretos que podem aparecer inteiros num
 * arquivo versionado: o `test/dados-pessoais.test.js` reprova qualquer outro. Os quatro são
 * números usados como exemplo em documentação. Um número novo só entra aqui se também for de
 * exemplo: um inventado na hora pode ser o de alguém.
 */

// @ts-check

/** Os números aceitos, por tipo de documento e com a pontuação de costume. */
export const FICTICIOS = {
  CPF: ["123.456.789-09", "111.444.777-35"],
  CNPJ: ["11.222.333/0001-81", "12.ABC.345/01DE-35"],
};
