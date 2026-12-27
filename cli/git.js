/**
 * @file O Git instalado neste computador, e o único lugar do comando que abre um processo.
 *
 * O repositório analisado pode ser de outra pessoa, e a configuração dele vem junto. Por isso, todo
 * processo nasce do mesmo jeito: sem interpretador de comandos, sem rede, sem gravar nada e fora da
 * pasta do repositório. Nenhum nome vindo dele vira argumento, e nenhuma mensagem do Git é
 * repetida: ela pode citar um caminho ou um endereço.
 */

// @ts-check

import { spawn } from "node:child_process";
import { dirname } from "node:path";

/** @import { ChildProcessWithoutNullStreams } from "node:child_process" */

/** @typedef {"nao-rodou" | "nao-e-repositorio" | "recusado" | "outro"} MotivoDaFalha */

/**
 * De onde o Git roda.
 *
 * @typedef {object} AmbienteDoGit
 * @property {NodeJS.ProcessEnv} variaveis As variáveis de ambiente de quem chamou o comando.
 * @property {AbortSignal} sinal Encerra todos os processos.
 */

/**
 * O Git preso a um repositório.
 *
 * @typedef {object} Git
 * @property {(argumentos: readonly string[], entrada?: string) => AsyncGenerator<Uint8Array>} perguntar
 *   Roda uma pergunta e devolve a saída aos poucos. No fim dela, lança a `FalhaDoGit` se o Git
 *   terminou com erro: o que já saiu vale, mas pode faltar algo.
 * @property {(conteudo: string, tamanho: number) => Promise<Uint8Array>} lerConteudo Entrega um
 *   conteúdo inteiro. Só o último pedido fica na memória.
 * @property {() => Promise<void>} encerrar Fecha o processo que entrega conteúdos e espera
 *   ele sair.
 */

// No Windows, um programa é procurado primeiro na pasta de trabalho: na do repositório, um
// `git.exe` plantado ali rodaria no lugar do verdadeiro.
const PASTA_DE_TRABALHO = dirname(process.execPath);

// O que o Git recebe, e que o repositório não tem como mudar.
const TRAVAS = {
  // Nenhum protocolo tem este nome: num clone parcial, o Git buscaria na rede o que falta.
  GIT_ALLOW_PROTOCOL: "nenhum",
  // A mesma trava, no Git 2.45 e nos mais novos.
  GIT_NO_LAZY_FETCH: "1",
  // Um `git replace` ou um enxerto esconderiam uma versão. O Git entende este caminho no Windows.
  GIT_NO_REPLACE_OBJECTS: "1",
  GIT_GRAFT_FILE: "/dev/null",
  GIT_OPTIONAL_LOCKS: "0",
  // As mensagens em inglês, para serem reconhecidas.
  LC_ALL: "C",
};

// O `diff-tree` lê o índice, e a leitura dele roda o programa que o repositório indica como monitor
// de arquivos. O que vem na linha de comando vence a configuração do repositório.
const SEM_MONITOR = ["-c", "core.fsmonitor=false"];

// As duas falhas que têm uma explicação própria.
const NAO_E_REPOSITORIO = /^fatal: not a git repository/m;
const RECUSADO = /^fatal: detected dubious ownership/m;

// Basta para reconhecer a falha. Um repositório danificado pode dar milhares de linhas.
const MAIOR_MENSAGEM = 10_000;

const QUEBRA_DE_LINHA = 10;

/** O Git não rodou, ou terminou com erro. Traz só o motivo, e nunca o que ele escreveu. */
export class FalhaDoGit extends Error {
  /** @param {MotivoDaFalha} motivo O que houve. */
  constructor(motivo) {
    super("o Git falhou");
    this.motivo = motivo;
  }
}

/**
 * Prepara as variáveis de ambiente do Git.
 *
 * @param {NodeJS.ProcessEnv} variaveis As de quem chamou o comando.
 * @returns {NodeJS.ProcessEnv} As mesmas, com as travas e sem as do Git: um hook as deixa apontadas
 *   para outro repositório. Ficam as `GIT_CONFIG_*`, a configuração de quem roda o comando.
 */
const prepararVariaveis = (variaveis) => ({
  ...Object.fromEntries(
    Object.entries(variaveis).filter(([nome]) => !/^GIT_(?!CONFIG_)/i.test(nome)),
  ),
  ...TRAVAS,
});

/**
 * Descobre por que o Git terminou com erro.
 *
 * @param {string} mensagem O começo do que ele escreveu na saída de erro.
 * @returns {MotivoDaFalha} O motivo; `outro` se a mensagem não é conhecida.
 */
const reconhecer = (mensagem) => {
  if (NAO_E_REPOSITORIO.test(mensagem)) return "nao-e-repositorio";
  return RECUSADO.test(mensagem) ? "recusado" : "outro";
};

/**
 * Abre um processo do Git.
 *
 * @param {readonly string[]} argumentos O que vem depois de `git`.
 * @param {AmbienteDoGit} ambiente De onde ele roda.
 * @returns {{ processo: ChildProcessWithoutNullStreams, fim: Promise<void> }} O processo e o fim
 *   dele, que falha com a `FalhaDoGit`.
 */
const abrir = (argumentos, { variaveis, sinal }) => {
  const processo = spawn("git", [...SEM_MONITOR, ...argumentos], {
    cwd: PASTA_DE_TRABALHO,
    env: prepararVariaveis(variaveis),
    signal: sinal,
    windowsHide: true,
  });
  let mensagem = "";
  processo.stderr.setEncoding("latin1").on("data", (texto) => {
    if (mensagem.length < MAIOR_MENSAGEM) mensagem += texto;
  });
  // O Git que parou não lê mais a entrada. Quem conta isso é o código de saída.
  processo.stdin.on("error", () => {});
  /** @type {Promise<void>} */
  const fim = new Promise((entregar, falhar) => {
    processo.on("error", () => falhar(new FalhaDoGit("nao-rodou")));
    processo.on("close", (codigo) => {
      if (codigo === 0) entregar();
      else falhar(new FalhaDoGit(reconhecer(mensagem)));
    });
  });
  // Quem desiste no meio não espera o fim, e a falha dele não pode derrubar o comando.
  fim.catch(() => {});
  return { processo, fim };
};

/**
 * Roda o Git uma vez.
 *
 * @param {readonly string[]} argumentos O que vem depois de `git`.
 * @param {string} entrada O que ele recebe na entrada padrão.
 * @param {AmbienteDoGit} ambiente De onde ele roda.
 * @returns {AsyncGenerator<Uint8Array>} A saída, aos poucos.
 * @throws {FalhaDoGit} No fim da saída, se ele não rodou ou terminou com erro.
 */
async function* rodar(argumentos, entrada, ambiente) {
  const { processo, fim } = abrir(argumentos, ambiente);
  processo.stdin.end(entrada);
  try {
    yield* processo.stdout;
    await fim;
  } finally {
    processo.kill();
  }
}

/**
 * Junta uma saída curta.
 *
 * @param {AsyncIterable<Uint8Array>} saida Os pedaços dela.
 * @returns {Promise<string>} O texto.
 */
export const juntarSaida = async (saida) => {
  const decodificador = new TextDecoder();
  let texto = "";
  for await (const pedaco of saida) texto += decodificador.decode(pedaco, { stream: true });
  return texto + decodificador.decode();
};

/**
 * Pergunta a versão do Git.
 *
 * @param {AmbienteDoGit} ambiente De onde ele roda.
 * @returns {Promise<string>} O que ele respondeu, como "git version 2.39.5 (Apple Git-154)".
 * @throws {FalhaDoGit} Se ele não está instalado.
 */
export const perguntarVersao = (ambiente) => juntarSaida(rodar(["version"], "", ambiente));

/**
 * Abre o processo que entrega conteúdos, um por pedido.
 *
 * @param {readonly string[]} argumentos O que vem depois de `git`.
 * @param {AmbienteDoGit} ambiente De onde ele roda.
 * @returns {{ ler: Git["lerConteudo"], encerrar: Git["encerrar"] }} A leitura, que precisa esperar
 *   a anterior, e o fim do processo.
 */
const abrirEntrega = (argumentos, ambiente) => {
  const { processo, fim } = abrir(argumentos, ambiente);
  const pedacos = processo.stdout[Symbol.asyncIterator]();
  /** @type {Uint8Array} */
  let sobra = new Uint8Array();
  let falhou = false;

  /**
   * Pega os próximos bytes da resposta.
   *
   * @returns {Promise<Uint8Array>} O que sobrou da leitura anterior ou, sem sobra, o que chegar.
   * @throws {FalhaDoGit} Se a saída acabou.
   */
  const receber = async () => {
    if (sobra.length > 0) {
      const pedaco = sobra;
      sobra = new Uint8Array();
      return pedaco;
    }
    const { done, value } = await pedacos.next();
    if (done) throw new FalhaDoGit("outro");
    return value;
  };

  const lerLinha = async () => {
    let linha = "";
    for (;;) {
      const pedaco = await receber();
      const quebra = pedaco.indexOf(QUEBRA_DE_LINHA);
      const ate = quebra < 0 ? pedaco.length : quebra;
      linha += new TextDecoder().decode(pedaco.subarray(0, ate));
      if (quebra < 0) continue;
      sobra = pedaco.subarray(quebra + 1);
      return linha;
    }
  };

  return {
    ler: async (conteudo, tamanho) => {
      if (falhou) throw new FalhaDoGit("outro");
      try {
        processo.stdin.write(`${conteudo}\n`);
        if ((await lerLinha()) !== `${conteudo} blob ${tamanho}`) throw new FalhaDoGit("outro");
        const bytes = new Uint8Array(tamanho);
        let lidos = 0;
        while (lidos < tamanho) {
          const pedaco = await receber();
          const cabe = pedaco.subarray(0, tamanho - lidos);
          bytes.set(cabe, lidos);
          lidos += cabe.length;
          sobra = pedaco.subarray(cabe.length);
        }
        // A quebra que fecha a resposta.
        await lerLinha();
        return bytes;
      } catch (erro) {
        // O resto desta resposta passaria pela seguinte. Encerrar o processo não basta: no Windows,
        // o `git` do PATH pode ser um lançador, e o Git que ele abriu continua a responder.
        falhou = true;
        processo.kill();
        throw erro;
      }
    },
    encerrar: async () => {
      processo.kill();
      // Com uma resposta lida pela metade, o Node esperaria para sempre que alguém lesse o resto.
      processo.stdout.destroy();
      await fim.catch(() => {});
    },
  };
};

/**
 * Prende o Git a um repositório. Nenhum processo é aberto aqui.
 *
 * @param {string} repositorio O endereço completo dele: a pasta de trabalho do Git é outra.
 * @param {AmbienteDoGit} ambiente De onde o Git roda.
 * @returns {Git} O que dá para pedir a ele. Quem lê conteúdos precisa encerrá-lo no fim.
 */
export const criarGit = (repositorio, ambiente) => {
  /** @type {ReturnType<typeof abrirEntrega> | null} */
  let entrega = null;
  /** @type {{ conteudo: string | null, bytes: Promise<Uint8Array> }} */
  let ultimo = { conteudo: null, bytes: Promise.resolve(new Uint8Array()) };

  return {
    perguntar: (argumentos, entrada = "") =>
      rodar(["-C", repositorio, ...argumentos], entrada, ambiente),
    lerConteudo: (conteudo, tamanho) => {
      if (conteudo !== ultimo.conteudo) {
        entrega ??= abrirEntrega(["-C", repositorio, "cat-file", "--batch"], ambiente);
        const { ler } = entrega;
        const anterior = ultimo.bytes.then(
          () => {},
          () => {},
        );
        ultimo = { conteudo, bytes: anterior.then(() => ler(conteudo, tamanho)) };
      }
      return ultimo.bytes;
    },
    encerrar: async () => void (await entrega?.encerrar()),
  };
};
