#!/usr/bin/env node
/**
 * @file O que o sistema chama: liga o processo ao `executar`, que faz todo o resto.
 */

// @ts-check

import { executar } from "./executar.js";

/** Encerra o comando quando quem lia a saída a fechou, como faz o `head`. */
const pararSemLeitor = () => {
  // Agora, e não no fim da análise: ninguém mais lê. O resultado ficou pela metade.
  process.exit(2);
};

process.stdout.on("error", pararSemLeitor);
process.stderr.on("error", pararSemLeitor);

// Só o código, sem o `process.exit`: ele cortaria o que ainda não foi escrito num canal.
process.exitCode = await executar(process.argv.slice(2), {
  saida: (texto) => void process.stdout.write(texto),
  erro: (texto) => void process.stderr.write(texto),
  pasta: process.cwd(),
  node: process.versions.node,
});
