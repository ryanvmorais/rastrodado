/**
 * @file Das mudanças de cada commit às versões de planilha que vão ao motor, e o que ficou de fora.
 *
 * As perguntas usam os comandos do Git feitos para programas. O `git log` obedece à configuração do
 * repositório, que pode esconder commits e rodar outro programa.
 */

// @ts-check

import { FalhaDoGit } from "./git.js";
import { classificarNome, ehPastaDeFerramenta } from "./nomes-de-planilha.js";
import { prepararPadroes } from "./padroes.js";
import { criarVersaoDoGit } from "./versao-do-git.js";

/** @import { Escolha } from "./escolher.js" */
/** @import { Git } from "./git.js" */

/** @typedef {"clone-raso" | "clone-parcial" | "leitura-interrompida"} Falta */

/**
 * Uma versão de planilha: um conteúdo diferente, esteja em quantos commits estiver.
 *
 * @typedef {object} Versao
 * @property {string} conteudo O identificador do conteúdo no Git. Não sai em nenhuma saída: numa
 *   planilha pequena, permitiria testar palpites sobre o que está nela.
 * @property {string} caminho O do commit atual, se ela está nele; senão, o último em que entrou.
 * @property {string[]} outrosCaminhos Os outros em que esteve, sem os ignorados.
 * @property {{ hash: string, curto: string }} commit O mais antigo em que ela entrou, em qualquer
 *   dos caminhos.
 * @property {string | null} data A desse commit, no fuso em que foi gravada; `null` se é inválida.
 * @property {boolean} noCommitAtual Se ela está no commit atual.
 */

/**
 * Por que uma versão não vai ao motor. O `leitura-interrompida` é também o motivo que o motor dá
 * a uma versão que o Git não entrega até o fim.
 *
 * @typedef {"conteudo-ausente" | "grande-demais" | "leitura-interrompida"} MotivoDeNaoIr
 */

/**
 * Uma versão que não vai ao motor.
 *
 * @typedef {object} VersaoFechada
 * @property {string} caminho O caminho dela.
 * @property {number} posicao A posição entre todas as versões, a partir de 1.
 * @property {Versao} versao A versão.
 * @property {MotivoDeNaoIr} motivo Por que ela não vai.
 */

/**
 * O que o histórico tem para analisar.
 *
 * @typedef {object} EscolhaDoHistorico
 * @property {{ caminho: string, posicao: number, versao: Versao, arquivo: Blob }[]} arquivos As
 *   versões que vão ao motor, na ordem da saída.
 * @property {VersaoFechada[]} fechados As que não vão, na mesma ordem.
 * @property {Escolha["fora"]} fora O que ficou de fora sem ser uma falha. Conta caminhos, e não
 *   versões.
 * @property {string[]} semUso Os padrões que não casaram com nada.
 * @property {Falta[]} faltas O que falta no histórico; vazia se ele está completo.
 * @property {number} commits Quantos há.
 */

/**
 * O que um commit pôs num caminho.
 *
 * @typedef {object} Mudanca
 * @property {string} commit O hash dele.
 * @property {string} tipo O tipo que o Git dá ao que está ali; só zeros se o caminho saiu.
 * @property {string} conteudo O identificador do conteúdo.
 * @property {string} caminho O caminho, a partir da raiz.
 */

/**
 * O que se sabe de um conteúdo enquanto as mudanças são lidas.
 *
 * @typedef {object} Achado
 * @property {string} commit O primeiro em que ele entrou.
 * @property {number} ultimaEntrada A posição do último commit em que ele entrou.
 * @property {string} ultimoCaminho O caminho dessa entrada.
 * @property {Set<string>} caminhos Todos, sem os ignorados.
 * @property {string | null} caminhoAtual O caminho dele no commit atual; `null` se nenhum
 *   é analisado.
 * @property {boolean} noCommitAtual Se ele está no commit atual, em qualquer caminho.
 */

// Os bytes que terminam cada parte de uma saída. Com o `-z`, um caminho pode ter qualquer outro.
const FIM_DO_NOME = 0;
const QUEBRA_DE_LINHA = 10;

// Os tipos que o Git dá ao que está num caminho. O que não é nenhum destes é um submódulo.
const ARQUIVOS = new Set(["100644", "100755"]);
const LINK = "120000";

// Uma versão fica inteira na memória enquanto é analisada. O GitHub recusa arquivos de mais de
// 100 MB.
const MAIOR_VERSAO = 256 * 1024 * 1024;

// O Git devolve o próprio `%cI` quando não entende a data, e o começo de 1970 quando ela não cabe.
const DATA = /^(?!1970-01-01T00:00:00)\d{4,}-\d\d-\d\dT/;

// ---------------------------------------------------------------------------
// A SAÍDA DO GIT
// ---------------------------------------------------------------------------

/**
 * Separa a saída do Git nas partes dela.
 *
 * @param {AsyncIterable<Uint8Array>} saida Os pedaços, cortados em qualquer byte.
 * @param {number} separador O byte que termina cada parte.
 * @returns {AsyncGenerator<string>} O texto de cada uma. O que vem depois do último separador é uma
 *   parte cortada no meio, e não sai.
 */
async function* separar(saida, separador) {
  // Sem isto, um nome que começa pelo caractere invisível U+FEFF o perderia.
  const decodificador = new TextDecoder("utf-8", { ignoreBOM: true });
  /** @type {Uint8Array[]} */
  let comeco = [];
  for await (const pedaco of saida) {
    let de = 0;
    for (;;) {
      const ate = pedaco.indexOf(separador, de);
      if (ate < 0) break;
      // O decodificador guarda o caractere que foi cortado entre dois pedaços.
      const antes = comeco.map((parte) => decodificador.decode(parte, { stream: true })).join("");
      comeco = [];
      yield antes + decodificador.decode(pedaco.subarray(de, ate));
      de = ate + 1;
    }
    if (de < pedaco.length) comeco.push(pedaco.subarray(de));
  }
}

/**
 * Lê a saída do `diff-tree`.
 *
 * @param {AsyncIterable<Uint8Array>} saida Os pedaços dela, cortados em qualquer byte.
 * @returns {AsyncGenerator<Mudanca>} Cada mudança, na ordem.
 */
export async function* lerMudancas(saida) {
  let commit = "";
  /** @type {{ tipo: string, conteudo: string } | null} */
  let aberta = null;
  for await (const parte of separar(saida, FIM_DO_NOME)) {
    if (aberta !== null) {
      // Depois de uma mudança vem sempre o caminho, mesmo que ele se pareça com outra coisa.
      yield { commit, ...aberta, caminho: parte };
      aberta = null;
    } else if (parte.startsWith(":")) {
      const [, tipo = "", , conteudo = ""] = parte.split(" ");
      aberta = { tipo, conteudo };
    } else {
      commit = parte;
    }
  }
}

// ---------------------------------------------------------------------------
// AS REGRAS DE UMA PASTA
// ---------------------------------------------------------------------------

/**
 * Prepara a escolha dos caminhos, com as regras de uma pasta, a partir da raiz do repositório.
 *
 * @param {readonly string[]} ignorar Os padrões do que ignorar.
 * @returns {{
 *   entra: (caminho: string, tipo: string) => boolean,
 *   resumir: () => Pick<EscolhaDoHistorico, "fora" | "semUso">,
 * }} Se o que está num caminho vai à análise, e o que ficou de fora até agora.
 */
const prepararRegras = (ignorar) => {
  const padroes = prepararPadroes(ignorar);
  /** @type {Set<string>} */
  const arquivosIgnorados = new Set();
  /** @type {Set<string>} */
  const pastasIgnoradas = new Set();
  /** @type {Set<string>} */
  const txt = new Set();
  /** @type {Set<string>} */
  const temporarios = new Set();
  /** @type {Set<string>} */
  const links = new Set();
  // O mesmo caminho aparece em muitos commits.
  /** @type {Map<string, boolean>} */
  const pastas = new Map([["", true]]);
  /** @type {Map<string, boolean>} */
  const arquivos = new Map();

  /**
   * Diz se uma pasta é percorrida.
   *
   * @param {string} pasta O caminho dela, sem a barra do fim; vazio na raiz.
   * @returns {boolean} `false` se ela, ou uma em que ela está, ficou de fora.
   */
  const percorre = (pasta) => {
    const sabido = pastas.get(pasta);
    if (sabido !== undefined) return sabido;
    const barra = pasta.lastIndexOf("/");
    let resposta = percorre(pasta.slice(0, Math.max(barra, 0)));
    if (resposta && padroes.casa(`${pasta}/`)) {
      pastasIgnoradas.add(pasta);
      resposta = false;
    }
    resposta &&= !ehPastaDeFerramenta(pasta.slice(barra + 1));
    pastas.set(pasta, resposta);
    return resposta;
  };

  /**
   * Diz se um arquivo entra, pelo nome dele e pelos padrões.
   *
   * @param {string} caminho O caminho dele, numa pasta que é percorrida.
   * @returns {boolean} `true` se ele é uma planilha e não foi ignorado.
   */
  const avaliar = (caminho) => {
    const tipo = classificarNome(caminho.slice(caminho.lastIndexOf("/") + 1));
    // Antes de ver o tipo: um padrão que casa com o que não seria lido não está escrito errado.
    const ignorado = padroes.casa(caminho);
    if (tipo === null) return false;
    if (ignorado) arquivosIgnorados.add(caminho);
    else if (tipo !== "planilha") (tipo === "txt" ? txt : temporarios).add(caminho);
    return !ignorado && tipo === "planilha";
  };

  return {
    entra: (caminho, tipo) => {
      if (!ARQUIVOS.has(tipo) && tipo !== LINK) return false;
      if (!percorre(caminho.slice(0, Math.max(caminho.lastIndexOf("/"), 0)))) return false;
      if (tipo === LINK) {
        links.add(caminho);
        return false;
      }
      const resposta = arquivos.get(caminho) ?? avaliar(caminho);
      arquivos.set(caminho, resposta);
      return resposta;
    },
    resumir: () => ({
      fora: {
        ignorados: { arquivos: arquivosIgnorados.size, pastas: pastasIgnoradas.size },
        txt: txt.size,
        temporarios: temporarios.size,
        links: links.size,
      },
      semUso: padroes.semUso(),
    }),
  };
};

// ---------------------------------------------------------------------------
// AS PERGUNTAS AO GIT
// Cada uma entrega o que leu aos poucos: se o Git para no meio, o que já veio é analisado.
// ---------------------------------------------------------------------------

/**
 * Lista os commits que o `stash` guarda.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @returns {AsyncGenerator<string>} O hash de cada um. O `--all` só alcança o mais recente; os
 *   outros estão na lista do próprio `stash`.
 */
async function* listarStash(git) {
  const referencias = git.perguntar(["for-each-ref", "--format=%(refname)", "refs/stash"]);
  let tem = false;
  for await (const nome of separar(referencias, QUEBRA_DE_LINHA)) tem ||= nome === "refs/stash";
  if (!tem) return;
  yield* separar(git.perguntar(["rev-list", "-g", "refs/stash"]), QUEBRA_DE_LINHA);
}

/**
 * Lista os commits, do mais antigo ao mais novo. Nenhum vem antes de um pai dele.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @param {string} doStash Os commits do `stash`, um por linha.
 * @returns {AsyncGenerator<{ hash: string, curto: string, data: string | null }>} Cada commit.
 */
async function* listarCommits(git, doStash) {
  const saida = git.perguntar(
    [
      "rev-list",
      "--all",
      "--stdin",
      "--date-order",
      "--reverse",
      "--no-commit-header",
      "--format=%H %h %cI",
    ],
    doStash,
  );
  for await (const linha of separar(saida, QUEBRA_DE_LINHA)) {
    const [hash = "", curto = "", data = ""] = linha.split(" ");
    yield { hash, curto, data: DATA.test(data) ? data : null };
  }
}

/**
 * Lista o que está no commit atual.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @returns {AsyncGenerator<{ tipo: string, conteudo: string, caminho: string }>} Cada arquivo, link
 *   ou submódulo, na ordem dos caminhos. Nenhum numa branch sem commits.
 */
async function* listarAtual(git) {
  const cabeca = separar(git.perguntar(["rev-parse", "--revs-only", "HEAD"]), QUEBRA_DE_LINHA);
  let temCommit = false;
  for await (const hash of cabeca) temCommit ||= hash !== "";
  if (!temCommit) return;
  const saida = git.perguntar(["ls-tree", "-r", "-z", "--full-tree", "HEAD"]);
  for await (const parte of separar(saida, FIM_DO_NOME)) {
    const tabulacao = parte.indexOf("\t");
    const [tipo = "", , conteudo = ""] = parte.slice(0, tabulacao).split(" ");
    yield { tipo, conteudo, caminho: parte.slice(tabulacao + 1) };
  }
}

/**
 * Lista os objetos que os commits citam e que não estão neste clone.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @param {string} doStash Os commits do `stash`, um por linha.
 * @returns {AsyncGenerator<string>} O identificador de cada um.
 */
async function* listarAusentes(git, doStash) {
  const saida = git.perguntar(
    ["rev-list", "--all", "--stdin", "--objects", "--no-object-names", "--missing=print"],
    doStash,
  );
  for await (const linha of separar(saida, QUEBRA_DE_LINHA)) {
    if (linha.startsWith("?")) yield linha.slice(1);
  }
}

/**
 * Pergunta o tamanho de conteúdos.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @param {readonly string[]} conteudos Os identificadores. Pedir um que falta num clone parcial
 *   encerraria o Git no meio da resposta.
 * @returns {AsyncGenerator<[string, number]>} Cada conteúdo com o tamanho. O que não foi achado não
 *   aparece.
 */
async function* medir(git, conteudos) {
  const saida = git.perguntar(["cat-file", "--batch-check"], `${conteudos.join("\n")}\n`);
  for await (const linha of separar(saida, QUEBRA_DE_LINHA)) {
    const [conteudo = "", tipo, tamanho] = linha.split(" ");
    if (tipo === "blob") yield [conteudo, Number(tamanho)];
  }
}

// ---------------------------------------------------------------------------
// AS VERSÕES
// ---------------------------------------------------------------------------

/**
 * Compara dois textos pelo código dos caracteres: a mesma ordem em qualquer máquina.
 *
 * @param {string} a Um.
 * @param {string} b O outro.
 * @returns {number} Negativo se o primeiro vem antes, e zero se são iguais.
 */
const comparar = (a, b) => {
  if (a === b) return 0;
  return a < b ? -1 : 1;
};

/**
 * Lista as versões de planilha que as branches, as tags e o `stash` alcançam.
 *
 * @param {Git} git O Git, preso ao repositório.
 * @param {{ ignorar: readonly string[], raso: boolean, parcial: boolean }} opcoes Os padrões do que
 *   ignorar, a partir da raiz, e se o clone é raso ou parcial.
 * @returns {Promise<EscolhaDoHistorico>} As versões e o que ficou de fora.
 */
export const escolherVersoes = async (git, { ignorar, raso, parcial }) => {
  const regras = prepararRegras(ignorar);
  /** @type {Set<Falta>} */
  const faltas = new Set(raso ? ["clone-raso"] : []);

  /**
   * Percorre o que o Git responde.
   *
   * @template T
   * @param {AsyncIterable<T>} respostas O que ele responde.
   * @param {(resposta: T) => void} usar O que fazer com cada resposta.
   * @returns {Promise<boolean>} `false` se ele parou no meio.
   */
  const chegarAoFim = async (respostas, usar) => {
    try {
      for await (const resposta of respostas) usar(resposta);
      return true;
    } catch (erro) {
      if (!(erro instanceof FalhaDoGit)) throw erro;
      return false;
    }
  };
  /** @type {typeof chegarAoFim} */
  const percorrer = async (respostas, usar) => {
    const chegou = await chegarAoFim(respostas, usar);
    if (!chegou) faltas.add("leitura-interrompida");
    return chegou;
  };

  // 1. Os commits.
  let doStash = "";
  await percorrer(listarStash(git), (hash) => void (doStash += `${hash}\n`));
  /** @type {Map<string, { ordem: number, hash: string, curto: string, data: string | null }>} */
  const commits = new Map();
  await percorrer(listarCommits(git, doStash), (commit) => {
    commits.set(commit.hash, { ordem: commits.size, ...commit });
  });

  // 2. O que cada um pôs em cada caminho.
  /** @type {Map<string, Achado>} */
  const achados = new Map();
  const mudancas = git.perguntar(
    // O `-m` compara um merge com cada pai: sem ele, o que nasceu num conflito não aparece.
    ["diff-tree", "--stdin", "-r", "-m", "--root", "--raw", "--no-abbrev", "--no-renames", "-z"],
    [...commits.keys()].map((hash) => `${hash}\n`).join(""),
  );
  const leuMudancas = await chegarAoFim(
    lerMudancas(mudancas),
    ({ commit, tipo, conteudo, caminho }) => {
      if (!regras.entra(caminho, tipo)) return;
      const ordem = commits.get(commit)?.ordem ?? 0;
      const achado = achados.get(conteudo);
      if (achado === undefined) {
        achados.set(conteudo, {
          commit,
          ultimaEntrada: ordem,
          ultimoCaminho: caminho,
          caminhos: new Set([caminho]),
          caminhoAtual: null,
          noCommitAtual: false,
        });
        return;
      }
      achado.caminhos.add(caminho);
      // Dois caminhos no mesmo commit: fica o primeiro.
      if (ordem > achado.ultimaEntrada) {
        achado.ultimaEntrada = ordem;
        achado.ultimoCaminho = caminho;
      }
    },
  );

  // 3. O que ainda está no commit atual.
  const leuAtual = await chegarAoFim(listarAtual(git), ({ tipo, conteudo, caminho }) => {
    const entra = regras.entra(caminho, tipo);
    const achado = achados.get(conteudo);
    if (achado === undefined) return;
    // Também num TXT ou num caminho ignorado: dizer que ele só está no histórico seria falso.
    achado.noCommitAtual = true;
    if (entra) achado.caminhoAtual ??= caminho;
  });

  // 4. O que falta neste clone e o tamanho do resto.
  /** @type {Set<string>} */
  const ausentes = new Set();
  /** @type {Map<string, number>} */
  const tamanhos = new Map();
  const leuArvores = leuMudancas && leuAtual;
  if (achados.size > 0 || !leuArvores) {
    await percorrer(listarAusentes(git, doStash), (objeto) => void ausentes.add(objeto));
  }
  // Num clone parcial podem faltar também as listas de arquivos, e o Git para ao procurar uma.
  if (!leuArvores) {
    faltas.add(parcial && ausentes.size > 0 ? "clone-parcial" : "leitura-interrompida");
  }
  if (achados.size > 0) {
    const presentes = [...achados.keys()].filter((conteudo) => !ausentes.has(conteudo));
    await percorrer(medir(git, presentes), ([conteudo, tamanho]) => {
      tamanhos.set(conteudo, tamanho);
    });
  }

  // 5. A lista, por caminho e, em cada um, da versão mais recente para a mais antiga.
  const ordenados = [...achados]
    .map(([conteudo, achado]) => ({
      conteudo,
      achado,
      caminho: achado.caminhoAtual ?? achado.ultimoCaminho,
    }))
    .sort(
      (a, b) =>
        comparar(a.caminho, b.caminho) ||
        Number(b.achado.caminhoAtual !== null) - Number(a.achado.caminhoAtual !== null) ||
        b.achado.ultimaEntrada - a.achado.ultimaEntrada,
    );
  /** @type {EscolhaDoHistorico["arquivos"]} */
  const arquivos = [];
  /** @type {EscolhaDoHistorico["fechados"]} */
  const fechados = [];
  ordenados.forEach(({ conteudo, achado, caminho }, i) => {
    const commit = commits.get(achado.commit);
    /** @type {Versao} */
    const versao = {
      conteudo,
      caminho,
      outrosCaminhos: [...achado.caminhos].filter((outro) => outro !== caminho).sort(comparar),
      commit: { hash: achado.commit, curto: commit?.curto ?? achado.commit },
      data: commit?.data ?? null,
      noCommitAtual: achado.noCommitAtual,
    };
    const tamanho = tamanhos.get(conteudo);
    const item = { caminho, posicao: i + 1, versao };
    if (parcial && ausentes.has(conteudo)) {
      faltas.add("clone-parcial");
      fechados.push({ ...item, motivo: "conteudo-ausente" });
    } else if (tamanho === undefined) {
      // Apagado ou ilegível, num repositório que deveria tê-lo.
      fechados.push({ ...item, motivo: "leitura-interrompida" });
    } else if (tamanho > MAIOR_VERSAO) {
      fechados.push({ ...item, motivo: "grande-demais" });
    } else {
      arquivos.push({ ...item, arquivo: criarVersaoDoGit(git, conteudo, tamanho) });
    }
  });

  return { arquivos, fechados, ...regras.resumir(), faltas: [...faltas], commits: commits.size };
};
