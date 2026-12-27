/**
 * @file Um leitor de XML aos poucos, para partes de centenas de megabytes.
 *
 * Recebe o texto em pedaços de qualquer tamanho e avisa cada elemento que abre, cada trecho de
 * texto e cada elemento que fecha. Não monta árvore: na memória ficam só os nomes dos elementos
 * abertos e a marcação que ainda não terminou.
 *
 * Os nomes saem sem o prefixo, porque cada programa escolhe o seu. O `DOCTYPE` é recusado: uma
 * planilha não o usa, e é por ele que se declaram entidades que se multiplicam ou apontam para
 * fora.
 */

// @ts-check

import { FalhaDeLeitura, LimiteAtingido } from "../avisos.js";

/** @import { Limites } from "../limites.js" */

/**
 * @typedef {object} OuvinteDeXml
 * @property {(nome: string, atributos: string) => void} aoAbrir Um elemento abriu. Os atributos vêm
 *   como estão no arquivo, para o `lerAtributo`: quase nenhum é usado.
 * @property {(texto: string) => void} aoLerTexto Um trecho de texto, com as referências já
 *   trocadas. O texto de um elemento pode vir em vários.
 * @property {(nome: string) => void} aoFechar Um elemento fechou, também o que abre e fecha na
 *   mesma marcação.
 */

/**
 * @typedef {object} LeitorDeXml
 * @property {(texto: string) => void} ler Recebe o próximo pedaço.
 * @property {() => void} terminar Confere, no fim da parte, se ela tinha algum elemento e se nenhum
 *   ficou aberto.
 */

const ESPACO = " ".charCodeAt(0);
const IGUAL = "=".charCodeAt(0);
const ASPA_DUPLA = '"'.charCodeAt(0);
const ASPA_SIMPLES = "'".charCodeAt(0);

const COMENTARIO = "<!--";
const CDATA = "<![CDATA[";

// Num objeto, um nome como `constructor` acharia o que todo objeto tem.
const ENTIDADES = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
]);
// O XML manda ler as três quebras de linha como uma só, a `\n`. A que o arquivo traz pelo número,
// `&#13;`, é conteúdo, e não passa por aqui.
const QUEBRA_COM_CR = /\r\n?/g;
const REFERENCIA = /&(?:#x([0-9a-f]+)|#([0-9]+)|([a-z]+));/gi;
// O maior número que uma referência pode ter: o do último caractere do Unicode.
const ULTIMO_CARACTERE = 0x10ffff;
// Uma referência dividida entre dois pedaços espera pelo resto. A mais longa, `&#x10FFFF;`, tem dez
// caracteres; a folga é para os zeros à esquerda.
const MAIOR_REFERENCIA = 32;

/**
 * Diz se um caractere é uma das duas aspas que podem cercar o valor de um atributo.
 *
 * @param {number} codigo O código do caractere.
 * @returns {boolean} `true` para a dupla e para a simples.
 */
const eAspa = (codigo) => codigo === ASPA_DUPLA || codigo === ASPA_SIMPLES;

/** @returns {FalhaDeLeitura} O erro de um XML que não segue as regras. */
const malformado = () => new FalhaDeLeitura("parte-corrompida");

/**
 * Troca as referências de um texto pelos caracteres.
 *
 * @param {string} texto O texto como está no arquivo.
 * @returns {string} O texto. A referência que não existe fica como está: trocá-la ou parar ali
 *   perderia conteúdo.
 */
const trocarReferencias = (texto) => {
  if (!texto.includes("&")) return texto;
  return texto.replace(REFERENCIA, (inteira, hexadecimal, decimal, nome) => {
    if (nome !== undefined) return ENTIDADES.get(nome) ?? inteira;
    const codigo = decimal === undefined ? parseInt(hexadecimal, 16) : parseInt(decimal, 10);
    return codigo <= ULTIMO_CARACTERE ? String.fromCodePoint(codigo) : inteira;
  });
};

/**
 * Tira o prefixo de um nome.
 *
 * @param {string} nome O nome como está no arquivo, como `x:row`.
 * @returns {string} O nome sem ele, como `row`.
 */
const semPrefixo = (nome) => nome.slice(nome.indexOf(":") + 1);

/**
 * Pula os espaços e as quebras de linha.
 *
 * @param {string} texto Onde procurar.
 * @param {number} inicio A posição do primeiro caractere.
 * @returns {number} A posição do primeiro que não é espaço, ou o fim do texto.
 */
const pularEspacos = (texto, inicio) => {
  let posicao = inicio;
  // No fim do texto, `charCodeAt` devolve NaN, e a comparação é falsa.
  while (texto.charCodeAt(posicao) <= ESPACO) posicao += 1;
  return posicao;
};

/**
 * Lê um atributo de um elemento.
 *
 * @param {string} atributos O que veio no `aoAbrir`.
 * @param {string} procurado O nome dele. Com `:` na frente, vale o que tem qualquer prefixo, mas
 *   não o que não tem nenhum.
 * @returns {string | null} O valor; `null` se o elemento não o tem.
 * @throws {FalhaDeLeitura} `parte-corrompida`, se há um atributo sem valor ou sem aspas antes dele.
 */
export const lerAtributo = (atributos, procurado) => {
  let posicao = pularEspacos(atributos, 0);
  while (posicao < atributos.length) {
    let fimDoNome = posicao;
    for (;;) {
      const codigo = atributos.charCodeAt(fimDoNome);
      // No fim do texto, o código é NaN, e a primeira comparação é falsa.
      if (!(codigo > ESPACO) || codigo === IGUAL) break;
      fimDoNome += 1;
    }
    const igual = pularEspacos(atributos, fimDoNome);
    if (atributos.charCodeAt(igual) !== IGUAL) throw malformado();
    const nome = atributos.slice(posicao, fimDoNome);

    const abre = pularEspacos(atributos, igual + 1);
    const fecha = eAspa(atributos.charCodeAt(abre))
      ? atributos.indexOf(atributos.charAt(abre), abre + 1)
      : -1;
    if (fecha === -1) throw malformado();

    const eEste = procurado.startsWith(":") ? nome.endsWith(procurado) : nome === procurado;
    if (eEste) return trocarReferencias(atributos.slice(abre + 1, fecha));
    posicao = pularEspacos(atributos, fecha + 1);
  }
  return null;
};

/**
 * Cria o leitor de uma parte.
 *
 * @param {OuvinteDeXml} ouvinte Quem recebe os elementos e o texto.
 * @param {Limites} limites Os limites da leitura.
 * @returns {LeitorDeXml} O leitor, no começo da parte. Os dois métodos lançam `FalhaDeLeitura` com
 *   `parte-corrompida` se o XML está malformado, e o `ler`, `LimiteAtingido`.
 */
export const criarLeitorDeXml = (ouvinte, limites) => {
  // O que ainda não pôde ser lido: uma marcação sem fim ou uma referência cortada.
  let resto = "";
  // Se o pedaço anterior acabou num `\r`, que já saiu como `\n`: o `\n` seguinte é o resto dele.
  let acabouEmCr = false;
  // Quantos caracteres da marcação sem fim já foram vistos: sem isto, uma muito longa seria relida
  // desde o começo a cada pedaço.
  let vistos = 0;
  /** @type {string[]} */
  const abertos = [];
  let temRaiz = false;

  /**
   * Acha o fim de uma marcação que tem um fecho próprio.
   *
   * @param {string} texto O texto.
   * @param {number} inicio Onde ela começa.
   * @param {string} fecho O que a fecha.
   * @param {number} tamanhoDaAbertura Os caracteres que a abrem, que não podem ser também o fecho.
   * @returns {number} A posição do fecho; -1 se ele ainda não chegou.
   */
  const acharFecho = (texto, inicio, fecho, tamanhoDaAbertura) => {
    const posicao = texto.indexOf(fecho, inicio + Math.max(tamanhoDaAbertura, vistos));
    // O fecho pode estar dividido: o começo dele é visto de novo.
    vistos = posicao === -1 ? texto.length - inicio - fecho.length : 0;
    return posicao;
  };

  /**
   * Acha o `>` que fecha a marcação de um elemento. O que está entre aspas é valor de atributo.
   *
   * @param {string} texto O texto.
   * @param {number} inicio Onde ela começa.
   * @returns {number} A posição do `>`; -1 se ele ainda não chegou.
   */
  const acharFimDoElemento = (texto, inicio) => {
    let posicao = inicio + vistos;
    let fim = -1;
    for (;;) {
      // Só se o anterior ficou para trás, dentro de um valor: com muitos atributos, procurá-lo em
      // cada um percorreria a marcação inteira de novo.
      if (fim < posicao) fim = texto.indexOf(">", posicao);
      let abre = posicao;
      while (abre < fim && !eAspa(texto.charCodeAt(abre))) abre += 1;
      if (fim !== -1 && abre === fim) {
        vistos = 0;
        return fim;
      }
      const fecha = fim === -1 ? -1 : texto.indexOf(texto.charAt(abre), abre + 1);
      if (fecha === -1) {
        vistos = posicao - inicio;
        return -1;
      }
      posicao = fecha + 1;
    }
  };

  /**
   * Lê a marcação de um elemento que abre.
   *
   * @param {string} texto O texto.
   * @param {number} inicio A posição do primeiro caractere do nome.
   * @param {number} fim A posição do `>`.
   * @returns {void}
   */
  const abrir = (texto, inicio, fim) => {
    const fechaLogo = texto.charAt(fim - 1) === "/";
    const fimDosAtributos = fechaLogo ? fim - 1 : fim;
    let fimDoNome = inicio;
    while (fimDoNome < fimDosAtributos && texto.charCodeAt(fimDoNome) > ESPACO) fimDoNome += 1;
    if (fimDoNome === inicio) throw malformado();

    const nome = texto.slice(inicio, fimDoNome);
    temRaiz = true;
    ouvinte.aoAbrir(semPrefixo(nome), texto.slice(fimDoNome, fimDosAtributos));
    if (fechaLogo) {
      ouvinte.aoFechar(semPrefixo(nome));
      return;
    }
    if (abertos.length >= limites.elementosAbertos) throw new LimiteAtingido("elementosAbertos");
    abertos.push(nome);
  };

  /**
   * Lê a marcação que começa numa posição.
   *
   * @param {string} texto O texto.
   * @param {number} inicio A posição do `<`.
   * @returns {number} A posição seguinte à marcação; -1 se ela ainda não terminou.
   */
  const lerMarcacao = (texto, inicio) => {
    const tipo = texto.charAt(inicio + 1);
    if (tipo === "!") {
      if (texto.startsWith(COMENTARIO, inicio)) {
        const fim = acharFecho(texto, inicio, "-->", COMENTARIO.length);
        return fim === -1 ? -1 : fim + 3;
      }
      if (texto.startsWith(CDATA, inicio)) {
        const fim = acharFecho(texto, inicio, "]]>", CDATA.length);
        if (fim === -1) return -1;
        ouvinte.aoLerTexto(texto.slice(inicio + CDATA.length, fim));
        return fim + 3;
      }
      // Só o começo de uma das duas chegou, ou é um `DOCTYPE`.
      const comeco = texto.slice(inicio);
      if (COMENTARIO.startsWith(comeco) || CDATA.startsWith(comeco)) return -1;
      throw malformado();
    }
    if (tipo === "?") {
      const fim = acharFecho(texto, inicio, "?>", 2);
      return fim === -1 ? -1 : fim + 2;
    }

    const fim = acharFimDoElemento(texto, inicio);
    if (fim === -1) return -1;
    if (tipo === "/") {
      const nome = abertos.pop();
      if (nome !== texto.slice(inicio + 2, fim).trimEnd()) throw malformado();
      ouvinte.aoFechar(semPrefixo(nome));
    } else {
      abrir(texto, inicio + 1, fim);
    }
    return fim + 1;
  };

  /**
   * Troca as quebras de linha de um pedaço.
   *
   * @param {string} texto O pedaço, como está no arquivo.
   * @returns {string} O pedaço, só com `\n`.
   */
  const trocarQuebras = (texto) => {
    if (texto === "") return texto;
    const inicio = acabouEmCr && texto.startsWith("\n") ? 1 : 0;
    acabouEmCr = texto.endsWith("\r");
    return texto.slice(inicio).replace(QUEBRA_COM_CR, "\n");
  };

  /**
   * Entrega o texto que vem depois da última marcação de um pedaço.
   *
   * @param {string} texto O texto, que pode continuar no pedaço seguinte.
   * @returns {string} O que fica para depois: uma referência que pode estar cortada.
   */
  const entregarCauda = (texto) => {
    const comercial = texto.lastIndexOf("&");
    const cortada = comercial !== -1 && texto.length - comercial < MAIOR_REFERENCIA;
    const fim = cortada ? comercial : texto.length;
    if (fim > 0) ouvinte.aoLerTexto(trocarReferencias(texto.slice(0, fim)));
    return texto.slice(fim);
  };

  return {
    ler: (texto) => {
      const junto = resto + trocarQuebras(texto);
      let posicao = 0;
      for (;;) {
        const inicio = junto.indexOf("<", posicao);
        if (inicio === -1) {
          resto = entregarCauda(junto.slice(posicao));
          return;
        }
        if (inicio > posicao) {
          ouvinte.aoLerTexto(trocarReferencias(junto.slice(posicao, inicio)));
        }
        const seguinte = lerMarcacao(junto, inicio);
        const chegou = seguinte === -1 ? junto.length : seguinte;
        if (chegou - inicio > limites.caracteresPorMarcacao) {
          throw new LimiteAtingido("caracteresPorMarcacao");
        }
        if (seguinte === -1) {
          resto = junto.slice(inicio);
          return;
        }
        posicao = seguinte;
      }
    },
    terminar: () => {
      // Sem nenhum elemento, o conteúdo se perdeu: num diretório estragado, a parte pode constar
      // com zero bytes, e o resto do que o ZIP diz dela confere.
      if (resto !== "" || abertos.length > 0 || !temRaiz) throw malformado();
    },
  };
};
