/**
 * @file Testes da codificação de um CSV: qual ela é, o acento que sai certo e o que não se lê.
 *
 * Os bytes de cada codificação são montados aqui, com dados inventados.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { BlobControlado } from "../ajudas/blob-controlado.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import { lerBytesDosDoisJeitos, linha, unicaTabela } from "../ajudas/ler-csv.js";

const BOM_UTF8 = [0xef, 0xbb, 0xbf];
const BOM_LE = [0xff, 0xfe];
const BOM_BE = [0xfe, 0xff];

// O que o decodificador põe no lugar de um byte que não entende.
const ILEGIVEL = String.fromCharCode(0xfffd);

/**
 * Junta números e listas de bytes num arquivo só.
 *
 * @param {...(number | Iterable<number>)} partes Os bytes, na ordem.
 * @returns {Uint8Array<ArrayBuffer>} O arquivo.
 */
const montar = (...partes) =>
  Uint8Array.from(partes.flatMap((parte) => (typeof parte === "number" ? [parte] : [...parte])));

/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em UTF-8.
 */
const utf8 = (texto) => new TextEncoder().encode(texto);
/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em UTF-16, com o byte menor antes.
 */
const utf16le = (texto) => Buffer.from(texto, "utf16le");
/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em UTF-16, com o byte maior antes.
 */
const utf16be = (texto) => Buffer.from(texto, "utf16le").swap16();

// Os caracteres fora do Latin-1 que o Windows-1252 põe entre 0x80 e 0x9F.
const DO_WINDOWS = new Map([
  ["€", 0x80],
  ["\u201c", 0x93],
  ["\u201d", 0x94],
  ["\u2013", 0x96],
]);
/**
 * @param {string} texto O texto.
 * @returns {Uint8Array} Ele em Windows-1252.
 */
const windows1252 = (texto) =>
  Uint8Array.from(texto, (letra) => DO_WINDOWS.get(letra) ?? letra.charCodeAt(0));

describe("a codificação", () => {
  const TEXTO = "ação;situação\nJosé \u201cZé\u201d \u2013 10 €;não\nÂngela;pôr à mão\n";
  const LINHAS = [
    linha(1, ["ação", "situação"]),
    linha(2, ["José \u201cZé\u201d \u2013 10 €", "não"]),
    linha(3, ["Ângela", "pôr à mão"]),
  ];

  for (const { caso, bytes, codificacao } of [
    { caso: "UTF-8 sem BOM", bytes: montar(utf8(TEXTO)), codificacao: "utf-8" },
    { caso: "UTF-8 com BOM", bytes: montar(BOM_UTF8, utf8(TEXTO)), codificacao: "utf-8" },
    {
      caso: "UTF-16 com BOM, byte menor antes",
      bytes: montar(BOM_LE, utf16le(TEXTO)),
      codificacao: "utf-16le",
    },
    {
      caso: "UTF-16 com BOM, byte maior antes",
      bytes: montar(BOM_BE, utf16be(TEXTO)),
      codificacao: "utf-16be",
    },
    {
      caso: "UTF-16 sem BOM, byte menor antes",
      bytes: montar(utf16le(TEXTO)),
      codificacao: "utf-16le",
    },
    {
      caso: "UTF-16 sem BOM, byte maior antes",
      bytes: montar(utf16be(TEXTO)),
      codificacao: "utf-16be",
    },
    { caso: "Windows-1252", bytes: montar(windows1252(TEXTO)), codificacao: "windows-1252" },
  ]) {
    it(`é descoberta, e as letras acentuadas saem certas: ${caso}`, async () => {
      const leitura = await lerBytesDosDoisJeitos(bytes, TEXTO.indexOf("\n"));
      assert.equal(leitura.arquivo?.codificacao, codificacao);
      const { todas, fim } = unicaTabela(leitura);
      assert.deepEqual(todas, LINHAS);
      assert.deepEqual(fim.avisos, []);
    });
  }

  for (const { caso, bom, codificar, codificacao } of [
    { caso: "byte menor antes", bom: BOM_LE, codificar: utf16le, codificacao: "utf-16le" },
    { caso: "byte maior antes", bom: BOM_BE, codificar: utf16be, codificacao: "utf-16be" },
  ]) {
    it(`é a do BOM, mesmo que poucos bytes sejam zero: ${caso}`, async () => {
      const bytes = montar(bom, codificar("Σωκράτης;Αθήνα\nΠλάτων;Αθήνα\n"));
      const leitura = await lerBytesDosDoisJeitos(bytes, 14);
      assert.equal(leitura.arquivo?.codificacao, codificacao);
      assert.deepEqual(unicaTabela(leitura).todas, [
        linha(1, ["Σωκράτης", "Αθήνα"]),
        linha(2, ["Πλάτων", "Αθήνα"]),
      ]);
    });
  }

  for (const { codificar, codificacao } of [
    { codificar: utf8, codificacao: "utf-8" },
    { codificar: windows1252, codificacao: "windows-1252" },
  ]) {
    it(`é a certa se o único acento está na última linha: ${codificacao}`, async () => {
      // Em pedaços, como o sistema entrega um arquivo grande: o acento só chega no último.
      const comuns = 1_000;
      const texto = `${"nome;cidade\n".repeat(comuns)}José;Pará\n`;
      const bytes = codificar(texto);
      const pedacos = [];
      for (let i = 0; i < bytes.length; i += 1_500) pedacos.push(bytes.subarray(i, i + 1_500));
      const leitura = await juntarEventos(lerPlanilha(new BlobControlado(pedacos)));
      assert.equal(leitura.arquivo?.codificacao, codificacao);
      assert.deepEqual(unicaTabela(leitura).todas.at(-1), linha(comuns + 1, ["José", "Pará"]));
    });
  }

  it("é Windows-1252 se o último byte seria só o começo de um caractere em UTF-8", async () => {
    const leitura = await lerBytesDosDoisJeitos(montar(windows1252("a;b\nx;É")), 3);
    assert.equal(leitura.arquivo?.codificacao, "windows-1252");
    assert.deepEqual(unicaTabela(leitura).todas, [linha(1, ["a", "b"]), linha(2, ["x", "É"])]);
  });
});

describe("os caracteres ilegíveis", () => {
  // Metade de um par, sem a outra: o UTF-16 não a explica.
  const MEIO_PAR = "\uD83D";

  for (const { caso, bytes, valor, quantidade } of [
    {
      caso: "UTF-8, no meio",
      bytes: montar(BOM_UTF8, utf8("a;b\nx"), 0xff, utf8("y"), 0xe7, utf8("z;w\n")),
      valor: `x${ILEGIVEL}y${ILEGIVEL}z`,
      quantidade: 2,
    },
    {
      caso: "UTF-16 com o byte menor antes, no meio",
      bytes: montar(BOM_LE, utf16le(`a;b\nx${MEIO_PAR}y;w\n`)),
      valor: `x${ILEGIVEL}y`,
      quantidade: 1,
    },
    {
      caso: "UTF-16 com o byte maior antes, no meio",
      bytes: montar(BOM_BE, utf16be(`a;b\nx${MEIO_PAR}y;w\n`)),
      valor: `x${ILEGIVEL}y`,
      quantidade: 1,
    },
    {
      caso: "ao lado de um que já estava escrito no arquivo",
      bytes: montar(BOM_UTF8, utf8(`a;b\n${ILEGIVEL}`), 0xff, utf8(";w\n")),
      valor: `${ILEGIVEL}${ILEGIVEL}`,
      quantidade: 1,
    },
  ]) {
    it(`são contados num aviso, e o resto da célula é lido: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(await lerBytesDosDoisJeitos(bytes, 3));
      assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, [valor, "w"])]);
      assert.deepEqual(fim.avisos, [{ codigo: "caracteres-ilegiveis", aba: 1, quantidade }]);
      assert.equal(fim.completa, true);
    });
  }

  it("incluem o cortado no fim do arquivo", async () => {
    const bytes = montar(BOM_LE, utf16le("a;b\nx;y"), 0x7a);
    const { todas, fim } = unicaTabela(await lerBytesDosDoisJeitos(bytes, 3));
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["x", `y${ILEGIVEL}`])]);
    assert.deepEqual(fim.avisos, [{ codigo: "caracteres-ilegiveis", aba: 1, quantidade: 1 }]);
  });

  for (const { caso, bytes } of [
    { caso: "UTF-8 sem BOM", bytes: montar(utf8(`a;b\n${ILEGIVEL};w\n`)) },
    { caso: "UTF-8 com BOM", bytes: montar(BOM_UTF8, utf8(`a;b\n${ILEGIVEL};w\n`)) },
    { caso: "byte menor antes", bytes: montar(BOM_LE, utf16le(`a;b\n${ILEGIVEL};w\n`)) },
    { caso: "byte maior antes", bytes: montar(BOM_BE, utf16be(`a;b\n${ILEGIVEL};w\n`)) },
  ]) {
    it(`não incluem o sinal que o próprio arquivo traz escrito: ${caso}`, async () => {
      const { todas, fim } = unicaTabela(await lerBytesDosDoisJeitos(bytes, 3));
      assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, [ILEGIVEL, "w"])]);
      assert.deepEqual(fim.avisos, []);
    });
  }
});

describe("a descoberta que não chega ao fim", () => {
  const erroDoSistema = new Error("o arquivo sumiu");

  it("não toma por outra codificação o caractere que a interrupção cortou", async () => {
    // O primeiro byte de um "ã" em UTF-8.
    const blob = new BlobControlado([utf8("a;b\nação;d\ne"), Uint8Array.of(0xc3)], erroDoSistema);
    const leitura = await juntarEventos(lerPlanilha(blob));
    assert.equal(leitura.arquivo?.codificacao, "utf-8");
    const { todas, fim } = unicaTabela(leitura);
    assert.deepEqual(todas, [linha(1, ["a", "b"]), linha(2, ["ação", "d"])]);
    assert.deepEqual(fim.avisos, [{ codigo: "leitura-interrompida", aba: 1 }]);
  });

  it("usa o que já viu do começo", async () => {
    const blob = new BlobControlado([montar(BOM_LE, utf16le("a;b\nc;d\ne"))], erroDoSistema);
    const leitura = await juntarEventos(lerPlanilha(blob));
    assert.equal(leitura.arquivo?.codificacao, "utf-16le");
    assert.deepEqual(unicaTabela(leitura).todas, [linha(1, ["a", "b"]), linha(2, ["c", "d"])]);
  });

  for (const { caso, comeco } of [
    { caso: "o BOM já decidiu", comeco: BOM_UTF8 },
    { caso: "um byte já não era UTF-8", comeco: windows1252("ação;b\n") },
  ]) {
    it(`libera o arquivo se ${caso}`, async () => {
      const comum = utf8("nome;cidade\n".repeat(1_000));
      const blob = new BlobControlado([montar(comeco), comum, comum, comum]);
      await juntarEventos(lerPlanilha(blob));
      assert.equal(blob.abertas, 0);
    });
  }
});
