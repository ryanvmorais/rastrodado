/**
 * @file Testes da contagem: os valores distintos de cada coluna e do arquivo, o total de pessoas e
 * a segunda leitura, que é a que conta.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { ArquivoAosPoucos, ArquivoQueMuda } from "../ajudas/blob-controlado.js";
import { analisarColuna, analisarUm, juntarAnalise } from "../ajudas/juntar-analise.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCnpj,
  pontuarCpf,
} from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

/** @import { ItemPlanilha } from "../../public/js/motor/analise/analisar-planilhas.js" */

/**
 * Monta uma aba com o cabeçalho e duas colunas de texto.
 *
 * @param {[string, string][]} linhas As células de cada linha, sem as do cabeçalho.
 * @returns {string} O XML da aba.
 */
const montarAba = (linhas) =>
  montarFolha(
    [["primeira", "segunda"], ...linhas]
      .map(([a = "", b = ""], indice) => {
        const numero = indice + 1;
        const celulas = celulaDeTexto(`A${numero}`, a) + celulaDeTexto(`B${numero}`, b);
        return `<row r="${numero}">${celulas}</row>`;
      })
      .join(""),
  );

/**
 * Reduz o resultado aos distintos de cada coluna, por aba.
 *
 * @param {ItemPlanilha} item O resultado.
 * @returns {(number | undefined)[][][]} Os totais de cada achado, na ordem das colunas.
 */
const distintosPorAba = ({ tabelas }) =>
  tabelas.map(({ colunas }) =>
    colunas.map(({ achados }) => achados.map(({ distintos }) => distintos?.total)),
  );

// ---------------------------------------------------------------------------
// OS DISTINTOS
// ---------------------------------------------------------------------------

describe("os valores distintos de uma coluna", () => {
  it("contam uma vez o CPF repetido, com e sem pontuação", async () => {
    const [primeiro = "", segundo = ""] = montarCpfs(2);
    const { achados } = await analisarColuna([
      primeiro,
      pontuarCpf(primeiro),
      `${primeiro.slice(0, 9)}-${primeiro.slice(9)}`,
      segundo,
    ]);
    assert.deepEqual(achados, [
      {
        tipo: "cpf",
        veredito: "coluna",
        celulas: 4,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 2, parcial: false },
        linhas: [],
      },
    ]);
  });

  it("contam uma vez o CNPJ repetido, também o que tem letras", async () => {
    const [numerico = ""] = montarCnpjs(1);
    const [comLetras = "", outroComLetras = ""] = montarCnpjs(2, "Z7");
    const { achados } = await analisarColuna([
      numerico,
      pontuarCnpj(numerico),
      comLetras,
      pontuarCnpj(comLetras),
      pontuarCnpj(comLetras).toLowerCase(),
      outroComLetras,
    ]);
    assert.deepEqual(achados, [
      {
        tipo: "cnpj",
        veredito: "coluna",
        celulas: 6,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 3, parcial: false },
        linhas: [],
      },
    ]);
  });

  it("são contados à parte para cada tipo de uma coluna mista", async () => {
    const [cpf = "", outroCpf = ""] = montarCpfs(2);
    const [cnpj = ""] = montarCnpjs(1);
    const { achados } = await analisarColuna([cpf, cpf, outroCpf, cnpj, cnpj, cnpj]);
    assert.deepEqual(achados, [
      {
        tipo: "cpf",
        veredito: "coluna",
        celulas: 3,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 2, parcial: false },
        linhas: [],
      },
      {
        tipo: "cnpj",
        veredito: "coluna",
        celulas: 3,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 1, parcial: false },
        linhas: [],
      },
    ]);
  });

  it("não contam as células que não são do tipo da coluna", async () => {
    const [primeiro = "", segundo = "", terceiro = ""] = montarCpfs(3);
    const { achados } = await analisarColuna([
      primeiro,
      segundo,
      terceiro,
      comVerificadorErrado(primeiro),
      "não informado",
    ]);
    assert.deepEqual(
      achados.map(({ tipo, distintos }) => [tipo, distintos?.total]),
      [["cpf", 3]],
    );
  });

  it("não se perdem nem se repetem quando são muitos", async () => {
    // Em sequência, o caso em que os números mais se parecem, e com a repetição de cada um só
    // depois de todos os outros.
    const cpfs = montarCpfs(3_000);
    const cnpjs = [...montarCnpjs(1_500), ...montarCnpjs(1_500, "Z7")];
    const documentos = [...cpfs, ...cnpjs];
    const { achados } = await analisarColuna([...documentos, ...[...documentos].reverse()]);
    assert.deepEqual(achados, [
      {
        tipo: "cpf",
        veredito: "coluna",
        celulas: 6_000,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 3_000, parcial: false },
        linhas: [],
      },
      {
        tipo: "cnpj",
        veredito: "coluna",
        celulas: 6_000,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 3_000, parcial: false },
        linhas: [],
      },
    ]);
  });
});

describe("os valores distintos de um arquivo", () => {
  it("contam uma vez o que se repete em duas colunas ou em duas abas", async () => {
    const [a = "", b = "", c = "", d = ""] = montarCpfs(4);
    const [empresa = "", outraEmpresa = ""] = montarCnpjs(2);
    const item = await analisarUm(
      new Blob([
        montarZip(
          partesComAbas([
            {
              nome: "Clientes",
              conteudo: montarAba([
                [a, pontuarCpf(b)],
                [b, c],
              ]),
            },
            {
              nome: "Fornecedores",
              conteudo: montarAba([
                [pontuarCpf(c), empresa],
                [c, outraEmpresa],
                [d, pontuarCnpj(empresa)],
              ]),
            },
          ]),
        ),
      ]),
    );
    assert.deepEqual(distintosPorAba(item), [
      [[2], [2]],
      [[2], [2]],
    ]);
    assert.deepEqual(item.distintos, {
      cpf: { total: 4, parcial: false },
      cnpj: { total: 2, parcial: false },
      email: { total: 0, parcial: false },
      telefone: { total: 0, parcial: false },
    });
  });
});

// ---------------------------------------------------------------------------
// AS PESSOAS
// ---------------------------------------------------------------------------

describe("o total de pessoas", () => {
  it("é o de CPFs distintos, com a base declarada, e não soma os CNPJs", async () => {
    const [primeiro, segundo] = montarCpfs(2);
    const [empresa, outraEmpresa] = montarCnpjs(2);
    const { pessoas } = await analisarUm(
      new Blob([
        `pessoa;empresa\n${primeiro};${empresa}\n${segundo};${outraEmpresa}\n${primeiro};${empresa}\n`,
      ]),
    );
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("não existe numa planilha só com CNPJ, em vez de ser zero", async () => {
    const { distintos, pessoas } = await analisarUm(
      new Blob([`empresa\n${montarCnpjs(3).join("\n")}\n`]),
    );
    assert.deepEqual(distintos, {
      cpf: { total: 0, parcial: false },
      cnpj: { total: 3, parcial: false },
      email: { total: 0, parcial: false },
      telefone: { total: 0, parcial: false },
    });
    assert.deepEqual(pessoas, { base: null, total: null, linhasForaDaBase: 0 });
  });
});

// ---------------------------------------------------------------------------
// A SEGUNDA LEITURA
// ---------------------------------------------------------------------------

/**
 * Conta quantas vezes uma leitura pede bytes ao arquivo.
 *
 * @param {Uint8Array<ArrayBuffer>} bytes O arquivo.
 * @returns {Promise<number>} Quantas.
 */
const contarPedidos = async (bytes) => {
  const arquivo = new ArquivoQueMuda(new Blob([bytes]));
  await juntarEventos(lerPlanilha(arquivo));
  assert.ok(arquivo.pedidos > 0);
  return arquivo.pedidos;
};

describe("a segunda leitura", () => {
  it("só acontece se a primeira achou o que contar", async () => {
    for (const { valores, leituras } of [
      { valores: ["31", "42"], leituras: 1 },
      { valores: montarCpfs(2), leituras: 2 },
    ]) {
      const bytes = new TextEncoder().encode(`campo\n${valores.join("\n")}\n`);
      const arquivo = new ArquivoQueMuda(new Blob([bytes]));
      await analisarUm(arquivo);
      assert.equal(arquivo.pedidos, leituras * (await contarPedidos(bytes)));
    }
  });

  it("recusa o arquivo que não pode mais ser lido, e segue para o próximo", async () => {
    const bytes = new TextEncoder().encode(`documento\n${montarCpfs(2).join("\n")}\n`);
    const sumido = new ArquivoQueMuda(
      new Blob([bytes]),
      new ArquivoAosPoucos(bytes, { falhaEm: 0 }),
      await contarPedidos(bytes),
    );
    const { itens } = await juntarAnalise([sumido, new Blob([bytes])]);
    const [recusado, outro] = itens;
    assert.deepEqual(recusado, { tipo: "recusa", arquivo: 1, motivo: "leitura-interrompida" });
    assert.ok(outro?.tipo === "planilha");
    assert.deepEqual(outro.pessoas, {
      base: "cpf",
      total: { total: 2, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("não troca as abas de lugar se uma delas só falha nela", async () => {
    const PARTE_QUE_FALHA = "xl/worksheets/sheet1.xml";
    const [a = "", b = "", c = ""] = montarCpfs(3);
    const partes = partesComAbas([
      { nome: "Que falha", conteudo: montarAba([[a, "x"]]) },
      {
        nome: "Inteira",
        conteudo: montarAba([
          ["x", b],
          ["y", c],
        ]),
      },
    ]);
    // No fim do arquivo, a aba que falha não leva outra parte junto.
    const bytes = Uint8Array.from(
      montarZip([
        ...partes.filter(({ nome }) => nome !== PARTE_QUE_FALHA),
        ...partes.filter(({ nome }) => nome === PARTE_QUE_FALHA),
      ]),
    );
    const falhaEm = Buffer.from(bytes).indexOf(PARTE_QUE_FALHA);
    const item = await analisarUm(
      new ArquivoQueMuda(
        new Blob([bytes]),
        new ArquivoAosPoucos(bytes, { porPedaco: bytes.length, falhaEm }),
        await contarPedidos(bytes),
      ),
    );
    assert.deepEqual(distintosPorAba(item)[1], [[], [2]]);
    assert.deepEqual(item.distintos.cpf, { total: 2, parcial: true });
    // A aba que só a primeira leitura entregou fica no resultado, com o que faltou dito.
    assert.deepEqual(
      item.tabelas.map(({ completa }) => completa),
      [false, true],
    );
    assert.deepEqual(item.tabelas[0]?.colunas[0]?.achados[0]?.distintos, {
      total: 0,
      parcial: true,
    });
    assert.deepEqual(item.avisos, [
      { codigo: "aba-nao-lida", aba: 1, motivo: "leitura-interrompida" },
    ]);
  });
});
