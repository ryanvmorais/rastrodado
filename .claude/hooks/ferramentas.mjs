/**
 * @file Utilitários comuns aos hooks do assistente de código: raiz do projeto, leitura do evento e
 * execução das ferramentas de desenvolvimento.
 *
 * As ferramentas rodam pelo `node` direto nos binários de `node_modules`, e não por `pnpm exec`:
 * um dos hooks roda a cada edição, e assim evita o custo de subir o pnpm e a diferença entre
 * `.cmd` (Windows) e script de shell (Unix).
 */

// @ts-check

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// RAIZ E BINÁRIOS
// ---------------------------------------------------------------------------

// Relativa a este arquivo (e não ao diretório atual), porque a sessão pode estar numa subpasta.
export const RAIZ = fileURLToPath(new URL("../../", import.meta.url));

// Caminhos fixos dentro do `node_modules`: é o que dispensa o `pnpm exec` (ver o cabeçalho).
const BINARIOS = {
  prettier: "node_modules/prettier/bin/prettier.cjs",
  eslint: "node_modules/eslint/bin/eslint.js",
  tsc: "node_modules/typescript/bin/tsc",
};

/**
 * Dá o caminho de um arquivo em relação à raiz do projeto.
 *
 * O assistente também edita arquivo fora do repositório (um rascunho numa pasta temporária, outro
 * projeto aberto na mesma sessão). Os hooks usam esta função para agir só no que é do projeto.
 *
 * @param {string} caminho O caminho absoluto do arquivo, como vem no evento.
 * @returns {string | null} O caminho relativo à raiz, com `/`, ou `null` se o arquivo fica fora do
 *   projeto. A própria raiz e o caminho relativo ou vazio também dão `null`.
 */
export const relativoAoProjeto = (caminho) => {
  // Um caminho relativo dependeria do diretório em que o hook foi chamado.
  if (!isAbsolute(caminho)) return null;
  const relativo = relative(RAIZ, caminho);
  // Em outra unidade do Windows, o `relative` devolve o caminho absoluto de destino.
  const fora = relativo === ".." || relativo.startsWith(`..${sep}`) || isAbsolute(relativo);
  return relativo === "" || fora ? null : relativo.split(sep).join("/");
};

// ---------------------------------------------------------------------------
// EVENTO E EXECUÇÃO
// ---------------------------------------------------------------------------

/**
 * Lê o evento que o assistente envia ao hook pelo stdin.
 *
 * @returns {Promise<Record<string, any>>} O evento, ou `{}` se a entrada não for um objeto JSON.
 */
export const lerEvento = async () => {
  let texto = "";
  process.stdin.setEncoding("utf8");
  for await (const pedaco of process.stdin) texto += pedaco;
  try {
    // `null` também é JSON válido, e ler um campo dele derrubaria o hook.
    return JSON.parse(texto) ?? {};
  } catch {
    return {};
  }
};

/**
 * Diz se as dependências de desenvolvimento estão instaladas.
 *
 * @returns {boolean} `true` se o `node_modules` existe.
 */
export const dependenciasInstaladas = () => existsSync(join(RAIZ, "node_modules"));

/**
 * Roda uma ferramenta de desenvolvimento a partir da raiz do projeto.
 *
 * @param {keyof typeof BINARIOS} nome A ferramenta.
 * @param {string[]} argumentos Os argumentos da linha de comando.
 * @returns {{ passou: boolean, saida: string }} Se saiu com 0, e o stdout e o stderr juntos.
 */
export const rodar = (nome, argumentos) => {
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [join(RAIZ, BINARIOS[nome]), ...argumentos],
    { cwd: RAIZ, encoding: "utf8" },
  );
  return { passou: status === 0, saida: `${stdout}${stderr}` };
};
