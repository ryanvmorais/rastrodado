/**
 * @file Testes do código de saída nos casos que nenhum arquivo pequeno produz: cada motivo de
 * recusa e o limite de valores distintos. Os outros são os do `executar.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { decidirCodigo } from "../../cli/codigo.js";
import { analisarUm } from "../ajudas/juntar-analise.js";
import { montarCpfs } from "../ajudas/montar-documentos.js";

/** @import { MotivoDeRecusa } from "../../public/js/motor/planilha/avisos.js" */

// Uma entrada por motivo: o `tsc` reprova a tabela a que faltar um.
/** @type {Record<MotivoDeRecusa, 2>} */
const MOTIVOS = {
  vazio: 2,
  "tipo-desconhecido": 2,
  "xls-antigo": 2,
  xlsb: 2,
  ods: 2,
  "com-senha": 2,
  html: 2,
  "git-lfs": 2,
  corrompido: 2,
  limite: 2,
  "leitura-interrompida": 2,
  "falha-interna": 2,
};

const COM_ACHADO = await analisarUm(new Blob([`CPF\n${montarCpfs(3).join("\n")}\n`]));
const SEM_ACHADO = await analisarUm(new Blob(["Produto;Preço\nLápis;3,90\n"]));

describe("decidirCodigo", () => {
  it("controle: sem recusa, é 0 sem achados e 1 com eles", () => {
    assert.equal(decidirCodigo([SEM_ACHADO], 0, null), 0);
    assert.equal(decidirCodigo([COM_ACHADO], 0, null), 1);
    assert.equal(decidirCodigo([SEM_ACHADO, COM_ACHADO, SEM_ACHADO], 0, null), 1);
  });

  for (const [motivo, codigo] of Object.entries(MOTIVOS)) {
    it(`é 2 com um arquivo recusado, mesmo entre outros: ${motivo}`, () => {
      const recusa = {
        tipo: /** @type {const} */ ("recusa"),
        arquivo: 1,
        motivo: /** @type {MotivoDeRecusa} */ (motivo),
      };
      assert.equal(decidirCodigo([recusa], 0, null), codigo);
      assert.equal(decidirCodigo([COM_ACHADO, recusa, SEM_ACHADO], 0, null), codigo);
    });
  }

  it("é 2 com um caminho que não pôde ser aberto, mesmo com um achado", () => {
    assert.equal(decidirCodigo([], 1, null), 2);
    assert.equal(decidirCodigo([COM_ACHADO], 1, null), 2);
  });

  it("é 2 com uma tabela lida só em parte, com achado ou sem, mesmo entre outras", async () => {
    for (const [valor, inteira] of /** @type {const} */ ([
      ["Lápis", 0],
      ["a@exemplo.com.br", 1],
    ])) {
      const csv = new Blob([`Dado;Preço\n${valor};3,90\nCaneta;4,50;sobra\n`]);
      const emParte = await analisarUm(csv, { colunas: 2 });
      // Controle: o que falta está só na tabela, e, sem o limite, o mesmo arquivo é lido inteiro.
      assert.deepEqual([emParte.avisos.length, emParte.tabelas[0]?.avisos.length], [0, 1]);
      assert.equal(decidirCodigo([await analisarUm(csv)], 0, null), inteira);

      assert.equal(decidirCodigo([emParte], 0, null), 2);
      assert.equal(decidirCodigo([COM_ACHADO, emParte, SEM_ACHADO], 0, null), 2);
    }
  });

  it("com valores distintos demais, continua 1: tudo foi lido, e só a conta é parcial", async () => {
    const cpfs = montarCpfs(50).join("\n");
    const item = await analisarUm(new Blob([`CPF\n${cpfs}\n`]), { valoresGuardados: 10 });
    assert.deepEqual(item.avisos, [{ codigo: "limite-de-distintos" }]);

    assert.equal(decidirCodigo([item], 0, null), 1);
  });
});
