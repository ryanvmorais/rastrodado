/**
 * @file Testes do e-mail: os endereços reconhecidos, a coluna deles, o que está no meio de um texto
 * e o número que faz parte de um endereço.
 *
 * Os endereços são do `example.com`, reservado para exemplos, ou de domínios que não existem.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarColuna, analisarUm } from "../ajudas/juntar-analise.js";
import { montarCnpjs, montarCpfs, pontuarCpf } from "../ajudas/montar-documentos.js";

/** @import { Achado } from "../../public/js/motor/analise/coluna.js" */

/**
 * Escreve o achado esperado.
 *
 * @param {number} distintos Quantos endereços diferentes.
 * @param {Partial<Achado>} campos Os que não são os de uma coluna sem nada.
 * @returns {Achado} O achado.
 */
const email = (distintos, campos) => ({
  tipo: "email",
  veredito: "coluna",
  celulas: 0,
  emTexto: 0,
  recuperados: 0,
  distintos: { total: distintos, parcial: false },
  linhas: [],
  ...campos,
});

const ANA = "ana@example.com";
const BIA = "bia@example.com";
const CAIO = "caio@example.com";

// ---------------------------------------------------------------------------
// OS ENDEREÇOS
// ---------------------------------------------------------------------------

describe("um endereço de e-mail", () => {
  for (const { caso, valor } of [
    { caso: "simples", valor: ANA },
    {
      caso: "com ponto, hífen, sublinhado, mais e porcentagem",
      valor: "ana.lima-souza_2+loja%x@example.com",
    },
    { caso: "que começa por sublinhado", valor: "_ana@example.com" },
    { caso: "que começa por algarismo", valor: "1ana@example.com" },
    { caso: "em maiúsculas", valor: "ANA@EXAMPLE.COM" },
    { caso: "com vários níveis de domínio", valor: "ana@mail.loja.example.com.br" },
    { caso: "com hífen e algarismo no domínio", valor: "ana@loja-24.example" },
    { caso: "com uma letra só em cada parte", valor: "a@b.co" },
    { caso: "com acento", valor: "joão@açaí.example" },
    { caso: "com cada letra acentuada do português", valor: "áàâãéêíóôõúüç@example.com" },
    { caso: "com cada uma delas em maiúscula", valor: "ÁÀÂÃÉÊÍÓÔÕÚÜÇ@EXAMPLE.COM" },
    { caso: "com oito níveis antes do fim do domínio", valor: `ana@${"n.".repeat(7)}example.com` },
    { caso: "com 64 caracteres antes do arroba", valor: `${"a".repeat(64)}@example.com` },
    { caso: "com 63 caracteres num nível do domínio", valor: `ana@${"a".repeat(63)}.com` },
  ]) {
    it(`é reconhecido ${caso}`, async () => {
      const { achados } = await analisarColuna([valor]);
      assert.deepEqual(achados, [email(1, { celulas: 1 })]);
    });
  }

  for (const { caso, valor } of [
    { caso: "sem o arroba", valor: "ana.example.com" },
    { caso: "sem nada antes do arroba", valor: "@example.com" },
    { caso: "sem o domínio", valor: "ana@" },
    { caso: "com o domínio sem ponto", valor: "ana@example" },
    { caso: "com dois arrobas seguidos", valor: "ana@@example.com" },
    { caso: "com dois pontos finais seguidos no domínio", valor: "ana@example..com" },
    { caso: "com o domínio começado por hífen", valor: "ana@-example.com" },
    { caso: "com um nível do domínio terminado por hífen", valor: "ana@example-.com" },
    { caso: "com uma letra só no fim do domínio", valor: "ana@example.c" },
    { caso: "com algarismo no fim do domínio", valor: "ana@example.com1" },
    { caso: "com espaço depois do arroba", valor: "ana@ example.com" },
    { caso: "com 65 caracteres antes do arroba", valor: `${"a".repeat(65)}@example.com` },
    { caso: "com 64 caracteres num nível do domínio", valor: `ana@${"a".repeat(64)}.com` },
  ]) {
    it(`não é reconhecido ${caso}`, async () => {
      const { achados, preenchidas } = await analisarColuna([valor]);
      assert.deepEqual({ achados, preenchidas }, { achados: [], preenchidas: 1 });
    });
  }
});

// ---------------------------------------------------------------------------
// A COLUNA
// ---------------------------------------------------------------------------

describe("a coluna com e-mail", () => {
  it("é do tipo se ele é a maioria, e conta também os que estão em texto", async () => {
    const { achados } = await analisarColuna([
      ANA,
      BIA,
      BIA,
      `${CAIO} (trabalho)`,
      "não informado",
    ]);
    assert.deepEqual(achados, [email(3, { celulas: 3, emTexto: 1 })]);
  });

  it("não é do tipo se ele é exatamente a metade", async () => {
    const { achados } = await analisarColuna([ANA, "não informado"]);
    assert.deepEqual(achados, [email(1, { veredito: "no-meio", celulas: 1, linhas: [2] })]);
  });

  it("não é do tipo se só a soma com um documento é a maioria", async () => {
    const { achados } = await analisarColuna([
      ...montarCpfs(2),
      ANA,
      BIA,
      "não informado",
      "não informado",
      "não informado",
    ]);
    assert.deepEqual(achados, [
      {
        ...email(2, { veredito: "no-meio", celulas: 2, linhas: [2, 3] }),
        tipo: "cpf",
      },
      email(2, { veredito: "no-meio", celulas: 2, linhas: [4, 5] }),
    ]);
  });

  it("conta uma vez o endereço em maiúsculas e em minúsculas", async () => {
    const { achados } = await analisarColuna([ANA, ANA.toUpperCase(), "Ana@Example.com", BIA]);
    assert.deepEqual(achados, [email(2, { celulas: 4 })]);
  });

  it("não perde nem repete os endereços quando são muitos", async () => {
    const enderecos = Array.from({ length: 3_000 }, (_, indice) => `cliente${indice}@example.com`);
    const { achados } = await analisarColuna([...enderecos, ...[...enderecos].reverse()]);
    assert.deepEqual(achados, [email(3_000, { celulas: 6_000 })]);
  });
});

// ---------------------------------------------------------------------------
// NO MEIO DE UM TEXTO
// O cabeçalho é a linha 1: a primeira célula da coluna está na linha 2.
// ---------------------------------------------------------------------------

describe("o e-mail no meio de um texto", () => {
  it("é achado com a quantidade e as linhas, também dois na mesma célula", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      `avisar ${ANA}, com cópia para ${BIA}`,
      "retornar em maio",
      `resposta de ${ANA}`,
    ]);
    assert.deepEqual(achados, [email(2, { veredito: "no-meio", emTexto: 3, linhas: [3, 5] })]);
  });

  for (const { caso, valor } of [
    { caso: "entre sinais de menor e maior", valor: `Ana Lima <${ANA}>` },
    { caso: "depois de dois-pontos", valor: `mailto:${ANA}` },
    { caso: "depois de um hífen", valor: `-${ANA}` },
    { caso: "antes de um ponto final", valor: `avisar ${ANA}.` },
    { caso: "antes de uma vírgula", valor: `${ANA}, da loja` },
    { caso: "antes de outro arroba", valor: `${ANA}@example.com` },
  ]) {
    it(`é achado inteiro ${caso}`, async () => {
      // A segunda célula tem o mesmo endereço sozinho: um pedaço dele contaria como outro.
      const { achados } = await analisarColuna([valor, ANA, "sem pendências"]);
      assert.deepEqual(achados, [
        email(1, { veredito: "no-meio", celulas: 1, emTexto: 1, linhas: [2, 3] }),
      ]);
    });
  }

  it("é achado nas linhas acima dos dados", async () => {
    const { tabelas, distintos } = await analisarUm(
      new Blob([`Dúvidas: ${ANA}\nordem;cidade;valor\n1;Recife;10\n2;Olinda;20\n`]),
    );
    assert.deepEqual(tabelas[0]?.foraDosDados, [
      email(1, { veredito: "no-meio", emTexto: 1, linhas: [1] }),
    ]);
    assert.deepEqual(distintos.email, { total: 1, parcial: false });
  });
});

// ---------------------------------------------------------------------------
// O NÚMERO DENTRO DO ENDEREÇO
// ---------------------------------------------------------------------------

describe("o número que faz parte de um e-mail", () => {
  const [cpf = "", outroCpf = ""] = montarCpfs(2);
  const [cnpjComLetras = ""] = montarCnpjs(1, "Z7");

  for (const { caso, endereco } of [
    { caso: "um CPF sem pontuação", endereco: `${cpf}@example.com` },
    { caso: "um CPF pontuado", endereco: `${pontuarCpf(cpf)}@example.com` },
    { caso: "um CPF antes de um nome", endereco: `${cpf}.ana@example.com` },
    { caso: "um CNPJ com letras", endereco: `${cnpjComLetras}@EXAMPLE.COM` },
    { caso: "um CPF mascarado", endereco: "xxx258369-xx@example.com" },
  ]) {
    it(`não conta como ${caso}, nem como coincidência`, async () => {
      const { achados, coincidencias } = await analisarColuna([endereco]);
      assert.deepEqual(
        { achados, coincidencias },
        { achados: [email(1, { celulas: 1 })], coincidencias: 0 },
      );
    });
  }

  it("não esconde o documento que está ao lado do endereço", async () => {
    const { achados } = await analisarColuna([
      "sem pendências",
      `${cpf}@example.com, CPF ${pontuarCpf(outroCpf)}`,
    ]);
    const noMeio = email(1, { veredito: "no-meio", emTexto: 1, linhas: [3] });
    assert.deepEqual(achados, [{ ...noMeio, tipo: "cpf" }, noMeio]);
  });

  it("não faz do documento ao lado do endereço uma célula inteira", async () => {
    const { achados } = await analisarColuna([`${cpf} ${ANA}`]);
    const noMeio = email(1, { veredito: "no-meio", emTexto: 1, linhas: [2] });
    assert.deepEqual(achados, [{ ...noMeio, tipo: "cpf" }, noMeio]);
  });
});
