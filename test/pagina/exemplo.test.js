/**
 * @file Testes da planilha de exemplo: o resultado dela é o do trecho que a página inicial mostra,
 * e outro leitor de XLSX também a abre.
 *
 * O trecho é HTML fixo, lido antes de a pessoa abrir qualquer planilha. Se ele e o exemplo se
 * desencontrarem, a página promete um resultado e mostra outro.
 */

// @ts-check

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { montarExemplo } from "../../public/js/pagina/exemplo.js";
import { fraseDoTotal, letraDaColuna, nomeDoTipo } from "../../public/js/textos/frases.js";
import { analisarUm } from "../ajudas/juntar-analise.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { conferirComOSegundo, foiLidoInteiro } from "../ajudas/segundo-leitor.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */

const HTML = readFileSync(new URL("../../public/index.html", import.meta.url), "utf8");

/**
 * Tira as marcas de um pedaço de HTML e junta os espaços.
 *
 * @param {string} html O pedaço.
 * @returns {string} O texto dele.
 */
const lerTexto = (html) =>
  html
    .replace(/<[^>]*>|&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    // A vírgula depois da letra, só para leitor de tela, tem marcas próprias, que viraram um
    // espaço.
    .replace(/ ,/g, ",")
    .trim();

/**
 * Lê o trecho de resultado da página inicial.
 *
 * @returns {{ total: string, linhas: string[][] }} O total e o texto das células de cada linha.
 */
const lerTrecho = () => {
  const [, secao = ""] = HTML.match(/<div class="painel">([\s\S]*?)<\/table>/) ?? [];
  const [, total = ""] = secao.match(/<p class="conta">([^<]*)<\/p>/) ?? [];
  const [, corpo = ""] = secao.match(/<tbody>([\s\S]*)<\/tbody>/) ?? [];
  const linhas = [...corpo.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, linha = ""]) =>
    [...linha.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, celula = ""]) =>
      lerTexto(celula),
    ),
  );
  return { total, linhas };
};

/**
 * Escreve onde está um achado com as palavras do trecho, mais curtas que as do resultado.
 *
 * @param {Achado} achado O achado.
 * @param {number} preenchidas As células preenchidas da coluna.
 * @returns {string} A coluna inteira ou as linhas.
 */
const escreverOnde = ({ veredito, celulas, linhas }, preenchidas) => {
  if (veredito === "coluna") return celulas === preenchidas ? "Coluna inteira" : "Parte da coluna";
  return `Linhas ${linhas.slice(0, -1).join(", ")} e ${linhas.at(-1)}`;
};

describe("montarExemplo", () => {
  it("dá o resultado que a página inicial mostra", async () => {
    const { pessoas, tabelas } = await analisarUm(montarExemplo());
    const { total, linhas } = lerTrecho();
    assert.equal(pessoas.base, "cpf");
    assert.ok(pessoas.total);
    assert.equal(fraseDoTotal(pessoas.total), total);

    // O trecho traz as colunas à vista da primeira aba.
    const esperadas = tabelas[0]?.colunas
      .filter(({ oculta }) => !oculta)
      .flatMap(({ posicao, nome, preenchidas, achados }) =>
        achados.map((achado) => [
          `Coluna ${letraDaColuna(posicao)}, ${nome}`,
          nomeDoTipo(achado.tipo),
          escreverOnde(achado, preenchidas),
        ]),
      );
    assert.equal(linhas.length, 4);
    assert.deepEqual(linhas, esperadas);
  });

  it("mostra também o que passa despercebido: uma aba, uma coluna e um comentário", async () => {
    const { tabelas } = await analisarUm(montarExemplo());
    assert.deepEqual(
      tabelas.map(({ nome, oculta, totalDeLinhas }) => [nome, oculta, totalDeLinhas]),
      [
        ["Clientes", false, 512],
        ["Fornecedores", true, 38],
      ],
    );
    assert.deepEqual(
      tabelas.flatMap(({ colunas }) => colunas.filter(({ oculta }) => oculta)),
      [
        {
          posicao: 8,
          nome: "Cadastro antigo",
          nomeOmitido: null,
          oculta: true,
          preenchidas: 171,
          achados: [
            {
              tipo: "cpf-mascarado",
              veredito: "coluna",
              celulas: 171,
              emTexto: 0,
              recuperados: 0,
              distintos: null,
              linhas: [],
            },
          ],
          coincidencias: 0,
        },
      ],
    );
    assert.deepEqual(
      tabelas.flatMap(({ avisos }) => avisos),
      [{ codigo: "conteudo-nao-lido", aba: 1, conteudos: ["comentarios"] }],
    );
  });

  it("é um XLSX que outro leitor abre, com as mesmas células", async () => {
    const exemplo = montarExemplo();
    const leitura = await juntarEventos(lerPlanilha(exemplo));
    assert.ok(foiLidoInteiro(leitura));
    assert.deepEqual(
      leitura.tabelas.map(({ todas }) => todas.length),
      [513, 39],
    );
    await conferirComOSegundo(exemplo, leitura);
  });
});
