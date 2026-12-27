/**
 * @file Do texto de um CSV para linhas e células.
 *
 * Uma máquina de estados que recebe o texto em pedaços de qualquer tamanho e devolve as linhas que
 * se completaram. A aspa só abre uma célula no começo dela; no meio, é texto. Dentro das aspas, o
 * separador e a quebra de linha são texto, e a aspa duplicada vale uma.
 *
 * Uma aspa perdida abriria uma célula que engole as linhas seguintes. Quando a célula aberta não se
 * explica, a leitura volta à aspa que a abriu e a lê como texto. Por isso o trecho desde ela fica
 * guardado até a célula fechar.
 *
 * A célula, a linha e a quantidade de colunas têm limite, porque ficam na memória. A célula que
 * passa do dela é cortada; nos outros dois, a leitura para, e as linhas anteriores ainda saem.
 *
 * Achar o cabeçalho e juntar as linhas em lotes ficam no `tabela.js`.
 */

// @ts-check

import { LimiteAtingido } from "../avisos.js";

/** @import { Limites } from "../limites.js" */
/** @import { LinhaLida } from "../tabela.js" */

/**
 * Uma linha de CSV: a largura é sempre conhecida, porque o separador marca também a célula vazia.
 *
 * @typedef {LinhaLida & { largura: number }} LinhaDoCsv
 */

const ASPA = '"'.charCodeAt(0);
const LF = "\n".charCodeAt(0);
const CR = "\r".charCodeAt(0);

// Nenhum caractere tem este código: sem separador, a linha inteira é uma célula.
const SEM_SEPARADOR = -1;

// Onde a leitura está dentro da célula. Nos dois últimos, a aspa que a abriu ainda não fechou.
const NO_COMECO = 0;
const SEM_ASPAS = 1;
const ENTRE_ASPAS = 2;
// Logo depois de uma aspa: só o caractere seguinte diz se ela fecha a célula ou se é dupla.
const DEPOIS_DA_ASPA = 3;

/**
 * Recebe o que a leitura decidiu sobre o texto. As linhas são as do arquivo, em ordem crescente.
 *
 * @typedef {object} OuvinteDoCsv
 * @property {(linha: number) => void} aoAcharSemPar Uma aspa foi lida como texto; a mesma linha
 *   pode vir mais de uma vez.
 * @property {(linha: number) => void} aoIgnorar Daquela linha em diante, toda aspa é texto.
 * @property {() => void} aoCortar Uma célula passou do limite, e só o começo dela sai.
 */

/**
 * @typedef {object} LinhasLidas
 * @property {LinhaDoCsv[]} linhas As linhas que terminaram.
 * @property {unknown} falha O que parou a leitura na linha seguinte a elas; `null` se nada parou.
 *   Depois de uma falha, o leitor não serve mais.
 */

/**
 * @typedef {object} LeitorDeLinhas
 * @property {(texto: string) => LinhasLidas} ler Recebe o próximo pedaço e devolve as linhas que
 *   terminaram nele.
 * @property {() => LinhasLidas} terminar Devolve as que faltam: a última, em branco se o arquivo
 *   acaba em quebra, e as que uma aspa ainda aberta segurava.
 */

/**
 * Cria o leitor de linhas de um CSV.
 *
 * @param {string | null} separador O caractere entre as células; `null` se há uma coluna só.
 * @param {Limites} limites Os limites da leitura.
 * @param {OuvinteDoCsv} ouvinte Quem recebe os avisos sobre o texto.
 * @returns {LeitorDeLinhas} O leitor, no começo da linha 1.
 */
export const criarLeitorDeLinhas = (separador, limites, ouvinte) => {
  const codigoDoSeparador = separador === null ? SEM_SEPARADOR : separador.charCodeAt(0);

  let estado = NO_COMECO;
  let celula = "";
  let posicao = 1;
  /** @type {number[]} */
  let posicoes = [];
  /** @type {string[]} */
  let valores = [];
  let caracteresDaLinha = 0;

  // A linha do texto em que a leitura está e aquela em que a linha da tabela começou: uma célula
  // com quebras de linha as separa.
  let linhaDoTexto = 1;
  let primeiraLinha = 1;
  // O par CR LF é uma quebra só, mesmo dividido entre dois pedaços.
  let anteriorEraCr = false;

  // O texto desde a aspa aberta, sem ela, se a célula continua no próximo pedaço.
  let guardado = "";
  let linhaDaAspa = 1;
  // `true` se a célula aberta tem uma aspa que não é dupla nem a fechou.
  let temAspaSolta = false;
  let relidos = 0;
  let ignorarAspas = false;

  const estaAberta = () => estado === ENTRE_ASPAS || estado === DEPOIS_DA_ASPA;

  /**
   * Põe na linha a célula que terminou, se ela tem algum texto.
   *
   * @returns {void}
   * @throws {LimiteAtingido} Se a linha passa do limite de colunas ou do de caracteres.
   */
  const fecharCelula = () => {
    // Também a vazia conta: cada uma vira uma coluna, se a linha é a do cabeçalho.
    if (posicao > limites.colunas) throw new LimiteAtingido("colunas");
    if (temAspaSolta) ouvinte.aoAcharSemPar(linhaDaAspa);
    temAspaSolta = false;
    if (celula.length > limites.caracteresPorCelula) {
      celula = celula.slice(0, limites.caracteresPorCelula);
      ouvinte.aoCortar();
    }
    caracteresDaLinha += celula.length;
    if (caracteresDaLinha > limites.caracteresPorLinha) {
      throw new LimiteAtingido("caracteresPorLinha");
    }
    if (celula !== "") {
      posicoes.push(posicao);
      valores.push(celula);
    }
    celula = "";
    posicao += 1;
    estado = NO_COMECO;
  };

  /** @returns {LinhaDoCsv} A linha que terminou; o leitor fica no começo da seguinte. */
  const fecharLinha = () => {
    fecharCelula();
    const lida = { linha: { numero: primeiraLinha, posicoes, valores }, largura: posicao - 1 };
    posicao = 1;
    posicoes = [];
    valores = [];
    caracteresDaLinha = 0;
    primeiraLinha = linhaDoTexto;
    return lida;
  };

  /**
   * Desfaz a célula aberta: a leitura fica logo depois da aspa que a abriu, agora texto.
   *
   * @param {number} caracteres Quantos serão relidos.
   * @returns {void}
   */
  const desfazerAspa = (caracteres) => {
    estado = SEM_ASPAS;
    celula = '"';
    linhaDoTexto = linhaDaAspa;
    anteriorEraCr = false;
    temAspaSolta = false;

    // Passado o limite, esta volta ainda acontece, senão as linhas seguintes virariam uma célula.
    relidos += caracteres;
    if (relidos > limites.caracteresRelidos) {
      ignorarAspas = true;
      ouvinte.aoIgnorar(linhaDaAspa);
    } else {
      ouvinte.aoAcharSemPar(linhaDaAspa);
    }
  };

  /**
   * Lê um pedaço, com o que ficou guardado do anterior.
   *
   * @param {string} pedaco O próximo texto.
   * @param {boolean} acabou `true` se não há mais nenhum: a aspa ainda aberta não vai fechar.
   * @param {LinhaDoCsv[]} prontas Recebe as linhas que terminaram.
   * @returns {void}
   */
  const percorrer = (pedaco, acabou, prontas) => {
    const texto = guardado + pedaco;
    let i = guardado.length;
    // O trecho da célula que ainda não foi copiado começa aqui.
    let inicio = i;
    // Onde o texto da célula aberta começa: se ela vem do pedaço anterior, no do guardado.
    let abertura = 0;

    const voltar = () => {
      desfazerAspa(i - abertura);
      i = abertura;
      inicio = abertura;
    };

    for (;;) {
      if (i === texto.length) {
        if (!acabou || estado !== ENTRE_ASPAS) break;
        voltar();
        continue;
      }

      const codigo = texto.charCodeAt(i);
      const fimDoPar = codigo === LF && anteriorEraCr;
      const quebra = (codigo === LF || codigo === CR) && !fimDoPar;
      anteriorEraCr = codigo === CR;

      if (estaAberta() && celula.length + i - inicio > limites.caracteresPorCelula) {
        voltar();
        continue;
      }

      if (estado === DEPOIS_DA_ASPA && codigo !== codigoDoSeparador && !quebra) {
        // Aspa duplicada vale uma, menos na célula que já tem uma solta: quem a gravou não duplica
        // as de dentro, e em `"Loja "Um""` a última é a que fecha.
        const dupla = codigo === ASPA && !temAspaSolta;
        // A que não é dupla nem fecha a célula é texto, na linha em que ela abriu. Numa linha
        // adiante, já é a aspa de outra célula, e a que estava aberta é que não tem par.
        if (!dupla && linhaDoTexto > linhaDaAspa) {
          voltar();
          continue;
        }
        celula += '"';
        inicio = codigo === ASPA ? i + 1 : i;
        if (!dupla) temAspaSolta = true;
        if (dupla || codigo !== ASPA) estado = ENTRE_ASPAS;
      } else if (estado === ENTRE_ASPAS) {
        if (codigo === ASPA) {
          celula += texto.slice(inicio, i);
          inicio = i + 1;
          estado = DEPOIS_DA_ASPA;
        }
        if (quebra) linhaDoTexto += 1;
      } else if (codigo === codigoDoSeparador) {
        celula += texto.slice(inicio, i);
        inicio = i + 1;
        fecharCelula();
      } else if (quebra) {
        linhaDoTexto += 1;
        celula += texto.slice(inicio, i);
        inicio = i + 1;
        prontas.push(fecharLinha());
      } else if (fimDoPar) {
        // O CR já fechou a linha.
        inicio = i + 1;
      } else if (codigo === ASPA && estado === NO_COMECO && !ignorarAspas) {
        inicio = i + 1;
        abertura = i + 1;
        linhaDaAspa = linhaDoTexto;
        estado = ENTRE_ASPAS;
      } else {
        estado = SEM_ASPAS;
      }
      i += 1;
    }

    // Numa célula que já passou do limite, o resto não é guardado: ela vai ser cortada.
    if (celula.length <= limites.caracteresPorCelula) celula += texto.slice(inicio);
    guardado = estaAberta() ? texto.slice(abertura) : "";
  };

  /**
   * Junta as linhas que um passo da leitura entrega, também as de antes de uma falha.
   *
   * @param {(prontas: LinhaDoCsv[]) => void} passo Lê e põe as linhas na lista.
   * @returns {LinhasLidas} As linhas e a falha.
   */
  const juntar = (passo) => {
    /** @type {LinhaDoCsv[]} */
    const linhas = [];
    try {
      passo(linhas);
    } catch (falha) {
      return { linhas, falha };
    }
    return { linhas, falha: null };
  };

  return {
    ler: (texto) =>
      juntar((prontas) => {
        percorrer(texto, false, prontas);
      }),
    terminar: () =>
      juntar((prontas) => {
        percorrer("", true, prontas);
        prontas.push(fecharLinha());
      }),
  };
};
