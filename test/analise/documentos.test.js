/**
 * @file Testes das colunas de CPF e de CNPJ: as formas que cada documento tem numa célula, a
 * maioria que faz a coluna ser de um tipo e as colunas que saem no resultado.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { FICTICIOS } from "../ajudas/ficticios.js";
import { analisarColuna, analisarCsv, analisarUm } from "../ajudas/juntar-analise.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCnpj,
  pontuarCpf,
} from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */
/** @import { Tipo } from "../../public/js/motor/analise/formas.js" */
/** @import { TabelaAnalisada } from "../../public/js/motor/analise/analisar-planilhas.js" */
/** @import { AbaMontada } from "../ajudas/montar-xlsx.js" */

/**
 * Escreve o achado esperado numa coluna do tipo em que nenhum documento se repete.
 *
 * @param {Tipo} tipo O tipo.
 * @param {number} celulas Quantas células são dele.
 * @returns {Achado} O achado.
 */
const coluna = (tipo, celulas) => ({
  tipo,
  veredito: "coluna",
  celulas,
  emTexto: 0,
  recuperados: 0,
  distintos: { total: celulas, parcial: false },
  linhas: [],
});

/**
 * Repete um texto numa lista.
 *
 * @param {number} quantidade Quantas vezes.
 * @param {string} texto O texto.
 * @returns {string[]} A lista.
 */
const repetir = (quantidade, texto) => Array.from({ length: quantidade }, () => texto);

/**
 * Analisa um XLSX montado no teste.
 *
 * @param {AbaMontada[]} abas As abas.
 * @returns {Promise<TabelaAnalisada[]>} As tabelas.
 */
const analisarAbas = async (abas) => {
  const { tabelas } = await analisarUm(new Blob([montarZip(partesComAbas(abas))]));
  return tabelas;
};

// ---------------------------------------------------------------------------
// AS FORMAS
// Uma célula de cada forma numa coluna de uma linha só: a forma que deixa de ser reconhecida não
// tem como se esconder atrás das outras.
// ---------------------------------------------------------------------------

const [CPF = ""] = montarCpfs(1);
const [CNPJ = ""] = montarCnpjs(1);
const [CNPJ_COM_LETRAS = ""] = montarCnpjs(1, "Z7");

describe("as formas de um documento", () => {
  /** @type {{ caso: string, valor: string, tipo: Tipo }[]} */
  const reconhecidas = [
    { caso: "o CPF pontuado", valor: pontuarCpf(CPF), tipo: "cpf" },
    { caso: "o CPF só com o hífen", valor: `${CPF.slice(0, 9)}-${CPF.slice(9)}`, tipo: "cpf" },
    { caso: "o CPF só com os algarismos", valor: CPF, tipo: "cpf" },
    { caso: "o CPF entre espaços", valor: `  ${CPF} `, tipo: "cpf" },
    { caso: "o CNPJ pontuado", valor: pontuarCnpj(CNPJ), tipo: "cnpj" },
    {
      caso: "o CNPJ só com a barra",
      valor: `${CNPJ.slice(0, 8)}/${CNPJ.slice(8)}`,
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ só com o hífen",
      valor: `${CNPJ.slice(0, 12)}-${CNPJ.slice(12)}`,
      tipo: "cnpj",
    },
    { caso: "o CNPJ só com os algarismos", valor: CNPJ, tipo: "cnpj" },
    { caso: "o CNPJ com letras, pontuado", valor: pontuarCnpj(CNPJ_COM_LETRAS), tipo: "cnpj" },
    { caso: "o CNPJ com letras, sem pontuação", valor: CNPJ_COM_LETRAS, tipo: "cnpj" },
    {
      caso: "o CNPJ com letras minúsculas, pontuado",
      valor: pontuarCnpj(CNPJ_COM_LETRAS).toLowerCase(),
      tipo: "cnpj",
    },
    // Digitados à mão.
    {
      caso: "o CPF com espaços e o hífen",
      valor: pontuarCpf(CPF).replaceAll(".", " "),
      tipo: "cpf",
    },
    { caso: "o CPF só com espaços", valor: pontuarCpf(CPF).replace(/[.-]/g, " "), tipo: "cpf" },
    {
      caso: "o CNPJ com vírgulas",
      valor: pontuarCnpj(CNPJ).replaceAll(".", ","),
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com um espaço depois do ponto",
      valor: pontuarCnpj(CNPJ).replace(".", ". "),
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com um espaço depois de cada ponto",
      valor: pontuarCnpj(CNPJ).replaceAll(".", ". "),
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com um espaço antes do hífen",
      valor: pontuarCnpj(CNPJ).replace("-", " -"),
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com um espaço no lugar do hífen",
      valor: pontuarCnpj(CNPJ).replace("-", " "),
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com um espaço depois do hífen",
      valor: pontuarCnpj(CNPJ).replace("-", "- "),
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ só com espaços",
      valor: pontuarCnpj(CNPJ).replace(/[./-]/g, " "),
      tipo: "cnpj",
    },
    {
      caso: "o CPF só com espaços, dois antes dos verificadores",
      valor: pontuarCpf(CPF).replaceAll(".", " ").replace("-", "  "),
      tipo: "cpf",
    },
    {
      caso: "o CNPJ só com espaços, dois antes dos verificadores",
      valor: pontuarCnpj(CNPJ).replace(/[./]/g, " ").replace("-", "  "),
      tipo: "cnpj",
    },
  ];
  for (const { caso, valor, tipo } of reconhecidas) {
    it(`reconhece ${caso}`, async () => {
      const { achados } = await analisarColuna([valor]);
      assert.deepEqual(achados, [coluna(tipo, 1)]);
    });
  }

  for (const { caso, valor } of [
    { caso: "o CPF de verificador errado", valor: comVerificadorErrado(CPF) },
    { caso: "o CPF pontuado de verificador errado", valor: comVerificadorErrado(pontuarCpf(CPF)) },
    { caso: "o CNPJ de verificador errado", valor: comVerificadorErrado(CNPJ) },
    {
      caso: "o CNPJ pontuado de verificador errado",
      valor: comVerificadorErrado(pontuarCnpj(CNPJ)),
    },
    { caso: "um algarismo repetido 11 vezes", valor: "1".repeat(11) },
    { caso: "um algarismo repetido 14 vezes", valor: "0".repeat(14) },
    { caso: "o CPF com um algarismo a mais", valor: `${CPF}0` },
    {
      caso: "o CNPJ com letras minúsculas, sem pontuação",
      valor: CNPJ_COM_LETRAS.toLowerCase(),
    },
  ]) {
    it(`não toma por documento ${caso}`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor]);
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }

  it("reconhece o documento que a planilha gravou como número", async () => {
    const cnpjs = montarCnpjs(3);
    const linhas = montarCpfs(3).map((cpf, indice) => {
      const numero = indice + 2;
      const pessoa = `<c r="A${numero}"><v>${cpf}</v></c>`;
      const empresa = `<c r="B${numero}"><v>${cnpjs[indice]}</v></c>`;
      return `<row r="${numero}">${pessoa}${empresa}</row>`;
    });
    const nomes = celulaDeTexto("A1", "pessoa") + celulaDeTexto("B1", "empresa");
    const cabecalho = `<row r="1">${nomes}</row>`;
    const [tabela] = await analisarAbas([
      { nome: "Cadastro", conteudo: montarFolha(cabecalho + linhas.join("")) },
    ]);
    assert.deepEqual(
      tabela?.colunas.map(({ achados }) => achados),
      [[coluna("cpf", 3)], [coluna("cnpj", 3)]],
    );
  });
});

// ---------------------------------------------------------------------------
// A MAIORIA
// ---------------------------------------------------------------------------

describe("a coluna de um tipo", () => {
  it("é a que tem mais da metade das células preenchidas dele", async () => {
    const { achados, preenchidas } = await analisarColuna([
      ...montarCpfs(3),
      ...repetir(2, "não informado"),
    ]);
    assert.deepEqual({ achados, preenchidas }, { achados: [coluna("cpf", 3)], preenchidas: 5 });
  });

  it("não é a que tem exatamente a metade", async () => {
    const { achados, preenchidas } = await analisarColuna([
      ...montarCpfs(3),
      ...repetir(3, "não informado"),
    ]);
    assert.deepEqual(
      { vereditos: achados.map(({ tipo, veredito }) => [tipo, veredito]), preenchidas },
      { vereditos: [["cpf", "no-meio"]], preenchidas: 6 },
    );
  });

  it("não é a de códigos em que poucos conferem por acaso", async () => {
    const codigos = montarCpfs(20).map((cpf, indice) =>
      indice === 0 ? cpf : comVerificadorErrado(cpf),
    );
    assert.deepEqual((await analisarColuna(codigos)).achados, []);
  });

  it("não perde a maioria para as células vazias nem para as que só têm espaços", async () => {
    const { achados, preenchidas } = await analisarColuna([
      ...montarCnpjs(2),
      ...repetir(3, ""),
      ...repetir(3, "   "),
    ]);
    assert.deepEqual({ achados, preenchidas }, { achados: [coluna("cnpj", 2)], preenchidas: 2 });
  });

  it("não depende do nome", async () => {
    assert.deepEqual((await analisarColuna(montarCpfs(2), "")).achados, [coluna("cpf", 2)]);
    assert.deepEqual((await analisarColuna(["a", "b"], "CPF")).achados, []);
  });
});

describe("a coluna que mistura CPF e CNPJ", () => {
  it("sai com os dois se só a soma é a maioria", async () => {
    const { achados } = await analisarColuna([
      ...montarCnpjs(2),
      ...montarCpfs(3),
      ...repetir(4, "não informado"),
    ]);
    assert.deepEqual(achados, [coluna("cpf", 3), coluna("cnpj", 2)]);
  });

  it("sai com os dois se cada um é exatamente a metade", async () => {
    const { achados } = await analisarColuna([...montarCpfs(2), ...montarCnpjs(2)]);
    assert.deepEqual(achados, [coluna("cpf", 2), coluna("cnpj", 2)]);
  });

  it("não é de nenhum dos dois se a soma é exatamente a metade", async () => {
    const { achados } = await analisarColuna([
      ...montarCpfs(2),
      ...montarCnpjs(1),
      ...repetir(3, "não informado"),
    ]);
    assert.deepEqual(
      achados.map(({ tipo, veredito }) => [tipo, veredito]),
      [
        ["cpf", "no-meio"],
        ["cnpj", "no-meio"],
      ],
    );
  });
});

// ---------------------------------------------------------------------------
// AS COLUNAS DO RESULTADO
// ---------------------------------------------------------------------------

describe("as colunas do resultado", () => {
  it("são todas, também a sem achado e a além do cabeçalho", async () => {
    const [primeiro, segundo] = montarCpfs(2);
    const { colunas, totalDeLinhas } = await analisarCsv(
      `idade;cidade\n31;Recife;${primeiro}\n42;Olinda;${segundo}\n`,
    );
    assert.equal(totalDeLinhas, 2);
    assert.deepEqual(colunas, [
      {
        posicao: 1,
        nome: "idade",
        nomeOmitido: null,
        oculta: false,
        preenchidas: 2,
        achados: [],
        coincidencias: 0,
      },
      {
        posicao: 2,
        nome: "cidade",
        nomeOmitido: null,
        oculta: false,
        preenchidas: 2,
        achados: [],
        coincidencias: 0,
      },
      {
        posicao: 3,
        nome: null,
        nomeOmitido: null,
        oculta: false,
        preenchidas: 2,
        achados: [coluna("cpf", 2)],
        coincidencias: 0,
      },
    ]);
  });

  it("são julgadas também se estão ocultas ou numa aba oculta", async () => {
    const [primeiro = "", segundo = ""] = montarCpfs(2);
    const linhas =
      `<row r="1">${celulaDeTexto("A1", "idade")}${celulaDeTexto("B1", "documento")}</row>` +
      `<row r="2"><c r="A2"><v>31</v></c>${celulaDeTexto("B2", primeiro)}</row>` +
      `<row r="3"><c r="A3"><v>42</v></c>${celulaDeTexto("B3", segundo)}</row>`;
    const tabelas = await analisarAbas([
      { nome: "Visível", conteudo: montarFolha(linhas) },
      {
        nome: "Escondida",
        estado: "hidden",
        conteudo: montarFolha(linhas, "", '<cols><col min="2" max="2" hidden="1"/></cols>'),
      },
    ]);
    assert.deepEqual(
      tabelas.map(({ aba, nome, oculta, colunas }) => ({
        aba,
        nome,
        oculta,
        colunas: colunas.map((uma) => ({ oculta: uma.oculta, achados: uma.achados })),
      })),
      [
        {
          aba: 1,
          nome: "Visível",
          oculta: false,
          colunas: [
            { oculta: false, achados: [] },
            { oculta: false, achados: [coluna("cpf", 2)] },
          ],
        },
        {
          aba: 2,
          nome: "Escondida",
          oculta: true,
          colunas: [
            { oculta: false, achados: [] },
            { oculta: true, achados: [coluna("cpf", 2)] },
          ],
        },
      ],
    );
  });

  it("trazem a marca de oculta também além do cabeçalho", async () => {
    // O cabeçalho é decidido com as 30 primeiras linhas: a coluna que só aparece depois delas está
    // além dele também num XLSX.
    const linhas = montarCpfs(31).map((cpf, indice) => {
      const numero = indice + 2;
      const alem = numero === 32 ? `${celulaDeTexto(`B${numero}`, cpf)}` : "";
      const visivel = numero === 32 ? `${celulaDeTexto(`C${numero}`, cpf)}` : "";
      return `<row r="${numero}"><c r="A${numero}"><v>${numero}</v></c>${alem}${visivel}</row>`;
    });
    const [tabela] = await analisarAbas([
      {
        nome: "Longa",
        conteudo: montarFolha(
          `<row r="1">${celulaDeTexto("A1", "ordem")}</row>${linhas.join("")}`,
          "",
          '<cols><col min="2" max="2" hidden="1"/></cols>',
        ),
      },
    ]);
    assert.deepEqual(
      tabela?.colunas.map(({ posicao, nome, oculta, achados }) => ({
        posicao,
        nome,
        oculta,
        achados,
      })),
      [
        { posicao: 1, nome: "ordem", oculta: false, achados: [] },
        { posicao: 2, nome: null, oculta: true, achados: [coluna("cpf", 1)] },
        { posicao: 3, nome: null, oculta: false, achados: [coluna("cpf", 1)] },
      ],
    );
  });

  it("são as mesmas em CSV e em XLSX", async () => {
    const [cpf = "", outroCpf = ""] = FICTICIOS.CPF;
    const [cnpj = "", outroCnpj = ""] = FICTICIOS.CNPJ;
    const celulas = [
      ["pessoa", "empresa", "cidade"],
      [cpf, cnpj, "Recife"],
      [outroCpf, outroCnpj, "Olinda"],
      ["não informado", "", "Natal"],
    ];
    const linhas = celulas.map((daLinha, linha) => {
      const montadas = daLinha.map((texto, indice) =>
        texto === "" ? "" : celulaDeTexto(`${"ABC"[indice]}${linha + 1}`, texto),
      );
      return `<row r="${linha + 1}">${montadas.join("")}</row>`;
    });
    const doCsv = await analisarCsv(celulas.map((daLinha) => daLinha.join(";")).join("\n"));
    const [doXlsx] = await analisarAbas([
      { nome: "Cadastro", conteudo: montarFolha(linhas.join("")) },
    ]);
    assert.deepEqual(
      doCsv.colunas.map(({ nome, preenchidas, achados }) => ({ nome, preenchidas, achados })),
      [
        { nome: "pessoa", preenchidas: 3, achados: [coluna("cpf", 2)] },
        { nome: "empresa", preenchidas: 2, achados: [coluna("cnpj", 2)] },
        { nome: "cidade", preenchidas: 3, achados: [] },
      ],
    );
    assert.deepEqual({ ...doXlsx, nome: null }, doCsv);
  });
});
