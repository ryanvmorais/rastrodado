/**
 * @file Testes dos dois README: o `README.md`, em português, e o `README.en.md`, em inglês.
 *
 * Os dois têm as mesmas seções, na mesma ordem, e a linha que leva ao outro idioma logo abaixo do
 * título. A lista de seções está escrita aqui, em pares: comparar só os níveis dos títulos deixaria
 * passar duas seções trocadas de lugar. O teste não confere a tradução.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerVersionados } from "./ajudas/arquivos-versionados.js";

const { arquivos, pulo } = lerVersionados();

// Cada linha é uma seção: o título em português e o mesmo título em inglês.
const SECOES = [
  [
    '# <img align="absmiddle" alt="Logotipo do Rastrodado: três colunas de uma planilha, com a do meio em destaque" src="public/favicon.svg" width="30"> Rastrodado',
    '# <img align="absmiddle" alt="Rastrodado logo: three spreadsheet columns, with the middle one highlighted" src="public/favicon.svg" width="30"> Rastrodado',
  ],
  ["## O que ele faz", "## What it does"],
  ["### O que ele garante", "### What you can rely on"],
  ["## Início rápido", "## Quick start"],
  ["### A partir de um clone", "### From a clone"],
  ["### Na linha de comando", "### On the command line"],
  ["## Rastrodado e outras ferramentas", "## Rastrodado and other tools"],
  ["## Escopo e limitações", "## Scope and limitations"],
  ["## Desenvolvimento", "## Development"],
  ["## Licença", "## License"],
];

// O que cada README tem de trazer: as seções no idioma dele e a linha que leva ao outro.
const READMES = [
  {
    caminho: "README.md",
    secoes: SECOES.map(([portugues]) => portugues),
    idioma: "**Português (Brasil)** · [English](README.en.md)",
  },
  {
    caminho: "README.en.md",
    secoes: SECOES.map(([, ingles]) => ingles),
    idioma: "**English** · [Português (Brasil)](README.md)",
  },
];

/**
 * Separa as linhas de um Markdown que não estão em bloco de código: num bloco `bash`, o
 * comentário começa com `#` e pareceria um título.
 *
 * @param {string} texto O Markdown.
 * @returns {string[]} As linhas de fora dos blocos, sem as vazias.
 */
const linhasDeTexto = (texto) =>
  texto
    .replace(/^```[\s\S]*?^```$/gm, "")
    .split("\n")
    .filter((linha) => linha.trim() !== "");

/**
 * Lê um README do índice do Git, que é o que o commit vai levar: um README adicionado sem o outro
 * reprova.
 *
 * @param {string} caminho O caminho relativo à raiz.
 * @returns {string[]} As linhas de texto.
 * @throws {assert.AssertionError} Se o arquivo não está no índice.
 */
const lerReadme = (caminho) => {
  const arquivo = arquivos.find((versionado) => versionado.caminho === caminho);
  assert.ok(arquivo, `${caminho} não está versionado`);
  return linhasDeTexto(arquivo.conteudo.toString("utf8"));
};

describe("README nos dois idiomas", () => {
  for (const { caminho, secoes, idioma } of READMES) {
    it(`${caminho} tem as seções combinadas, na ordem`, { skip: pulo }, () => {
      const titulos = lerReadme(caminho).filter((linha) => /^#{1,6} /.test(linha));
      assert.deepEqual(titulos, secoes);
    });

    it(`${caminho} leva ao outro idioma logo abaixo do título`, { skip: pulo }, () => {
      assert.deepEqual(lerReadme(caminho).slice(0, 2), [secoes[0], idioma]);
    });
  }
});
