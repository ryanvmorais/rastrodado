/**
 * @file Testes da comparação com o segundo leitor de XLSX.
 *
 * Quem compara é o `lerPartes`, em todo XLSX que um teste lê por inteiro, seja qual for o tema
 * dele. Aqui se prova que a comparação roda e que acusa a célula lida errado ou perdida.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { FOLHA, lerPartes } from "../ajudas/ler-xlsx.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";
import { conferirComOSegundo } from "../ajudas/segundo-leitor.js";

/** @import { Leitura } from "../ajudas/juntar-eventos.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

const DIFERENTES = {
  name: "AssertionError",
  message: /^o segundo leitor não deu as mesmas células/,
};

const PARTES = partesComAbas([
  {
    nome: "Um",
    conteudo: montarFolha(
      `<row r="1">${celulaDeTexto("A1", "Ana")}<c r="B1"><v>31</v></c><c r="C1" t="b"><v>1</v></c></row>` +
        `<row r="2">${celulaDeTexto("A2", "Beto")}<c r="C2" t="e"><v>#N/A</v></c></row>`,
    ),
  },
  { nome: "Dois", conteudo: montarFolha('<row r="1"><c r="A1"><v>7</v></c></row>') },
]);

describe("a comparação com o segundo leitor", () => {
  const blob = new Blob([montarZip(PARTES)]);

  it("aceita a leitura certa", async () => {
    await conferirComOSegundo(blob, await juntarEventos(lerPlanilha(blob)));
  });

  for (const { caso, estragar } of [
    {
      caso: "uma célula perdida",
      estragar: (/** @type {Leitura} */ { tabelas }) => {
        tabelas[0]?.todas[0]?.posicoes.pop();
        tabelas[0]?.todas[0]?.valores.pop();
      },
    },
    {
      caso: "uma linha perdida",
      estragar: (/** @type {Leitura} */ { tabelas }) => tabelas[0]?.todas.pop(),
    },
    {
      caso: "uma aba perdida",
      estragar: (/** @type {Leitura} */ { tabelas }) => tabelas.pop(),
    },
    {
      caso: "um número lido como texto",
      estragar: (/** @type {Leitura} */ { tabelas }) =>
        tabelas[0]?.todas[0]?.valores.splice(1, 1, "31"),
    },
    {
      caso: "um erro lido como texto",
      estragar: (/** @type {Leitura} */ { tabelas }) =>
        tabelas[0]?.todas[1]?.valores.splice(1, 1, "#N/A"),
    },
    {
      caso: "uma célula na coluna vizinha",
      estragar: (/** @type {Leitura} */ { tabelas }) =>
        tabelas[0]?.todas[1]?.posicoes.splice(1, 1, 2),
    },
    {
      caso: "uma linha com outro número",
      estragar: (/** @type {Leitura} */ { tabelas }) => {
        const linha = tabelas[0]?.todas[1];
        if (linha) linha.numero = 3;
      },
    },
    {
      caso: "uma aba com outro nome",
      estragar: (/** @type {Leitura} */ { tabelas }) => {
        if (tabelas[1]) tabelas[1].inicio.nome = "Três";
      },
    },
  ]) {
    it(`acusa ${caso}`, async () => {
      const leitura = await juntarEventos(lerPlanilha(blob));
      estragar(leitura);
      await assert.rejects(conferirComOSegundo(blob, leitura), DIFERENTES);
    });
  }
});

describe("a leitura das partes de um XLSX nos testes", () => {
  /**
   * Troca as linhas da primeira aba.
   *
   * @param {string} linhas Os elementos `row`.
   * @returns {Parte[]} As partes.
   */
  const comLinhas = (linhas) =>
    PARTES.map((parte) =>
      parte.nome === FOLHA ? { ...parte, conteudo: montarFolha(linhas) } : parte,
    );

  it("passa pela comparação, e a diferença só é aceita se foi declarada", async () => {
    // O segundo leitor acrescenta a hora a uma data por extenso.
    const comData = comLinhas('<row r="1"><c r="A1" t="d"><v>2025-01-02</v></c></row>');
    await assert.rejects(lerPartes(comData), DIFERENTES);
    assert.equal((await lerPartes(comData, {}, { segundoLeitor: "difere" })).recusa, null);
  });

  it("reprova a diferença declarada que não existe", async () => {
    await assert.rejects(lerPartes(PARTES, {}, { segundoLeitor: "difere" }), {
      message: "Missing expected rejection: os dois leitores dão o mesmo",
    });
  });

  it("não compara o que ficou incompleto, nem aceita uma diferença declarada ali", async () => {
    const cortada = comLinhas(`<row r="1">${celulaDeTexto("A1", "Ana")}</row><row r="x"/>`);
    const { tabelas } = await lerPartes(cortada);
    assert.equal(tabelas.length, 2);
    assert.equal(tabelas[0]?.fim.completa, false);
    await assert.rejects(lerPartes(cortada, {}, { segundoLeitor: "difere" }), {
      message: "sem a leitura inteira, não há o que comparar",
    });
  });
});
