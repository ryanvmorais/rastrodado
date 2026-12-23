/**
 * @file Testes do leitor com arquivos estragados em centenas de pontos.
 *
 * Os outros testes estragam o que alguém imaginou. Aqui o ponto e o dano são sorteados, sempre com
 * a mesma semente, e o que se confere vale para qualquer arquivo: nenhuma exceção escapa, nenhum
 * erro é do próprio leitor, nenhum aviso repete a planilha e nenhuma perda fica sem aviso. A ordem
 * dos eventos é conferida pelo `juntarEventos`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inspect } from "node:util";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { BOM_LE, montar, utf16le, utf8, windows1252 } from "../ajudas/codificar.js";
import { criarSorteio, estragar } from "../ajudas/estragar.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import {
  celulaDaLista,
  celulaDeTexto,
  montarFolha,
  montarTextos,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { Leitura } from "../ajudas/juntar-eventos.js" */

// O dano troca poucos bytes: se um aviso repetisse o texto, uma das palavras sairia inteira.
const PLANTADAS = ["Zuleica", "Plantada", "Quixeramobim"];
const PLANTADO = PLANTADAS.join(" ");

// Os bytes que dizem que o arquivo é um ZIP. Cortado antes deles, um XLSX é só a letra P, que é um
// texto como outro qualquer.
const ASSINATURA = 4;

// Fixa: a falha de hoje se repete na próxima vez, no mesmo ponto.
const SEMENTE = 20_261_223;

/**
 * Lê um arquivo estragado e confere o que vale para todos.
 *
 * @param {Uint8Array<ArrayBuffer>} bytes O conteúdo.
 * @param {string} onde O que foi feito com ele, para a mensagem de falha.
 * @returns {Promise<Leitura>} O resultado.
 */
const lerEstragado = async (bytes, onde) => {
  /** @type {Leitura} */
  let leitura;
  try {
    leitura = await juntarEventos(lerPlanilha(new File([bytes], `${PLANTADO}.xlsx`)));
  } catch (erro) {
    throw new Error(`a leitura lançou uma exceção: ${onde}`, { cause: erro });
  }
  const { avisos, recusa, tabelas } = leitura;
  const ditos = inspect([avisos, recusa, tabelas.map(({ fim }) => fim)], {
    depth: Infinity,
    maxArrayLength: Infinity,
    maxStringLength: Infinity,
  });
  assert.equal(ditos.includes("falha-interna"), false, `o leitor errou: ${onde}`);
  for (const palavra of PLANTADAS) {
    assert.equal(ditos.includes(palavra), false, `um aviso repetiu a planilha: ${onde}`);
  }
  return leitura;
};

/**
 * Diz se a leitura não acusa nenhuma falta.
 *
 * @param {Leitura} leitura O resultado.
 * @returns {boolean} `true` se ela foi aceita, sem nenhum aviso e com toda tabela completa.
 */
const semNenhumAviso = ({ recusa, avisos, tabelas }) =>
  recusa === null &&
  avisos?.length === 0 &&
  tabelas.every(({ fim }) => fim.completa && fim.avisos.length === 0);

describe("um XLSX estragado em qualquer ponto", () => {
  const LINHAS = Array.from({ length: 12 }, (_, i) => {
    const numero = i + 2;
    const valor = `<c r="B${numero}"><v>${numero * 37}</v></c>`;
    return `<row r="${numero}">${celulaDaLista(`A${numero}`, numero)}${valor}</row>`;
  });
  const PARTES = partesComAbas(
    [
      {
        nome: PLANTADO,
        conteudo: montarFolha(
          `<row r="1">${celulaDaLista("A1", 0)}${celulaDeTexto("B1", `${PLANTADO} 2`)}</row>` +
            LINHAS.join(""),
          "",
          '<cols><col min="2" max="2" hidden="1"/></cols>',
        ),
      },
      {
        nome: `${PLANTADO} 2`,
        estado: "hidden",
        conteudo: montarFolha(
          `<row r="3">${celulaDeTexto("A3", PLANTADO)}<c r="C3" t="b"><v>1</v></c>` +
            `<c r="D3" t="str"><f>A3</f><v>${PLANTADO}</v></c><c r="E3" t="e"><v>#N/A</v></c></row>`,
        ),
      },
    ],
    montarTextos(Array.from({ length: 14 }, (_, i) => `<si><t>${PLANTADO} ${i}</t></si>`).join("")),
  );

  for (const { caso, partes, zip64 } of [
    { caso: "compactado", partes: PARTES, zip64: false },
    {
      caso: "sem compactar",
      partes: PARTES.map((parte) => ({ ...parte, comprimida: false })),
      zip64: false,
    },
    { caso: "no formato dos arquivos grandes", partes: PARTES, zip64: true },
  ]) {
    it(`dá o resultado certo, um aviso ou a recusa: ${caso}`, async () => {
      const bytes = montarZip(partes, { zip64 });
      const certa = await lerEstragado(bytes, "sem dano");
      assert.equal(semNenhumAviso(certa), true, "o arquivo certo não pode ter avisos");
      assert.ok(inspect(certa.tabelas, { depth: Infinity }).includes(PLANTADO));

      let comAviso = 0;
      let recusadas = 0;
      for (const estragado of estragar(bytes, 150, criarSorteio(SEMENTE), ASSINATURA)) {
        const leitura = await lerEstragado(estragado.bytes, estragado.onde);
        if (leitura.recusa !== null) recusadas += 1;
        else if (semNenhumAviso(leitura)) assert.deepEqual(leitura, certa, estragado.onde);
        else comAviso += 1;
      }
      // Sem isto, um leitor que recusasse tudo passaria.
      assert.ok(comAviso > 50, `só ${comAviso} leituras saíram com aviso`);
      assert.ok(recusadas > 50, `só ${recusadas} foram recusadas`);
    });
  }

  it("não quebra o leitor se o estrago está no XML e o ZIP confere", async () => {
    // Quem grava o arquivo errado grava também o CRC-32 do que errou: aqui só o XML acusa.
    const sortear = criarSorteio(7);
    let lidas = 0;
    for (const { nome, conteudo } of PARTES) {
      for (const { bytes, onde } of estragar(Buffer.from(conteudo), 25, sortear)) {
        const partes = PARTES.map((p) => (p.nome === nome ? { ...p, conteudo: bytes } : p));
        const { recusa } = await lerEstragado(montarZip(partes), `${nome} ${onde}`);
        if (recusa === null) lidas += 1;
      }
    }
    assert.ok(lidas > 100, `só ${lidas} foram lidas`);
  });
});

describe("um CSV estragado em qualquer ponto", () => {
  const TEXTO =
    `${PLANTADO};cidade;"observação"\r\n` +
    Array.from({ length: 12 }, (_, i) => `${PLANTADO};"São ""José"" ${i}";"a;b\r\nc"\r\n`).join("");

  for (const { caso, bytes } of [
    { caso: "em UTF-8", bytes: utf8(TEXTO) },
    { caso: "em Windows-1252", bytes: windows1252(TEXTO) },
    { caso: "em UTF-16", bytes: montar(BOM_LE, utf16le(TEXTO)) },
  ]) {
    it(`tem nas células todo o texto que restou: ${caso}`, async () => {
      let lidas = 0;
      for (const estragado of estragar(bytes, 150, criarSorteio(SEMENTE), ASSINATURA)) {
        const { arquivo, tabelas, recusa } = await lerEstragado(estragado.bytes, estragado.onde);
        if (recusa !== null) continue;
        lidas += 1;
        const separador = arquivo?.separador ?? "\n";
        /**
         * @param {string} texto Um texto.
         * @returns {string} Só o que é conteúdo: a aspa, o separador e a quebra de linha podem
         *   estar dentro de uma célula ou entre duas.
         */
        const soConteudo = (texto) => texto.replace(/["\r\n]/g, "").replaceAll(separador, "");
        // Não há como saber que um CSV foi cortado ou mudado: vale o que está nos bytes.
        const noArquivo = new TextDecoder(arquivo?.codificacao ?? "utf-8").decode(estragado.bytes);
        const nasCelulas = tabelas.flatMap(({ todas }) => todas.flatMap(({ valores }) => valores));
        assert.equal(soConteudo(nasCelulas.join("")), soConteudo(noArquivo), estragado.onde);
      }
      assert.ok(lidas > 300, `só ${lidas} foram lidas`);
    });
  }
});
