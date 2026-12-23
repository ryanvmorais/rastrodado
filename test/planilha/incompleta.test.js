/**
 * @file Testes da leitura incompleta de um XLSX danificado: o que foi lido sai, a tabela atingida é
 * marcada, e as outras não são.
 *
 * O dano aqui é nos bytes compactados, como o de um arquivo copiado pela metade ou de um disco com
 * defeito. O XML malformado tem os testes dele no `xlsx.test.js`; a lista que não confere, no
 * `valores.test.js`; a leitura que o sistema interrompe, no `csv.test.js` e no `xlsx.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { unicaTabela } from "../ajudas/ler-csv.js";
import { comValores, lerPartes } from "../ajudas/ler-xlsx.js";
import {
  celulaDaLista,
  cortarNoMeio,
  estragarParte,
  montarFolha,
  montarTextos,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { Leitura, TabelaJunta } from "../ajudas/juntar-eventos.js" */
/** @import { Parte } from "../ajudas/montar-xlsx.js" */

const QUANTAS = 20_000;
const CORROMPIDA = { codigo: "parte-corrompida", aba: 2 };

/**
 * Sorteia um número para cada posição, sempre o mesmo: números assim quase não se compactam, e o
 * dano no meio dos bytes cai no meio das linhas.
 *
 * @param {number} indice A posição.
 * @returns {number} O número.
 */
const sortear = (indice) => Math.imul(indice + 1, 0x9e3779b1) >>> 0;

const NUMEROS = montarFolha(
  Array.from(
    { length: QUANTAS },
    (_, i) => `<row r="${i + 1}"><c r="A${i + 1}"><v>${sortear(i)}</v></c></row>`,
  ).join(""),
);
const PEQUENA = montarFolha('<row r="1"><c r="A1"><v>5</v></c></row>');

/**
 * Estraga os bytes compactados de uma parte. O tamanho e o CRC-32 continuam os da parte certa.
 *
 * @param {Parte[]} partes As partes do arquivo.
 * @param {string} nome O caminho da parte.
 * @param {(bytes: Buffer) => Uint8Array} estragar Recebe os bytes compactados e devolve os que vão
 *   para o arquivo.
 * @returns {Blob} O arquivo.
 */
const danificar = (partes, nome, estragar) => {
  let achou = false;
  const trocadas = partes.map((parte) => {
    if (parte.nome !== nome) return parte;
    achou = true;
    return estragarParte(parte, estragar);
  });
  assert.ok(achou, `o arquivo não tem a parte ${nome}`);
  return new Blob([montarZip(trocadas)]);
};

const trocarNoMeio = (/** @type {Buffer} */ bytes) => {
  const trocados = Buffer.from(bytes);
  // Um trecho inteiro, e não um byte: sozinho, ele poderia só mudar um número de lugar.
  trocados.fill(0xff, Math.floor(bytes.length / 2), Math.floor(bytes.length / 2) + 64);
  return trocados;
};

const DANOS = [
  { caso: "cortada no meio", estragar: cortarNoMeio },
  { caso: "com bytes trocados no meio", estragar: trocarNoMeio },
];

/**
 * Resume cada tabela de uma leitura.
 *
 * @param {Leitura} leitura O resultado.
 * @returns {{ aba: number, completa: boolean }[]} A posição da aba e se ela saiu completa.
 */
const resumir = ({ tabelas }) =>
  tabelas.map(({ inicio, fim }) => ({ aba: inicio.aba, completa: fim.completa }));

describe("a aba danificada entre duas íntegras", () => {
  const PARTES = partesComAbas([
    { nome: "Um", conteudo: PEQUENA },
    { nome: "Dois", conteudo: NUMEROS },
    { nome: "Três", conteudo: PEQUENA },
  ]);

  for (const { caso, estragar } of DANOS) {
    it(`é a única marcada, e traz as linhas de antes do dano: ${caso}`, async () => {
      const blob = danificar(PARTES, "xl/worksheets/sheet2.xml", estragar);
      const leitura = await juntarEventos(lerPlanilha(blob));
      assert.deepEqual(resumir(leitura), [
        { aba: 1, completa: true },
        { aba: 2, completa: false },
        { aba: 3, completa: true },
      ]);
      assert.deepEqual(leitura.avisos, []);

      const [primeira, { todas, fim }, terceira] =
        /** @type {[TabelaJunta, TabelaJunta, TabelaJunta]} */ (leitura.tabelas);
      for (const integra of [primeira, terceira]) {
        assert.deepEqual(integra.todas, [comValores(1, { 1: 5 })]);
        assert.deepEqual(integra.fim.avisos, []);
      }
      assert.deepEqual(fim.avisos, [CORROMPIDA]);
      assert.ok(todas.length > 1_000 && todas.length < QUANTAS, `leu ${todas.length} linhas`);
      assert.equal(fim.ultimaLinha, todas.at(-1)?.numero);
      // As mil primeiras vêm de bem antes do dano: têm de ser as do arquivo.
      assert.deepEqual(
        todas.slice(0, 1_000).map(({ valores }) => valores[0]),
        Array.from({ length: 1_000 }, (_, i) => sortear(i)),
      );
    });
  }

  it("sai completa sem o dano", async () => {
    const blob = danificar(PARTES, "xl/worksheets/sheet2.xml", (bytes) => bytes);
    const { tabelas } = await juntarEventos(lerPlanilha(blob));
    assert.equal(tabelas[1]?.todas.length, QUANTAS);
    assert.equal(tabelas[1].fim.completa, true);
  });
});

describe("a lista de textos danificada", () => {
  const TEXTOS = montarTextos(
    Array.from({ length: QUANTAS }, (_, i) => `<si><t>t${sortear(i)}</t></si>`).join(""),
  );
  const DA_LISTA = montarFolha(
    Array.from(
      { length: QUANTAS },
      (_, i) => `<row r="${i + 1}">${celulaDaLista(`A${i + 1}`, i)}</row>`,
    ).join(""),
  );
  const PARTES = partesComAbas(
    [
      { nome: "Um", conteudo: PEQUENA },
      { nome: "Dois", conteudo: DA_LISTA },
    ],
    TEXTOS,
  );

  for (const { caso, estragar } of DANOS) {
    it(`deixa incompleta a tabela que a usa, com a conta das células perdidas: ${caso}`, async () => {
      const blob = danificar(PARTES, "xl/sharedStrings.xml", estragar);
      const leitura = await juntarEventos(lerPlanilha(blob));
      assert.deepEqual(resumir(leitura), [
        { aba: 1, completa: true },
        { aba: 2, completa: false },
      ]);

      const { todas, fim } = /** @type {TabelaJunta} */ (leitura.tabelas[1]);
      assert.ok(todas.length > 1_000 && todas.length < QUANTAS, `leu ${todas.length} textos`);
      assert.deepEqual(fim.avisos, [
        { codigo: "texto-ausente", aba: 2, quantidade: QUANTAS - todas.length },
        CORROMPIDA,
      ]);
      assert.deepEqual(
        todas.slice(0, 1_000).map(({ valores }) => valores[0]),
        Array.from({ length: 1_000 }, (_, i) => `t${sortear(i)}`),
      );
    });
  }
});

describe("a aba com mais de uma falha", () => {
  const DA_LISTA = `<row r="1">${celulaDaLista("A1", 0)}</row>`;
  const LARGA = '<row r="2"><c r="E2"><v>1</v></c></row>';
  const SEM_O_DESENHO = [{ tipo: "drawing", alvo: "../drawings/falta.xml" }];
  const DA_ABA = { codigo: "parte-corrompida", aba: 1 };
  const DAS_COLUNAS = { codigo: "limite", aba: 1, limite: "colunas" };

  for (const { caso, linhas, soma, depoisDosTextos = "", relacoes, avisos } of [
    {
      caso: "a lista não confere, e as linhas passam de um limite",
      linhas: DA_LISTA + LARGA,
      soma: 1,
      avisos: [DA_ABA, DAS_COLUNAS],
    },
    {
      caso: "falta o desenho, e as linhas passam de um limite",
      linhas: DA_LISTA + LARGA,
      relacoes: SEM_O_DESENHO,
      avisos: [DA_ABA, DAS_COLUNAS],
    },
    {
      caso: "falta o desenho, e a lista passa de um limite",
      linhas: DA_LISTA,
      depoisDosTextos: `<x a="${"-".repeat(1_000)}"/>`,
      relacoes: SEM_O_DESENHO,
      avisos: [DA_ABA, { codigo: "limite", aba: 1, limite: "caracteresPorMarcacao" }],
    },
    {
      caso: "falta o desenho, e a lista não confere: o mesmo aviso, uma vez",
      linhas: DA_LISTA,
      soma: 1,
      relacoes: SEM_O_DESENHO,
      avisos: [DA_ABA],
    },
  ]) {
    it(`traz o aviso de cada uma: ${caso}`, async () => {
      const partes = partesComAbas(
        [{ nome: "Um", conteudo: montarFolha(linhas), ...(relacoes && { relacoes }) }],
        montarTextos(`<si><t>Ana</t></si>${depoisDosTextos}`),
      ).map((parte) =>
        parte.nome === "xl/sharedStrings.xml" && soma !== undefined ? { ...parte, soma } : parte,
      );
      const { todas, fim } = unicaTabela(
        await lerPartes(partes, { colunas: 4, caracteresPorMarcacao: 500 }),
      );
      assert.deepEqual(todas, [comValores(1, { 1: "Ana" })]);
      assert.equal(fim.completa, false);
      assert.deepEqual(fim.avisos, avisos);
    });
  }
});

describe("o arquivo em que nenhuma tabela pode ser lida", () => {
  const PARTES = partesComAbas([
    { nome: "Um", conteudo: NUMEROS },
    { nome: "Dois", conteudo: NUMEROS },
  ]);
  const SEM_NADA = () => Uint8Array.of(0xff);

  it("é recusado como corrompido, mesmo que a lista de abas esteja inteira", async () => {
    const partes = PARTES.map((parte) =>
      parte.nome.startsWith("xl/worksheets/")
        ? { ...parte, conteudo: SEM_NADA(), comprimida: false, metodo: 8 }
        : parte,
    );
    const leitura = await juntarEventos(lerPlanilha(new Blob([montarZip(partes)])));
    assert.equal(leitura.arquivo?.formato, "xlsx");
    assert.equal(leitura.recusa, "corrompido");
  });

  it("é aceito se uma delas ainda pode, com um aviso para a outra", async () => {
    const blob = danificar(PARTES, "xl/worksheets/sheet1.xml", SEM_NADA);
    const leitura = await juntarEventos(lerPlanilha(blob));
    assert.deepEqual(resumir(leitura), [{ aba: 2, completa: true }]);
    assert.deepEqual(leitura.avisos, [
      { codigo: "aba-nao-lida", aba: 1, motivo: "parte-corrompida" },
    ]);
  });
});
