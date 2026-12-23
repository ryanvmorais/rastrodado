/**
 * @file Testes das partes ocultas de um XLSX: são lidas como as outras, e a aba e a coluna saem
 * marcadas.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { unicaTabela } from "../ajudas/ler-csv.js";
import { comValores, FOLHA, lerPartes } from "../ajudas/ler-xlsx.js";
import { celulaDeTexto, montarFolha, partesComAbas, partesDoXlsx } from "../ajudas/montar-xlsx.js";

/** @import { Limites } from "../../public/js/motor/planilha/limites.js" */
/** @import { TabelaJunta } from "../ajudas/juntar-eventos.js" */

// Um cabeçalho de quatro colunas e uma linha de dados.
const LINHAS =
  `<row r="1">${celulaDeTexto("A1", "nome")}${celulaDeTexto("B1", "idade")}` +
  `${celulaDeTexto("C1", "nota")}${celulaDeTexto("D1", "cidade")}</row>` +
  `<row r="2">${celulaDeTexto("A2", "Ana")}<c r="B2"><v>31</v></c><c r="C2"><v>7</v></c>` +
  `${celulaDeTexto("D2", "Recife")}</row>`;
const LINHA_DE_DADOS = comValores(2, { 1: "Ana", 2: 31, 3: 7, 4: "Recife" });

/**
 * Lê uma aba com as colunas descritas antes das linhas.
 *
 * @param {string} colunas Os elementos `col`.
 * @param {string} [linhas] Os elementos `row`.
 * @param {Partial<Limites>} [reducoes] Limites menores.
 * @returns {Promise<TabelaJunta>} A tabela.
 */
const lerComColunas = async (colunas, linhas = LINHAS, reducoes = {}) => {
  const conteudo = montarFolha(linhas, "", `<cols>${colunas}</cols>`);
  return unicaTabela(await lerPartes(partesDoXlsx({ [FOLHA]: conteudo }), reducoes));
};

/**
 * Lista as colunas da tabela marcadas como ocultas.
 *
 * @param {TabelaJunta} tabela A tabela.
 * @returns {number[]} As posições.
 */
const ocultasDe = ({ inicio }) =>
  inicio.colunas.filter(({ oculta }) => oculta).map(({ posicao }) => posicao);

describe("as abas ocultas", () => {
  it("são lidas como as outras e saem marcadas", async () => {
    const conteudo = montarFolha(LINHAS);
    const { tabelas } = await lerPartes(
      partesComAbas([
        { nome: "Sem estado", conteudo },
        { nome: "Visível", conteudo, estado: "visible" },
        { nome: "Oculta", conteudo, estado: "hidden" },
        { nome: "Só por programa", conteudo, estado: "veryHidden" },
      ]),
    );
    assert.deepEqual(
      tabelas.map(({ inicio, linhas }) => ({ nome: inicio.nome, oculta: inicio.oculta, linhas })),
      [
        { nome: "Sem estado", oculta: false, linhas: [LINHA_DE_DADOS] },
        { nome: "Visível", oculta: false, linhas: [LINHA_DE_DADOS] },
        { nome: "Oculta", oculta: true, linhas: [LINHA_DE_DADOS] },
        { nome: "Só por programa", oculta: true, linhas: [LINHA_DE_DADOS] },
      ],
    );
  });
});

describe("as colunas ocultas", () => {
  for (const { caso, colunas, ocultas } of [
    { caso: "uma", colunas: '<col min="2" max="2" hidden="1"/>', ocultas: [2] },
    { caso: "uma faixa", colunas: '<col min="2" max="3" hidden="1"/>', ocultas: [2, 3] },
    {
      caso: "a outra forma do valor",
      colunas: '<col min="1" max="1" hidden="true"/>',
      ocultas: [1],
    },
    { caso: "a largura zero", colunas: '<col min="4" max="4" width="0"/>', ocultas: [4] },
    {
      caso: "faixas fora de ordem",
      colunas: '<col min="4" max="4" hidden="1"/><col min="2" max="2" hidden="1"/>',
      ocultas: [2, 4],
    },
    {
      caso: "faixas sobrepostas",
      colunas: '<col min="1" max="4" width="9"/><col min="2" max="2" hidden="1"/>',
      ocultas: [2],
    },
    {
      caso: "uma faixa que vai até o fim da planilha",
      colunas: '<col min="3" max="16384" hidden="1"/>',
      ocultas: [3, 4],
    },
    {
      caso: "uma faixa que passa do fim da planilha",
      colunas: '<col min="4" max="99999999999" hidden="1"/>',
      ocultas: [4],
    },
  ]) {
    it(`são lidas como as outras e saem marcadas: ${caso}`, async () => {
      const tabela = await lerComColunas(colunas);
      assert.deepEqual(ocultasDe(tabela), ocultas);
      assert.deepEqual(tabela.linhas, [LINHA_DE_DADOS]);
      assert.deepEqual(tabela.fim.ocultasAlemDoCabecalho, []);
      assert.deepEqual(tabela.fim.avisos, []);
    });
  }

  for (const { caso, colunas } of [
    { caso: "a que só tem largura", colunas: '<col min="2" max="2" width="9.5"/>' },
    { caso: "a que diz que não é", colunas: '<col min="2" max="2" hidden="0" width="9"/>' },
    { caso: "a que diz por extenso", colunas: '<col min="2" max="2" hidden="false"/>' },
    { caso: "a sem começo", colunas: '<col max="4" hidden="1"/>' },
    { caso: "a sem fim", colunas: '<col min="2" hidden="1"/>' },
    { caso: "a que começa no zero", colunas: '<col min="0" max="4" hidden="1"/>' },
    { caso: "a que começa antes do zero", colunas: '<col min="-2" max="4" hidden="1"/>' },
    { caso: "a que acaba antes do começo", colunas: '<col min="2" max="-1" hidden="1"/>' },
    { caso: "a que não tem números", colunas: '<col min="x" max="y" hidden="1"/>' },
  ]) {
    it(`não incluem ${caso}`, async () => {
      // Com a vizinha oculta: sem ela, a lista vazia não diria se as colunas foram lidas.
      // Com quatro colunas no máximo, uma faixa contada a partir do fim cairia dentro da tabela.
      const tabela = await lerComColunas(`${colunas}<col min="3" max="3" hidden="1"/>`, LINHAS, {
        colunas: 4,
      });
      assert.deepEqual(ocultasDe(tabela), [3]);
      assert.deepEqual(tabela.linhas, [LINHA_DE_DADOS]);
    });
  }

  it("são as da própria aba", async () => {
    const { tabelas } = await lerPartes(
      partesComAbas([
        {
          nome: "Um",
          conteudo: montarFolha(LINHAS, "", '<cols><col min="2" max="2" hidden="1"/></cols>'),
        },
        { nome: "Dois", conteudo: montarFolha(LINHAS) },
      ]),
    );
    assert.deepEqual(tabelas.map(ocultasDe), [[2], []]);
  });

  it("com dados além do cabeçalho saem no fim da tabela, em ordem e uma vez", async () => {
    const acima = '<row r="1"><c r="H1"><v>1</v></c></row>';
    const nomes =
      celulaDeTexto("A2", "nome") + celulaDeTexto("B2", "idade") + celulaDeTexto("C2", "cidade");
    const cabecalho = `<row r="2">${nomes}</row>`;
    const dados = [
      '<c r="B3"><v>31</v></c><c r="E3"><v>1</v></c><c r="F3"><v>1</v></c>',
      '<c r="B4"><v>32</v></c><c r="D4"><v>1</v></c><c r="E4"><v>1</v></c><c r="F4"><v>1</v></c>',
    ].map((celulas, i) => `<row r="${i + 3}">${celulas}</row>`);
    const tabela = await lerComColunas(
      // A coluna E tem dados e está à vista, e a G está oculta e vazia.
      '<col min="2" max="4" hidden="1"/><col min="6" max="8" hidden="1"/>',
      acima + cabecalho + dados.join(""),
      // As duas primeiras linhas decidem o cabeçalho, e as de dados chegam depois dele.
      { linhasDoCabecalho: 2 },
    );
    assert.equal(tabela.inicio.linhaDoCabecalho, 2);
    assert.deepEqual(ocultasDe(tabela), [2, 3]);
    assert.deepEqual(tabela.fim.ocultasAlemDoCabecalho, [4, 6, 8]);
  });
});

describe("as linhas ocultas", () => {
  it("entram nos dados como as outras", async () => {
    const { linhas, fim } = unicaTabela(
      await lerPartes(
        partesDoXlsx({
          [FOLHA]: montarFolha(
            `<row r="1">${celulaDeTexto("A1", "nome")}${celulaDeTexto("B1", "idade")}</row>` +
              `<row r="2">${celulaDeTexto("A2", "Ana")}<c r="B2"><v>31</v></c></row>` +
              `<row r="3" hidden="1">${celulaDeTexto("A3", "Beto")}<c r="B3"><v>32</v></c></row>` +
              `<row r="4" ht="0" customHeight="1">${celulaDeTexto("A4", "Caio")}</row>` +
              `<row r="5">${celulaDeTexto("A5", "Davi")}<c r="B5"><v>34</v></c></row>`,
            '<autoFilter ref="A1:B5"/>',
          ),
        }),
      ),
    );
    assert.deepEqual(linhas, [
      comValores(2, { 1: "Ana", 2: 31 }),
      comValores(3, { 1: "Beto", 2: 32 }),
      comValores(4, { 1: "Caio" }),
      comValores(5, { 1: "Davi", 2: 34 }),
    ]);
    assert.deepEqual(fim.avisos, []);
  });
});
