/**
 * @file Liga o hook de pre-commit no clone; é o script `prepare`, que o `pnpm install` executa.
 *
 * O hook é a barreira que age antes do push, e não pode depender de alguém lembrar de um comando.
 * Só mexe no clone deste projeto: num zip baixado não há `.git` na pasta, e um `git config` ali
 * mudaria o repositório de fora, se a pasta estivesse dentro de um.
 */

// @ts-check

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

// O pnpm roda o `prepare` na raiz do projeto. Num worktree, `.git` é um arquivo: também serve.
if (existsSync(".git")) {
  try {
    execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "pipe" });
  } catch (erro) {
    // Sem o Git na máquina, a instalação das dependências ainda serve: avisa e segue.
    const motivo = erro instanceof Error ? erro.message : String(erro);
    console.warn(`O hook de pre-commit não foi ligado: ${motivo}`);
  }
}
