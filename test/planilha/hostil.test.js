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

/**
 * Cria um sorteio que dá sempre a mesma sequência (o algoritmo é o mulberry32).
 *
 * @param {number} semente De onde ela parte.
 * @returns {(ate: number) => number} Sorteia um inteiro, de 0 até antes do número dado.
 */
const criarSorteio = (semente) => {
  let estado = semente;
  return (ate) => {
    estado = (estado + 0x6d2b79f5) | 0;
    let t = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 2 ** 32) * ate);
  };
};

/**
 * @callback Dano
 * @param {Buffer} bytes O conteúdo certo, que não muda.
 * @param {number} ponto Onde o dano acontece.
 * @param {(ate: number) => number} sortear O sorteio, para o tamanho dele.
 * @returns {Buffer} O conteúdo estragado.
 */

/** @type {Record<string, Dano>} */
const DANOS = {
  cortado: (bytes, ponto) => bytes.subarray(0, ponto),
  "com um byte trocado": (bytes, ponto, sortear) => {
    const trocados = Buffer.from(bytes);
    // Nunca pelo mesmo: somar de 1 a 255 sempre muda o byte.
    trocados[ponto] = ((bytes[ponto] ?? 0) + 1 + sortear(255)) % 256;
    return trocados;
  },
  "com um trecho zerado": (bytes, ponto, sortear) =>
    Buffer.from(bytes).fill(0, ponto, Math.min(ponto + 1 + sortear(40), bytes.length)),
  "com um trecho a menos": (bytes, ponto, sortear) =>
    Buffer.concat([bytes.subarray(0, ponto), bytes.subarray(ponto + 1 + sortear(40))]),
  "com um trecho repetido": (bytes, ponto, sortear) =>
    Buffer.concat([bytes.subarray(0, ponto + 1 + sortear(40)), bytes.subarray(ponto)]),
};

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
 * Lê o arquivo com cada dano, em pontos sorteados.
 *
 * @param {Uint8Array} inteiro O conteúdo certo.
 * @param {number} quantos Quantos pontos em cada dano.
 * @param {(leitura: Leitura, bytes: Uint8Array, onde: string) => void} conferir Confere o que é
 *   próprio do formato.
 */
const estragar = async (inteiro, quantos, conferir) => {
  const sortear = criarSorteio(20_261_223);
  for (const [dano, aplicar] of Object.entries(DANOS)) {
    for (let i = 0; i < quantos; i += 1) {
      const ponto = ASSINATURA + sortear(inteiro.length - ASSINATURA);
      const bytes = Uint8Array.from(aplicar(Buffer.from(inteiro), ponto, sortear));
      const onde = `${dano}, no byte ${ponto} de ${inteiro.length}`;
      conferir(await lerEstragado(bytes, onde), bytes, onde);
    }
  }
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
      await estragar(bytes, 150, (leitura, _, onde) => {
        if (leitura.recusa !== null) recusadas += 1;
        else if (semNenhumAviso(leitura)) assert.deepEqual(leitura, certa, onde);
        else comAviso += 1;
      });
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
      const inteiro = Buffer.from(conteudo);
      for (const [dano, aplicar] of Object.entries(DANOS)) {
        for (let i = 0; i < 25; i += 1) {
          const ponto = sortear(inteiro.length);
          const estragado = aplicar(inteiro, ponto, sortear);
          const partes = PARTES.map((p) => (p.nome === nome ? { ...p, conteudo: estragado } : p));
          const onde = `${nome} ${dano}, no byte ${ponto}`;
          const { recusa } = await lerEstragado(montarZip(partes), onde);
          if (recusa === null) lidas += 1;
        }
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
      await estragar(bytes, 150, ({ arquivo, tabelas, recusa }, estragados, onde) => {
        if (recusa !== null) return;
        lidas += 1;
        const separador = arquivo?.separador ?? "\n";
        /**
         * @param {string} texto Um texto.
         * @returns {string} Só o que é conteúdo: a aspa, o separador e a quebra de linha podem
         *   estar dentro de uma célula ou entre duas.
         */
        const soConteudo = (texto) => texto.replace(/["\r\n]/g, "").replaceAll(separador, "");
        // Não há como saber que um CSV foi cortado ou mudado: vale o que está nos bytes.
        const noArquivo = new TextDecoder(arquivo?.codificacao ?? "utf-8").decode(estragados);
        const nasCelulas = tabelas.flatMap(({ todas }) => todas.flatMap(({ valores }) => valores));
        assert.equal(soConteudo(nasCelulas.join("")), soConteudo(noArquivo), onde);
      });
      assert.ok(lidas > 300, `só ${lidas} foram lidas`);
    });
  }
});
