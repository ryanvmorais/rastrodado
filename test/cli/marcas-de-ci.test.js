/**
 * @file Testes das marcas que um CI lê no log como instrução: nenhum nome pode levar uma à saída.
 *
 * As marcas daqui trazem uma palavra inventada, que nenhum CI conhece.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { desfazerMarcas, escaparMarcas } from "../../cli/marcas-de-ci.js";
import { montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";
import { gravarArquivos, rodarComando } from "../ajudas/rodar-comando.js";

const [CPF = ""] = montarCpfs(1).map(pontuarCpf);
const NOME = "##[inventada]CPF";

describe("desfazerMarcas", () => {
  for (const { caso, texto, esperado } of [
    { caso: "no começo da linha", texto: "##[inventada]", esperado: "# #[inventada]" },
    { caso: "no meio da linha", texto: "a (##[inventada])", esperado: "a (# #[inventada])" },
    { caso: "com um nome antes do colchete", texto: "##abc[x.y]", esperado: "# #abc[x.y]" },
    { caso: "com um sinal a mais", texto: "###[inventada]", esperado: "## #[inventada]" },
    { caso: "duas na mesma linha", texto: "##[a] ##[b]", esperado: "# #[a] # #[b]" },
    {
      caso: "com um caractere invisível entre os sinais",
      texto: "#\u{200B}#[inventada]",
      esperado: "# \u{200B}#[inventada]",
    },
    {
      caso: "com um caractere invisível antes do colchete",
      texto: "##\u{AD}[inventada]",
      esperado: "# #\u{AD}[inventada]",
    },
    {
      // Não é um caractere de formatação: só outra propriedade do Unicode diz que ele não se vê.
      caso: "com um seletor de variação antes do colchete",
      texto: "##\u{FE0F}[inventada]",
      esperado: "# #\u{FE0F}[inventada]",
    },
    { caso: "dois-pontos no começo", texto: "::inventada::x", esperado: ": :inventada::x" },
    { caso: "dois-pontos depois de espaços", texto: " \t::x::", esperado: " \t: :x::" },
    {
      caso: "dois-pontos depois de um espaço que não quebra a linha",
      texto: "\u{A0}::x::",
      esperado: "\u{A0}: :x::",
    },
    { caso: "dois-pontos na segunda linha", texto: "a\n::x::\n", esperado: "a\n: :x::\n" },
    {
      caso: "dois-pontos com um invisível antes e outro no meio",
      texto: "\u{200B}:\u{2060}:x::",
      esperado: "\u{200B}: \u{2060}:x::",
    },
  ]) {
    it(`desfaz a marca: ${caso}`, () => {
      assert.equal(desfazerMarcas(texto), esperado);
    });
  }

  it("deixa como está o que nenhum CI interpreta", () => {
    const texto = "# Título [1]\n## Seção [2]\ncoluna A (a::b): 2 de CPF\n:x:\n#[a] ##a b[c]\n";
    assert.equal(desfazerMarcas(texto), texto);
  });
});

describe("escaparMarcas", () => {
  it("tira a marca do documento, e o nome lido dele é o mesmo", () => {
    const documento = JSON.stringify({ nome: NOME, outro: "# [a]" });

    const escapado = escaparMarcas(documento);

    assert.ok(documento.includes("##["));
    assert.ok(!escapado.includes("##["));
    assert.deepEqual(JSON.parse(escapado), { nome: NOME, outro: "# [a]" });
  });
});

describe("o comando: nenhuma marca chega ao log", () => {
  it("nem na saída padrão, com o nome de uma coluna", async (t) => {
    const pasta = gravarArquivos(t, { "clientes.csv": `${NOME};Cidade\n${CPF};Recife\n` });

    const { codigo, saida } = await rodarComando(pasta, ["clientes.csv"]);

    assert.equal(codigo, 1);
    assert.ok(saida.includes("coluna A (# #[inventada]CPF): 1 de CPF."), "o nome não saiu");
    assert.ok(!saida.includes("##["));
  });

  it("nem na saída de erro, com o caminho que não existe", async (t) => {
    const { codigo, erro } = await rodarComando(gravarArquivos(t), ["##[inventada].csv"]);

    assert.equal(codigo, 2);
    assert.equal(erro, "Não encontrei # #[inventada].csv.\n");
  });

  it("nem no JSON, em que o nome lido é o da planilha", async (t) => {
    const pasta = gravarArquivos(t, { "clientes.csv": `${NOME};Cidade\n${CPF};Recife\n` });

    const { codigo, saida } = await rodarComando(pasta, ["--json", "clientes.csv"]);

    assert.equal(codigo, 1);
    assert.ok(!saida.includes("##["));
    assert.equal(JSON.parse(saida).arquivos[0].tabelas[0].colunas[0].nome, NOME);
  });
});
