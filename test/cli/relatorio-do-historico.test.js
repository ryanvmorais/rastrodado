/**
 * @file Testes do resultado de um histórico no caso que nenhum arquivo pequeno produz: a versão com
 * valores distintos demais. Os outros são os do `historico.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { it } from "node:test";

import { criarRelatorioDoHistorico } from "../../cli/relatorio-do-historico.js";
import { analisarUm } from "../ajudas/juntar-analise.js";
import { montarCpfs } from "../ajudas/montar-documentos.js";

/** @import { EscolhaDoHistorico } from "../../cli/historico.js" */

it("a versão em uma linha, com a conta parcial, traz o pelo menos", async () => {
  const csv = new Blob([`CPF\n${montarCpfs(50).join("\n")}\n`]);
  /** @type {EscolhaDoHistorico["arquivos"]} */
  const arquivos = [1, 2].map((posicao) => ({
    caminho: "a.csv",
    posicao,
    arquivo: csv,
    versao: {
      conteudo: String(posicao),
      caminho: "a.csv",
      outrosCaminhos: [],
      commit: { hash: "0123456789", curto: "0123456" },
      data: "2026-01-05T12:00:00-03:00",
      noCommitAtual: false,
    },
  }));
  const fora = { ignorados: { arquivos: 0, pastas: 0 }, txt: 0, temporarios: 0, links: 0 };
  const relatorio = criarRelatorioDoHistorico(
    { arquivos, fechados: [], fora, semUso: [], faltas: [], commits: 2 },
    null,
  );
  const item = await analisarUm(csv, { valoresGuardados: 10 });
  assert.equal(item.pessoas.total?.parcial, true);

  // A planilha só sai com a última versão dela.
  assert.deepEqual(relatorio.item({ ...item, arquivo: 1 }), []);
  const linhas = relatorio.item({ ...item, arquivo: 2 });

  assert.deepEqual(linhas.slice(-3), [
    "Outras versões com algum dos dados procurados:",
    `- 05/01/2026, commit 0123456, só no histórico: CPF, pelo menos ${item.pessoas.total?.total} pessoas.`,
    "",
  ]);
});
