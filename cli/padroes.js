/**
 * @file Os padrões do `--ignorar`.
 *
 * São próprios porque o `path.matchesGlob`, do Node, não casa com o que está numa pasta oculta e lê
 * os colchetes de um nome como sintaxe. Na dúvida, um padrão casa de menos: o arquivo é lido, e a
 * pessoa recebe o aviso de que o padrão não serviu para nada.
 */

// @ts-check

import { sep } from "node:path";

/**
 * Traduz o trecho de um padrão que vale por um nome, entre duas barras.
 *
 * @param {string} nome O trecho.
 * @returns {string} A expressão, que nunca casa com um nome vazio nem passa de uma barra.
 */
const traduzirNome = (nome) => {
  const traduzido = nome.replace(/\*+|[?\\^$.+()[\]{}|]/g, (trecho) => {
    if (trecho === "?") return "[^/]";
    return trecho.startsWith("*") ? "[^/]*" : `\\${trecho}`;
  });
  return `(?=[^/])${traduzido}`;
};

/**
 * Prepara um padrão.
 *
 * `*` vale por qualquer trecho de um nome, `?` por um caractere e `**`, sozinho entre as barras,
 * por qualquer número de pastas. O resto vale por si mesmo, e a caixa das letras conta. Sem uma
 * barra no meio, o padrão vale em qualquer pasta; com ela, a partir da pasta atual. Terminado em
 * barra, vale pela pasta inteira.
 *
 * @param {string} texto O padrão, como foi escrito.
 * @returns {(caminho: string) => boolean} Diz se um caminho casa com ele. O caminho vem com `/`, a
 *   partir da pasta atual, e o de uma pasta termina em `/`: ela só casa se tudo dentro dela casa.
 */
export const criarPadrao = (texto) => {
  // No Windows, a barra invertida não cabe num nome: quem a escreve quer dizer a outra.
  const padrao = sep === "\\" ? texto.replaceAll("\\", "/") : texto;
  const ehPasta = padrao.endsWith("/");
  const corpo = ehPasta ? padrao.slice(0, -1) : padrao;
  const comeco = corpo.includes("/") ? "" : "(?:.*/)?";
  const partes = corpo
    .replace(/^\.\//, "")
    .split("/")
    .map((nome, i, { length }) => {
      const ultimo = i === length - 1;
      if (nome !== "**") return `${traduzirNome(nome)}${ultimo ? "" : "/"}`;
      return ultimo ? ".*" : "(?:[^/]+/)*";
    });
  // Com o `s`, o ponto casa também com a quebra de linha, que cabe num nome fora do Windows.
  const expressao = new RegExp(`^${comeco}${partes.join("")}${ehPasta ? "/" : "$"}`, "su");
  return (caminho) => expressao.test(caminho);
};
