/**
 * @file Hook PreToolUse (Edit|Write): recusa a edição à mão do `pnpm-lock.yaml`.
 *
 * O lockfile é escrito pelo pnpm; mudado à mão, ele deixa de descrever uma instalação que o pnpm
 * tenha resolvido. A recusa é a saída 2, e o assistente recebe pelo stderr o caminho certo. Só
 * vale para o lockfile deste projeto: o de outra pasta não é assunto deste hook.
 */

// @ts-check

import { lerEvento, relativoAoProjeto } from "./ferramentas.mjs";

const evento = await lerEvento();
const relativo = relativoAoProjeto(String(evento.tool_input?.file_path ?? ""));

// Em minúsculas: no Windows e no macOS, `PNPM-LOCK.YAML` é o mesmo arquivo.
if (relativo?.toLowerCase() === "pnpm-lock.yaml") {
  console.error(
    "Edição recusada: o pnpm-lock.yaml é gerado. Para mudá-lo, use `pnpm install`, `pnpm add` ou `pnpm remove`.",
  );
  process.exitCode = 2;
}
