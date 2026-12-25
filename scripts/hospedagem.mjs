/**
 * @file As regras da hospedagem que o servidor local e os testes têm em comum: que arquivos vão ao
 * ar, em que endereço cada um responde e com que cabeçalhos.
 *
 * Só o `arquivosServidos` lê o disco; o resto recebe o texto já lido.
 */

// @ts-check

import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

/** O arquivo dos cabeçalhos, na raiz de `public/`. A plataforma o lê e não o serve. */
export const ARQUIVO_DE_CABECALHOS = "_headers";

// A única regra aceita: vale para toda resposta.
const REGRA = "/*";

// Recuado, como todo cabeçalho abaixo da regra dele.
const CABECALHO = /^\s+([a-z][a-z-]*):\s+(\S.*)$/i;

/**
 * Lista os arquivos que vão ao ar.
 *
 * @param {string} pasta A pasta servida.
 * @returns {string[]} Os caminhos a partir dela, com `/`, em ordem alfabética.
 */
export const arquivosServidos = (pasta) =>
  readdirSync(pasta, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => relative(pasta, join(item.parentPath, item.name)).replaceAll(sep, "/"))
    .filter((arquivo) => arquivo !== ARQUIVO_DE_CABECALHOS)
    .sort();

/**
 * Diz em que endereço um arquivo responde. A plataforma tira o `.html` e redireciona quem o pede.
 *
 * @param {string} arquivo O caminho, como o `arquivosServidos` o devolve.
 * @returns {string} O endereço a partir da raiz, com a barra do começo.
 */
export const enderecoDe = (arquivo) =>
  arquivo === "index.html" ? "/" : `/${arquivo.replace(/\.html$/, "")}`;

/**
 * Diz a origem pública da página. Ela tem uma fonte só, a rota que a põe no ar (ADR-4 da spec 005).
 *
 * @param {{ routes: [{ pattern: string }] }} configuracao O `wrangler.json`, já lido.
 * @returns {string} A origem, sem a barra do fim. Com o `enderecoDe`, é o endereço completo.
 */
export const origemPublica = ({ routes: [{ pattern }] }) => `https://${pattern}`;

/**
 * Lê os cabeçalhos do `_headers`: comentários, uma regra para tudo e os cabeçalhos dela.
 *
 * O formato da plataforma aceita mais do que isso, e a linha que ela não entende é ignorada, com um
 * aviso só no log do deploy. Aqui, tudo o que não é o que o arquivo usa é erro.
 *
 * @param {string} texto O conteúdo do arquivo.
 * @returns {Map<string, string>} O valor de cada cabeçalho, com o nome como está escrito.
 * @throws {Error} Se uma linha não é entendida, se um cabeçalho se repete ou se não há nenhum.
 */
export const lerCabecalhos = (texto) => {
  /** @type {Map<string, string>} */
  const cabecalhos = new Map();
  /** @type {Set<string>} */
  const vistos = new Set();
  let naRegra = false;

  for (const [indice, linha] of texto.split("\n").entries()) {
    if (linha.trim() === "" || linha.trimStart().startsWith("#")) continue;
    if (linha === REGRA && !naRegra) {
      naRegra = true;
      continue;
    }
    const [, nome = "", valor = ""] = (naRegra && CABECALHO.exec(linha)) || [];
    if (nome === "") throw new Error(`_headers, linha ${indice + 1}: não entendida: ${linha}`);
    // Repetido, a plataforma juntaria os dois valores num só. O nome não distingue maiúsculas.
    if (vistos.has(nome.toLowerCase())) {
      throw new Error(`_headers, linha ${indice + 1}: ${nome} repetido`);
    }
    vistos.add(nome.toLowerCase());
    cabecalhos.set(nome, valor.trimEnd());
  }

  if (cabecalhos.size === 0) throw new Error("_headers: nenhum cabeçalho");
  return cabecalhos;
};
