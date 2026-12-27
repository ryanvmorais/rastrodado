#!/usr/bin/env node
/**
 * @file O que o sistema chama: liga o processo ao `executar`, que faz todo o resto, e trata o
 * Ctrl+C.
 */

// @ts-check

import { executar } from "./executar.js";

const INTERROMPIDA = "Análise interrompida: o resultado acima está incompleto.";

// Encerra os processos que o comando abriu: sem isto, um deles poderia continuar depois da saída.
const parada = new AbortController();

/** Encerra o comando quando quem lia a saída a fechou, como faz o `head`. */
const pararSemLeitor = () => {
  parada.abort();
  // Agora, e não no fim da análise: ninguém mais lê. O resultado ficou pela metade.
  process.exit(2);
};

process.stdout.on("error", pararSemLeitor);
process.stderr.on("error", pararSemLeitor);

let interrompido = false;

// Uma vez só: se a frase não puder ser escrita, um segundo Ctrl+C encerra o processo na hora.
process.once("SIGINT", () => {
  interrompido = true;
  parada.abort();
  // Num terminal, a linha do andamento e o ^C ainda estão ali.
  const quebra = process.stderr.isTTY ? "\n" : "";
  process.stderr.write(`${quebra}${INTERROMPIDA}\n`, () => process.exit(130));
});

/**
 * Liga o `executar` a uma das saídas do processo.
 *
 * @param {NodeJS.WriteStream} fluxo A saída.
 * @returns {(texto: string) => void} Escreve nela, até o Ctrl+C: a análise ainda corre enquanto a
 *   frase sai, e um total depois dela pareceria um resultado completo.
 */
const ligar = (fluxo) => (texto) => {
  if (!interrompido) fluxo.write(texto);
};

// Só o código, sem o `process.exit`: ele cortaria o que ainda não foi escrito num canal.
process.exitCode = await executar(process.argv.slice(2), {
  saida: ligar(process.stdout),
  erro: ligar(process.stderr),
  pasta: process.cwd(),
  node: process.versions.node,
  terminal: process.stderr.isTTY === true,
  variaveis: process.env,
  sinal: parada.signal,
});
