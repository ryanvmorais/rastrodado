/**
 * @file Testes do documento avulso: no meio de um texto, entre valores de outra coisa e acima dos
 * dados. É também onde a coincidência se separa do documento.
 *
 * As asserções comparam contagens e linhas, para a falha não mostrar um documento no log.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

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

/**
 * Escreve o achado esperado no meio dos valores.
 *
 * @param {Tipo} tipo O tipo.
 * @param {number[]} linhas As linhas citadas.
 * @param {{ celulas?: number, emTexto?: number, distintos: number }} quantos As contagens; a que
 *   falta é zero.
 * @returns {Achado} O achado.
 */
const noMeio = (tipo, linhas, { celulas = 0, emTexto = 0, distintos }) => ({
  tipo,
  veredito: "no-meio",
  celulas,
  emTexto,
  recuperados: 0,
  distintos: { total: distintos, parcial: false },
  linhas,
});

/**
 * Repete um texto numa lista.
 *
 * @param {number} quantidade Quantas vezes.
 * @param {string} texto O texto.
 * @returns {string[]} A lista.
 */
const repetir = (quantidade, texto) => Array.from({ length: quantidade }, () => texto);

const [CPF = "", OUTRO_CPF = ""] = montarCpfs(2);
const [CNPJ = ""] = montarCnpjs(1);
const [CNPJ_COM_LETRAS = ""] = montarCnpjs(1, "Z7");
// As mesmas posições de uma sigla e um CPF.
const [CNPJ_COM_TRES_LETRAS = ""] = montarCnpjs(1, "ABC");
// O número de uma nota de empenho que passa no cálculo do CNPJ com letras.
const [EMPENHO = ""] = montarCnpjs(1, "2024NE").map((numero) => numero.replace(/..$/, "-$&"));

// ---------------------------------------------------------------------------
// NO MEIO DE UM TEXTO
// O cabeçalho é a linha 1: a primeira célula da coluna está na linha 2.
// ---------------------------------------------------------------------------

describe("o documento numa coluna de texto livre", () => {
  it("é achado com a quantidade e as linhas, sozinho na célula ou numa frase", async () => {
    const { achados, coincidencias, preenchidas } = await analisarColuna([
      "sem pendências",
      `titular Ana, CPF ${pontuarCpf(CPF)}, ligar amanhã`,
      pontuarCpf(OUTRO_CPF),
      `pago pela loja ${pontuarCnpj(CNPJ)}`,
      "entregue em 12/05/2024",
      `de novo ${pontuarCpf(CPF)}`,
    ]);
    assert.deepEqual(
      { achados, coincidencias, preenchidas },
      {
        achados: [
          noMeio("cpf", [3, 4, 7], { celulas: 1, emTexto: 2, distintos: 2 }),
          noMeio("cnpj", [5], { emTexto: 1, distintos: 1 }),
        ],
        coincidencias: 0,
        preenchidas: 6,
      },
    );
  });

  it("é achado mais de uma vez na mesma célula, com a linha citada uma vez", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      `de ${pontuarCpf(CPF)} para ${pontuarCpf(OUTRO_CPF)}, pela ${pontuarCnpj(CNPJ)}`,
    ]);
    assert.deepEqual(achados, [
      noMeio("cpf", [3], { emTexto: 2, distintos: 2 }),
      noMeio("cnpj", [3], { emTexto: 1, distintos: 1 }),
    ]);
  });

  it("entra no total de pessoas do arquivo", async () => {
    const { distintos, pessoas } = await analisarUm(
      new Blob([
        `documento;nota\n${CPF};em dia\n${OUTRO_CPF};responsável: ${pontuarCpf(CPF)}\n` +
          `${CPF};responsável: ${pontuarCpf(montarCpfs(3)[2] ?? "")}\n`,
      ]),
    );
    assert.deepEqual(distintos, {
      cpf: { total: 3, parcial: false },
      cnpj: { total: 0, parcial: false },
      email: { total: 0, parcial: false },
      telefone: { total: 0, parcial: false },
    });
    assert.deepEqual(pessoas, {
      base: "cpf",
      total: { total: 3, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("tem no máximo as 100 primeiras linhas citadas, e todas contadas", async () => {
    const { achados } = await analisarColuna(montarCpfs(101).map((cpf) => `CPF ${cpf}`));
    assert.deepEqual(achados, [
      noMeio(
        "cpf",
        Array.from({ length: 100 }, (_, indice) => indice + 2),
        { emTexto: 101, distintos: 101 },
      ),
    ]);
  });

  it("tem o número da linha do arquivo, também se há linhas em branco no meio", async () => {
    const conteudo = montarFolha(
      `<row r="1">${celulaDeTexto("A1", "idade")}${celulaDeTexto("B1", "nota")}</row>` +
        `<row r="2"><c r="A2"><v>31</v></c>${celulaDeTexto("B2", "em dia")}</row>` +
        `<row r="40"><c r="A40"><v>42</v></c>${celulaDeTexto("B40", `CPF ${CPF}`)}</row>`,
    );
    const { tabelas } = await analisarUm(
      new Blob([montarZip(partesComAbas([{ nome: "Notas", conteudo }]))]),
    );
    assert.deepEqual(tabelas[0]?.colunas[1]?.achados, [
      noMeio("cpf", [40], { emTexto: 1, distintos: 1 }),
    ]);
  });
});

describe("as fronteiras de um documento", () => {
  /** @type {{ caso: string, valor: string, tipo: Tipo, quantos?: number }[]} */
  const achados = [
    { caso: "o CPF entre parênteses", valor: `Ana (${pontuarCpf(CPF)})`, tipo: "cpf" },
    { caso: "o CPF que termina a frase", valor: `é o ${pontuarCpf(CPF)}.`, tipo: "cpf" },
    { caso: "o CPF solto que termina a frase", valor: `é o ${CPF}.`, tipo: "cpf" },
    { caso: "o CPF solto depois de dois-pontos", valor: `CPF:${CPF}`, tipo: "cpf" },
    { caso: "o CPF colado ao nº", valor: `CPF nº${CPF}`, tipo: "cpf" },
    { caso: "o CNPJ solto numa frase", valor: `loja ${CNPJ}, matriz`, tipo: "cnpj" },
    { caso: "o CNPJ com letras numa frase", valor: `loja ${CNPJ_COM_LETRAS}`, tipo: "cnpj" },
    {
      caso: "o CNPJ com letras minúsculas, pontuado, numa frase",
      valor: `loja ${pontuarCnpj(CNPJ_COM_LETRAS).toLowerCase()}`,
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com letras e a barra, sem os pontos, numa frase",
      valor: `loja ${pontuarCnpj(CNPJ_COM_LETRAS).replaceAll(".", "")}, matriz`,
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ sem letras e só com o hífen numa frase",
      valor: `loja ${CNPJ.slice(0, 12)}-${CNPJ.slice(12)}, matriz`,
      tipo: "cnpj",
    },
    {
      caso: "cada CPF de uma lista com vírgula e sem espaço",
      valor: `${pontuarCpf(CPF)},${pontuarCpf(OUTRO_CPF)}`,
      tipo: "cpf",
      quantos: 2,
    },
    {
      caso: "cada CPF solto de uma lista com vírgula e sem espaço",
      valor: `${CPF},${OUTRO_CPF}`,
      tipo: "cpf",
      quantos: 2,
    },
    // Emendados a uma palavra.
    { caso: "o CPF solto emendado a um nome", valor: `Ana Souza${CPF}`, tipo: "cpf" },
    { caso: "o CPF solto emendado a uma sigla", valor: `CPF${CPF}`, tipo: "cpf" },
    { caso: "o CPF solto antes de uma palavra", valor: `é ${CPF}titular`, tipo: "cpf" },
    { caso: "o CNPJ solto emendado a uma sigla", valor: `CNPJ${CNPJ}, matriz`, tipo: "cnpj" },
    {
      caso: "o CNPJ com três letras no começo",
      valor: `loja ${CNPJ_COM_TRES_LETRAS}`,
      tipo: "cnpj",
    },
    { caso: "o CPF pontuado emendado a uma letra", valor: `N${pontuarCpf(CPF)}`, tipo: "cpf" },
    {
      caso: "o CPF pontuado antes de uma palavra",
      valor: `é ${pontuarCpf(CPF)}titular`,
      tipo: "cpf",
    },
    { caso: "o CNPJ pontuado emendado a uma letra", valor: `N${pontuarCnpj(CNPJ)}`, tipo: "cnpj" },
    {
      caso: "o CNPJ pontuado antes de uma palavra",
      valor: `loja ${pontuarCnpj(CNPJ)}administrada`,
      tipo: "cnpj",
    },
    {
      caso: "o CNPJ com vírgulas numa frase",
      valor: `loja (${pontuarCnpj(CNPJ).replaceAll(".", ",")}), matriz`,
      tipo: "cnpj",
    },
    {
      caso: "o CPF só com espaços numa frase",
      valor: `Ana ${pontuarCpf(CPF).replace(/[.-]/g, " ")} titular`,
      tipo: "cpf",
    },
  ];
  for (const { caso, valor, tipo, quantos = 1 } of achados) {
    it(`deixam achar ${caso}`, async () => {
      const coluna = await analisarColuna(["sem pendências", valor]);
      assert.deepEqual(coluna.achados, [
        noMeio(tipo, [3], { emTexto: quantos, distintos: quantos }),
      ]);
    });
  }

  for (const { caso, valor } of [
    { caso: "o que vem colado a duas letras", valor: `nf${CPF}` },
    { caso: "o que vem colado a uma letra com acento", valor: `não é${CPF}` },
    { caso: "o que tem duas letras coladas no fim", valor: `cod ${CPF}br` },
    { caso: "o CNPJ colado a duas letras", valor: `nf${CNPJ}` },
    { caso: "o número de um empenho", valor: `pago pelo ${EMPENHO}, parcela 2` },
    {
      caso: "o CNPJ com letras e os pontos, sem a barra",
      valor: `loja ${pontuarCnpj(CNPJ_COM_LETRAS).replace("/", "")}`,
    },
    {
      caso: "o que só tem o hífen, colado a uma palavra",
      valor: `lote${CPF.slice(0, 9)}-${CPF.slice(9)}`,
    },
    { caso: "o emendado a uma palavra, com um algarismo a mais", valor: `cod${CPF}7` },
    { caso: "o emendado a uma palavra, que segue num número", valor: `cod${CPF}.50` },
    { caso: "o que tem um algarismo a mais na frente", valor: `cod 7${CPF}` },
    { caso: "o que tem um algarismo a mais no fim", valor: `cod ${CPF}7` },
    { caso: "o pontuado com um algarismo a mais na frente", valor: `cod 7${pontuarCpf(CPF)}` },
    { caso: "o pontuado com um algarismo a mais no fim", valor: `cod ${pontuarCpf(CPF)}7` },
    { caso: "o que continua um número com ponto", valor: `cod 1.${CPF}` },
    { caso: "o que segue num número com ponto", valor: `cod ${CPF}.50` },
    { caso: "o pontuado que continua outro número", valor: `cod 1.${pontuarCpf(CPF)}` },
    { caso: "o pontuado que segue em outro número", valor: `cod ${pontuarCpf(CPF)}.1` },
    { caso: "as casas decimais de um número", valor: `total 0,${CPF}` },
    { caso: "a parte inteira de um número", valor: `total ${CPF},50` },
    // A vírgula só separa uma lista com 11 algarismos ou mais de cada lado.
    { caso: "o que segue 10 algarismos e uma vírgula", valor: `total 1234567890,${CPF}` },
    { caso: "o que vem antes de uma vírgula e 10 algarismos", valor: `total ${CPF},1234567890` },
  ]) {
    it(`não deixam tomar por documento ${caso}`, async () => {
      const { achados: daColuna, coincidencias } = await analisarColuna(["sem pendências", valor]);
      assert.deepEqual({ daColuna, coincidencias }, { daColuna: [], coincidencias: 0 });
    });
  }
});

describe("o CNPJ com letras e só com o hífen", () => {
  it("é achado na célula que ele ocupa inteira, e não numa frase", async () => {
    const { achados } = await analisarColuna(["sem pendências", `pago pelo ${EMPENHO}`, EMPENHO]);
    assert.deepEqual(achados, [noMeio("cnpj", [4], { celulas: 1, distintos: 1 })]);
  });
});

// ---------------------------------------------------------------------------
// A COINCIDÊNCIA
// ---------------------------------------------------------------------------

describe("o número sem pontuação", () => {
  for (const { tipo, montar } of [
    { tipo: "CPF", montar: montarCpfs },
    { tipo: "CNPJ", montar: montarCnpjs },
  ]) {
    it(`é coincidência se poucos códigos passam no cálculo do ${tipo}`, async () => {
      const codigos = montar(20).map((documento, indice) =>
        indice < 2 ? documento : comVerificadorErrado(documento),
      );
      const item = await analisarUm(new Blob([`codigo\n${codigos.join("\n")}\n`]));
      const [coluna] = item.tabelas[0]?.colunas ?? [];
      assert.deepEqual(
        { achados: coluna?.achados, coincidencias: coluna?.coincidencias },
        { achados: [], coincidencias: 2 },
      );
      assert.deepEqual(item.distintos, {
        cpf: { total: 0, parcial: false },
        cnpj: { total: 0, parcial: false },
        email: { total: 0, parcial: false },
        telefone: { total: 0, parcial: false },
      });
      assert.deepEqual(item.pessoas, { base: null, total: null, linhasForaDaBase: 0 });
    });
  }

  for (const { escrita, escrever } of [
    {
      escrita: "só com espaços",
      escrever: (/** @type {string} */ cpf) => cpf.replace(/[.-]/g, " "),
    },
    {
      escrita: "emendado a uma palavra",
      escrever: (/** @type {string} */ cpf) => `pedido${cpf.replace(/[.-]/g, "")}`,
    },
  ]) {
    it(`também é coincidência ${escrita}, se poucos conferem`, async () => {
      const cpfs = montarCpfs(5).map(pontuarCpf);
      const codigos = cpfs.map((cpf, indice) =>
        escrever(indice < 2 ? cpf : comVerificadorErrado(cpf)),
      );
      const { achados, coincidencias } = await analisarColuna(codigos);
      assert.deepEqual({ achados, coincidencias }, { achados: [], coincidencias: 2 });
    });
  }

  it("é documento numa coluna quase toda não informada", async () => {
    const { achados, coincidencias } = await analisarColuna([
      ...repetir(6, "não informado"),
      ...montarCpfs(4),
    ]);
    assert.deepEqual(
      { achados, coincidencias },
      {
        achados: [noMeio("cpf", [8, 9, 10, 11], { celulas: 4, distintos: 4 })],
        coincidencias: 0,
      },
    );
  });

  it("é documento só se a maioria dos que têm o tamanho dele confere", async () => {
    const [a = "", b = "", c = "", d = "", e = ""] = montarCpfs(5);
    const errados = [d, e].map(comVerificadorErrado);
    const textos = repetir(6, "não informado");

    const metade = await analisarColuna([...textos, a, b, ...errados]);
    assert.deepEqual([metade.achados, metade.coincidencias], [[], 2]);

    const maioria = await analisarColuna([...textos, a, b, c, ...errados]);
    assert.deepEqual(
      [maioria.achados, maioria.coincidencias],
      [[noMeio("cpf", [8, 9, 10], { celulas: 3, distintos: 3 })], 0],
    );
  });

  it("é julgado junto com os que estão no meio de um texto", async () => {
    const [a = "", b = "", c = ""] = montarCpfs(3);
    const textos = repetir(3, "não informado");
    const { achados, coincidencias } = await analisarColuna([
      ...textos,
      a,
      `pedido ${comVerificadorErrado(b)}`,
      `pedido ${comVerificadorErrado(c)}`,
      `pedido ${b}`,
    ]);
    assert.deepEqual({ achados, coincidencias }, { achados: [], coincidencias: 2 });
  });

  it("não leva junto o que tem pontuação, que é sempre documento", async () => {
    const [a = "", b = "", c = "", d = ""] = montarCpfs(4);
    const { achados, coincidencias } = await analisarColuna([
      "não informado",
      a,
      ...[b, c].map(comVerificadorErrado),
      pontuarCpf(d),
    ]);
    assert.deepEqual(
      { achados, coincidencias },
      { achados: [noMeio("cpf", [6], { celulas: 1, distintos: 1 })], coincidencias: 1 },
    );
  });

  it("não perde a maioria para os que têm pontuação e não conferem", async () => {
    const [a = "", b = "", c = ""] = montarCpfs(3);
    const { achados, coincidencias } = await analisarColuna([
      "não informado",
      a,
      ...[b, c].map((cpf) => comVerificadorErrado(pontuarCpf(cpf))),
    ]);
    assert.deepEqual(
      { achados, coincidencias },
      { achados: [noMeio("cpf", [3], { celulas: 1, distintos: 1 })], coincidencias: 0 },
    );
  });

  it("é julgado à parte em cada tamanho", async () => {
    const [cpf = "", ...outros] = montarCpfs(3);
    const { achados, coincidencias } = await analisarColuna([
      ...repetir(4, "não informado"),
      cpf,
      ...outros.map(comVerificadorErrado),
      ...montarCnpjs(2),
    ]);
    assert.deepEqual(
      { achados, coincidencias },
      { achados: [noMeio("cnpj", [9, 10], { celulas: 2, distintos: 2 })], coincidencias: 1 },
    );
  });
});

// ---------------------------------------------------------------------------
// NUMA COLUNA DE DOCUMENTOS
// ---------------------------------------------------------------------------

describe("a coluna de um tipo", () => {
  it("conta também os documentos em texto, sem citar as linhas", async () => {
    const [a = "", b = "", c = "", d = ""] = montarCpfs(4);
    const { achados } = await analisarColuna([a, b, c, `${d} (titular)`]);
    assert.deepEqual(achados, [
      {
        tipo: "cpf",
        veredito: "coluna",
        celulas: 3,
        emTexto: 1,
        recuperados: 0,
        distintos: { total: 4, parcial: false },
        linhas: [],
      },
    ]);
  });

  it("conta o número sem pontuação que confere, mesmo se a maioria deles não confere", async () => {
    const [a = "", b = "", c = "", d = "", e = ""] = montarCpfs(5);
    const { achados, coincidencias } = await analisarColuna([
      ...[a, b, c].map(pontuarCpf),
      d,
      comVerificadorErrado(e),
    ]);
    assert.deepEqual(
      achados.map(({ veredito, celulas, distintos }) => [veredito, celulas, distintos?.total]),
      [["coluna", 4, 4]],
    );
    assert.equal(coincidencias, 0);
  });

  it("traz no meio o documento do outro tipo, com as linhas", async () => {
    const { achados } = await analisarColuna([...montarCpfs(3), pontuarCnpj(CNPJ)]);
    assert.deepEqual(achados, [
      {
        tipo: "cpf",
        veredito: "coluna",
        celulas: 3,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 3, parcial: false },
        linhas: [],
      },
      noMeio("cnpj", [5], { celulas: 1, distintos: 1 }),
    ]);
  });
});

// ---------------------------------------------------------------------------
// ACIMA DOS DADOS
// ---------------------------------------------------------------------------

describe("o que está acima dos dados", () => {
  it("sai à parte das colunas, com as linhas, e entra no total de pessoas", async () => {
    const [a = "", b = "", c = ""] = montarCpfs(3);
    const item = await analisarUm(
      new Blob([
        `Cadastro de Ana, CPF ${pontuarCpf(a)}\nEmitido por ${pontuarCnpj(CNPJ)} para ${b}\n` +
          `ordem;documento;cidade\n1;${a};Recife\n2;${c};Olinda\n`,
      ]),
    );
    const [tabela] = item.tabelas;
    assert.deepEqual(tabela?.foraDosDados, [
      noMeio("cpf", [1, 2], { emTexto: 2, distintos: 2 }),
      noMeio("cnpj", [2], { emTexto: 1, distintos: 1 }),
    ]);
    assert.deepEqual(
      tabela.colunas.map(({ achados }) => achados.map(({ distintos }) => distintos?.total)),
      [[], [2], []],
    );
    // O CPF do título que está também na coluna conta uma vez.
    assert.deepEqual(item.distintos, {
      cpf: { total: 3, parcial: false },
      cnpj: { total: 1, parcial: false },
      email: { total: 0, parcial: false },
      telefone: { total: 0, parcial: false },
    });
    assert.deepEqual(item.pessoas, {
      base: "cpf",
      total: { total: 3, parcial: false },
      linhasForaDaBase: 0,
    });
  });

  it("nunca é uma coluna do tipo, mesmo com mais documentos do que nomes", async () => {
    const titulos = montarCpfs(4).map((cpf) => `${pontuarCpf(cpf)};;`);
    const { foraDosDados } = await analisarCsv(
      `${titulos.join("\n")}\nordem;cidade;estado\n1;Recife;PE\n2;Olinda;PE\n`,
    );
    assert.deepEqual(foraDosDados, [noMeio("cpf", [1, 2, 3, 4], { celulas: 4, distintos: 4 })]);
  });

  it("inclui o cabeçalho, com o nome da coluna omitido", async () => {
    const { cabecalho, colunas, foraDosDados } = await analisarCsv(
      `ordem;contrato de ${pontuarCpf(CPF)}\n1;em dia\n2;atrasado\n`,
    );
    assert.equal(cabecalho, "achado");
    assert.deepEqual(foraDosDados, [noMeio("cpf", [1], { emTexto: 1, distintos: 1 })]);
    assert.deepEqual(
      colunas.map(({ nomeOmitido, achados }) => ({ nomeOmitido, achados })),
      [
        { nomeOmitido: null, achados: [] },
        { nomeOmitido: "contem-dado", achados: [] },
      ],
    );
  });

  for (const { tipo, montar } of /** @type {const} */ ([
    { tipo: "cpf", montar: montarCpfs },
    { tipo: "cnpj", montar: montarCnpjs },
  ])) {
    it(`tem o ${tipo.toUpperCase()} sem pontuação que confere, e não os outros números`, async () => {
      const [a = "", b = "", c = ""] = montar(3);
      const numeros = [a, comVerificadorErrado(b), comVerificadorErrado(c)];
      const { foraDosDados } = await analisarCsv(
        `Responsável ${numeros.join(" e ")}\nordem;cidade\n1;Recife\n2;Olinda\n`,
      );
      assert.deepEqual(foraDosDados, [noMeio(tipo, [1], { emTexto: 1, distintos: 1 })]);
    });
  }

  it("tem o CPF sem pontuação ao lado de um celular", async () => {
    const { foraDosDados } = await analisarCsv(
      `CPF ${CPF} - plantão 11987654321\nordem;cidade\n1;Recife\n2;Olinda\n`,
    );
    assert.deepEqual(foraDosDados, [noMeio("cpf", [1], { emTexto: 1, distintos: 1 })]);
  });

  it("não tem achado se nenhum número sem pontuação confere", async () => {
    const { foraDosDados } = await analisarCsv(
      `Lote ${comVerificadorErrado(CPF)}\nordem;cidade\n1;Recife\n2;Olinda\n`,
    );
    assert.deepEqual(foraDosDados, []);
  });
});
