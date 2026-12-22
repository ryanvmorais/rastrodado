/**
 * @file Hook Stop: roda o ESLint e o `tsc` quando o assistente vai encerrar o turno.
 *
 * Se algo falha, o turno não termina e o assistente recebe os erros para corrigir. Os testes ficam
 * de fora: podem estar vermelhos de propósito no meio de uma mudança, e o pre-commit e o CI os
 * rodam.
 *
 * - Só valida quando há `.js` ou `.mjs` alterado: uma mudança só de texto não espera por nada.
 * - Sem `node_modules` não há o que rodar, e um problema de ambiente não prende o assistente.
 * - Se o erro continua depois de uma volta (`stop_hook_active`), avisa a pessoa e deixa terminar,
 *   para nunca entrar em laço.
 *
 * A resposta vai em JSON pelo stdout, e não pela saída 2: neste evento, um stderr que contenha
 * "No such file" faz a saída 2 ser tomada por script ausente, e o bloqueio se perderia. O aviso
 * também precisa do JSON, porque o stderr de um hook que sai com 0 não é mostrado.
 */

// @ts-check

import { spawnSync } from "node:child_process";

import { RAIZ, dependenciasInstaladas, lerEvento, rodar } from "./ferramentas.mjs";

/**
 * Diz se algum `.js` ou `.mjs` difere do último commit.
 *
 * @returns {boolean} `true` se algum difere, ou se o Git não responde (na dúvida, valida).
 */
const temCodigoAlterado = () => {
  // Com o `-z`, o nome com espaço ou acento vem sem aspas e termina mesmo na extensão.
  const { status, stdout } = spawnSync(
    "git",
    ["status", "--porcelain", "--untracked-files=all", "-z"],
    { cwd: RAIZ, encoding: "utf8" },
  );
  return status !== 0 || stdout.split("\0").some((item) => /\.m?js$/.test(item));
};

const evento = await lerEvento();

if (dependenciasInstaladas() && temCodigoAlterado()) {
  const relatorio = [
    { titulo: "ESLint", ...rodar("eslint", []) },
    { titulo: "tsc", ...rodar("tsc", ["--noEmit"]) },
  ]
    .filter(({ passou }) => !passou)
    .map(({ titulo, saida }) => `${titulo}:\n${saida}`)
    .join("\n");

  if (relatorio !== "") {
    const resposta = evento.stop_hook_active
      ? { systemMessage: `O ESLint ou o tsc ainda falha depois da correção:\n\n${relatorio}` }
      : { decision: "block", reason: `Corrija antes de terminar:\n\n${relatorio}` };
    console.log(JSON.stringify(resposta));
  }
}
