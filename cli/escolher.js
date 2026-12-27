/**
 * @file Dos caminhos indicados aos arquivos que vão ao motor, e o que ficou de fora.
 */

// @ts-check

import { lstat, readdir, realpath, stat } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { promisify } from "node:util";

import { criarArquivoDoDisco } from "./arquivo-do-disco.js";
import { classificarNome, ehPastaDeFerramenta } from "./nomes-de-planilha.js";
import { prepararPadroes } from "./padroes.js";

/** @import { Stats } from "node:fs" */

const descrever = promisify(stat);
// Descreve o próprio link, e não o que está do outro lado.
const descreverSemSeguir = promisify(lstat);
const listar = promisify(readdir);
// A do sistema: a outra, no Windows, não iguala dois caminhos que só diferem nas maiúsculas.
const acharReal = promisify(realpath.native);

/** @typedef {"nao-existe" | "sem-acesso" | "nao-e-arquivo"} MotivoDeNaoAbrir */

/**
 * Um caminho da lista. O que não pôde ser aberto também tem uma posição: é por ela que a pessoa o
 * acha, se o nome foi omitido.
 *
 * @typedef {object} Indicado
 * @property {string} caminho O caminho, como foi escrito. O de um arquivo achado numa pasta começa
 *   pelo dela.
 * @property {number} posicao A posição na lista, a partir de 1, sem contar os repetidos.
 */

/**
 * O que não pôde ser aberto.
 *
 * @typedef {object} NaoAberto
 * @property {MotivoDeNaoAbrir} motivo Por que não.
 * @property {boolean} ehPasta Se é uma pasta: ninguém sabe quantos arquivos há nela.
 */

/**
 * O que ficou de fora sem ser uma falha.
 *
 * @typedef {object} ForaDaAnalise
 * @property {{ arquivos: number, pastas: number }} ignorados O que casou com um padrão. Uma pasta
 *   ignorada inteira não é percorrida, e os arquivos dela não são contados.
 * @property {number} txt Os TXT achados em pastas.
 * @property {number} temporarios Os que o Excel cria ao lado de uma planilha aberta, achados em
 *   pastas.
 * @property {number} links Os links simbólicos achados em pastas, que não são seguidos.
 */

/**
 * @typedef {object} Escolha
 * @property {(Indicado & { arquivo: Blob })[]} arquivos Os que vão ao motor, na ordem.
 * @property {(Indicado & NaoAberto)[]} fechados O que não pôde ser aberto ou percorrido.
 * @property {ForaDaAnalise} fora O que ficou de fora sem ser uma falha.
 * @property {string[]} semUso Os padrões que não casaram com nada.
 */

/**
 * Um caminho durante a busca.
 *
 * @typedef {object} Lugar
 * @property {string} caminho Como ele aparece na saída.
 * @property {string} endereco O endereço completo dele, que pode passar por um link.
 * @property {string} real O endereço sem nenhum link: é por ele que um repetido é reconhecido.
 */

// Um pedaço do caminho que é um arquivo, e não uma pasta, dá o segundo código.
const NAO_EXISTE = new Set(["ENOENT", "ENOTDIR"]);

/**
 * Traduz a falha do sistema.
 *
 * @param {unknown} erro O erro dele.
 * @returns {MotivoDeNaoAbrir} O motivo.
 */
export const motivoDaFalha = (erro) => {
  const codigo = /** @type {NodeJS.ErrnoException} */ (erro).code ?? "";
  return NAO_EXISTE.has(codigo) ? "nao-existe" : "sem-acesso";
};

/**
 * Procura no disco os arquivos indicados e os das pastas indicadas. Nenhum é aberto aqui.
 *
 * O arquivo indicado pelo nome entra seja qual for a extensão, e um link é seguido, porque a pessoa
 * o escolheu. Numa pasta, entram só as planilhas, e nenhum link é seguido.
 *
 * O mesmo arquivo entra uma vez só, com o primeiro caminho, também quando o outro foi escrito de
 * um jeito diferente ou passa por um link.
 *
 * @param {readonly string[]} caminhos Os caminhos, como foram escritos.
 * @param {{ ignorar: readonly string[], pasta: string }} opcoes Os padrões do que ignorar e a pasta
 *   a partir da qual tudo vale.
 * @returns {Promise<Escolha>} Os arquivos e o que ficou de fora.
 */
export const escolherArquivos = async (caminhos, { ignorar, pasta }) => {
  const padroes = prepararPadroes(ignorar);
  /** @type {Escolha["arquivos"]} */
  const arquivos = [];
  /** @type {Escolha["fechados"]} */
  const fechados = [];

  // Conjuntos, e não contas: uma pasta indicada junto com outra que a contém é vista duas vezes.
  /** @type {Set<string>} */
  const vistos = new Set();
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

  /**
   * Confere os padrões, que valem a partir da pasta atual e com `/` em qualquer sistema.
   *
   * @param {string} endereco O endereço completo.
   * @param {boolean} ehPasta Se é o de uma pasta.
   * @returns {boolean} `true` se ele casa com algum.
   */
  const casaComAlgum = (endereco, ehPasta) => {
    const caminho = relative(pasta, endereco).split(sep).join("/");
    return padroes.casa(ehPasta ? `${caminho}/` : caminho);
  };

  const proximaPosicao = () => arquivos.length + fechados.length + 1;

  /**
   * Anota o que não pôde ser aberto.
   *
   * @param {Lugar} lugar Onde ele está.
   * @param {MotivoDeNaoAbrir} motivo Por que não.
   * @param {boolean} ehPasta Se é uma pasta.
   * @returns {void}
   */
  const fechar = ({ caminho, real }, motivo, ehPasta) => {
    vistos.add(real);
    fechados.push({ caminho, posicao: proximaPosicao(), motivo, ehPasta });
  };

  /**
   * Percorre uma pasta e as que estão nela.
   *
   * @param {Lugar} lugar Onde ela está.
   * @returns {Promise<void>} Quando todas foram percorridas.
   */
  const percorrer = async (lugar) => {
    /** @type {import("node:fs").Dirent[]} */
    let entradas;
    try {
      entradas = await listar(lugar.endereco, { withFileTypes: true });
    } catch (erro) {
      fechar(lugar, motivoDaFalha(erro), true);
      return;
    }
    // Pelo código dos caracteres, e não pelo idioma: a mesma ordem em qualquer máquina.
    entradas.sort((a, b) => (a.name < b.name ? -1 : 1));
    for (const entrada of entradas) {
      const { name: nome } = entrada;
      const dentro = {
        caminho: join(lugar.caminho, nome),
        endereco: join(lugar.endereco, nome),
        real: join(lugar.real, nome),
      };
      if (entrada.isFile() && classificarNome(nome) === null) {
        // Não seria lido, mas um padrão que casa com ele não está escrito errado.
        casaComAlgum(dentro.endereco, false);
        continue;
      }
      /** @type {Stats} */
      let estado;
      try {
        // O tipo que a listagem dá não basta: no Windows, ela pode chamar de link o que não é um,
        // e uma planilha ficaria de fora por engano.
        estado = await descreverSemSeguir(dentro.endereco);
      } catch (erro) {
        if (!vistos.has(dentro.real)) fechar(dentro, motivoDaFalha(erro), entrada.isDirectory());
        continue;
      }
      await avaliarEntrada(dentro, estado, nome);
    }
  };

  /**
   * Decide o que fazer com o que foi achado numa pasta.
   *
   * @param {Lugar} lugar Onde ele está.
   * @param {Stats} estado O que ele é.
   * @param {string} nome O nome dele.
   * @returns {Promise<void>} Quando está decidido.
   */
  const avaliarEntrada = async (lugar, estado, nome) => {
    if (estado.isSymbolicLink()) {
      links.add(lugar.real);
    } else if (estado.isDirectory()) {
      // Os padrões antes: quem ignora `node_modules/` não errou o nome.
      if (ignorado(lugar, true) || ehPastaDeFerramenta(nome)) return;
      await incluir(lugar, estado);
    } else {
      const tipo = classificarNome(nome);
      if (tipo === null || ignorado(lugar, false)) return;
      if (tipo === "planilha") await incluir(lugar, estado);
      else if (!vistos.has(lugar.real)) (tipo === "txt" ? txt : temporarios).add(lugar.real);
    }
  };

  /**
   * Confere os padrões e conta o que casou com um deles.
   *
   * @param {Lugar} lugar Onde ele está.
   * @param {boolean} ehPasta Se é uma pasta.
   * @returns {boolean} `true` se ele fica de fora.
   */
  const ignorado = ({ endereco, real }, ehPasta) => {
    if (!casaComAlgum(endereco, ehPasta)) return false;
    (ehPasta ? pastasIgnoradas : arquivosIgnorados).add(real);
    return true;
  };

  /**
   * Põe um arquivo na lista, ou os de uma pasta, se ainda não foram vistos.
   *
   * @param {Lugar} lugar Onde ele está.
   * @param {Stats} estado O que ele é.
   * @returns {Promise<void>} Quando estão na lista.
   */
  const incluir = async (lugar, estado) => {
    const { caminho, endereco, real } = lugar;
    if (vistos.has(real)) return;
    if (estado.isDirectory()) {
      vistos.add(real);
      await percorrer(lugar);
    } else if (estado.isFile()) {
      vistos.add(real);
      // O que uma pasta tinha deixado de fora, agora indicado pelo nome.
      txt.delete(real);
      temporarios.delete(real);
      const arquivo = criarArquivoDoDisco(endereco, estado);
      arquivos.push({ caminho, posicao: proximaPosicao(), arquivo });
    } else {
      // Um dispositivo ou um canal entre processos poderia nunca acabar de ser lido.
      fechar(lugar, "nao-e-arquivo", false);
    }
  };

  for (const caminho of caminhos) {
    const endereco = resolve(pasta, caminho);
    // O que não existe não tem um endereço real, e há discos que não o informam. O escrito serve:
    // no pior caso, um arquivo repetido aparece duas vezes, e nenhum deixa de ser lido.
    const real = await acharReal(endereco).catch(() => endereco);
    const lugar = { caminho, endereco, real };
    /** @type {Stats} */
    let estado;
    try {
      estado = await descrever(endereco);
    } catch (erro) {
      if (!vistos.has(real)) fechar(lugar, motivoDaFalha(erro), false);
      continue;
    }
    if (!ignorado(lugar, estado.isDirectory())) await incluir(lugar, estado);
  }

  return {
    arquivos,
    fechados,
    fora: {
      ignorados: { arquivos: arquivosIgnorados.size, pastas: pastasIgnoradas.size },
      txt: txt.size,
      temporarios: temporarios.size,
      links: links.size,
    },
    semUso: padroes.semUso(),
  };
};
