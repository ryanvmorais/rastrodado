/**
 * @file Testes da entrada da análise: um item por arquivo, a recusa e os avisos do leitor levados
 * adiante, e a lista do que foi procurado.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarPlanilhas } from "../../public/js/motor/analise/analisar-planilhas.js";
import { BlobControlado } from "../ajudas/blob-controlado.js";
import { analisarCsv, analisarUm, juntarAnalise } from "../ajudas/juntar-analise.js";
import { montarCpfs } from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

describe("os itens", () => {
  it("são um por arquivo, na ordem da lista, também com um recusado no meio", async () => {
    const { itens } = await juntarAnalise([
      new Blob([`documento\n${montarCpfs(2).join("\n")}\n`]),
      new Blob(["%PDF-1.7\n"]),
      new Blob([]),
      new Blob(["idade\n31\n"]),
    ]);
    const resumo = itens.map((item) =>
      item.tipo === "recusa"
        ? item
        : item.tabelas.map(({ colunas }) => colunas.map(({ achados }) => achados.length)),
    );
    assert.deepEqual(resumo, [
      [[1]],
      { tipo: "recusa", arquivo: 2, motivo: "tipo-desconhecido" },
      { tipo: "recusa", arquivo: 3, motivo: "vazio" },
      [[0]],
    ]);
  });

  it("são só o do conjunto se não há arquivos", async () => {
    const nenhum = { total: 0, parcial: false };
    assert.deepEqual(await juntarAnalise([]), {
      itens: [],
      conjunto: {
        tipo: "conjunto",
        arquivos: 0,
        recusados: 0,
        procurados: ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
        distintos: { cpf: nenhum, cnpj: nenhum, email: nenhum, telefone: nenhum },
        pessoas: { base: null, total: null, linhasForaDaBase: 0 },
        avisos: [],
      },
    });
  });

  it("só fazem o arquivo ser lido quando são pedidos", async () => {
    const bytes = new TextEncoder().encode("idade\n31\n");
    const segundo = new BlobControlado([bytes]);
    const itens = analisarPlanilhas([new Blob([bytes]), segundo]);
    await itens.next();
    assert.equal(segundo.entregues, 0);
    await itens.next();
    assert.equal(segundo.entregues, 1);
    assert.equal(segundo.abertas, 0);
  });

  it("trazem os tipos procurados, também sem nada achado", async () => {
    const item = await analisarUm(new Blob(["idade\n31\n42\n"]));
    assert.deepEqual(item, {
      tipo: "planilha",
      arquivo: 1,
      procurados: ["cpf", "cpf-mascarado", "cnpj", "email", "telefone"],
      tabelas: [
        {
          aba: 1,
          nome: null,
          nomeOmitido: null,
          oculta: false,
          cabecalho: "achado",
          completa: true,
          totalDeLinhas: 2,
          colunas: [
            {
              posicao: 1,
              nome: "idade",
              nomeOmitido: null,
              oculta: false,
              preenchidas: 2,
              achados: [],
              coincidencias: 0,
            },
          ],
          foraDosDados: [],
          avisos: [],
        },
      ],
      distintos: {
        cpf: { total: 0, parcial: false },
        cnpj: { total: 0, parcial: false },
        email: { total: 0, parcial: false },
        telefone: { total: 0, parcial: false },
      },
      pessoas: { base: null, total: null, linhasForaDaBase: 0 },
      avisos: [],
    });
  });
});

describe("o que o leitor avisou", () => {
  it("chega ao arquivo e à tabela", async () => {
    const conteudo = montarFolha(
      `<row r="1">${celulaDeTexto("A1", "idade")}${celulaDeTexto("B1", "soma")}</row>` +
        '<row r="2"><c r="A2"><v>31</v></c><c r="B2"><f>1+1</f></c></row>',
    );
    const { tabelas, avisos } = await analisarUm(
      new Blob([
        montarZip(
          partesComAbas([
            { nome: "Dados", conteudo },
            { nome: "Gráfico", conteudo: "<chartsheet/>", tipo: "chartsheet" },
          ]),
        ),
      ]),
    );
    assert.deepEqual(avisos, [{ codigo: "aba-nao-lida", aba: 2, motivo: "grafico" }]);
    assert.deepEqual(
      tabelas.map((tabela) => tabela.avisos),
      [[{ codigo: "formula-sem-resultado", aba: 1, quantidade: 1 }]],
    );
  });

  it("deixa incompleta a tabela em que faltou algo, com o que foi lido", async () => {
    const linhas = montarCpfs(2).map((cpf) => `${cpf};${"x".repeat(20)}`);
    const texto = ["documento;nota", ...linhas].join("\n");
    const inteira = await analisarCsv(texto);
    const cortada = await analisarCsv(texto, { caracteresPorCelula: 15 });
    assert.deepEqual([inteira.completa, inteira.avisos], [true, []]);
    assert.deepEqual(
      [cortada.completa, cortada.avisos],
      [false, [{ codigo: "celula-cortada", aba: 1, quantidade: 2 }]],
    );
    assert.deepEqual(
      cortada.colunas.map(({ preenchidas }) => preenchidas),
      [2, 2],
    );
    const [daCortada, daInteira] = [cortada, inteira].map(({ colunas }) => colunas[0]?.achados[0]);
    assert.deepEqual(daInteira?.distintos, { total: 2, parcial: false });
    assert.deepEqual(daCortada, { ...daInteira, distintos: { total: 2, parcial: true } });
  });
});
