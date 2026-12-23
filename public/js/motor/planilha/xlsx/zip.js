/**
 * @file O diretório de um ZIP: que partes o arquivo tem e onde está cada uma.
 *
 * O diretório fica no fim do arquivo. Ele é lido inteiro e conferido: um diretório que não se lê
 * até a última parte esconderia as que faltam. Os dados das partes ficam no arquivo até alguém os
 * pedir.
 */

// @ts-check

import { ArquivoRecusado } from "../avisos.js";
import { lerTrecho } from "../bytes.js";

/** @import { Limites } from "../limites.js" */

/**
 * @typedef {object} Entrada
 * @property {string} nome O caminho da parte dentro do ZIP.
 * @property {boolean} cifrada `true` se ela só se abre com senha.
 * @property {number} metodo Como foi compactada; `SEM_COMPACTAR` se não foi.
 * @property {number} tamanho Os bytes que ela ocupa no arquivo.
 * @property {number} inicio A posição do cabeçalho dela no arquivo.
 */

/** O método de uma parte guardada como é. */
export const SEM_COMPACTAR = 0;

// As assinaturas de cada registro, como número: no arquivo, são "PK" e mais dois bytes.
const PARTE = 0x04034b50;
const ENTRADA = 0x02014b50;
const FIM = 0x06054b50;
const LOCALIZADOR_ZIP64 = 0x07064b50;

// O tamanho da parte fixa de cada registro. O nome, os campos extras e o comentário vêm depois.
const BYTES_DA_PARTE = 30;
const BYTES_DA_ENTRADA = 46;
const BYTES_DO_FIM = 22;
const BYTES_DO_FIM_ZIP64 = 56;
const BYTES_DO_LOCALIZADOR = 20;

// O tamanho do comentário do arquivo, que vem depois do fim do diretório, cabe em dois bytes.
const MAIOR_COMENTARIO = 0xffff;

// No lugar de um valor de quatro bytes, diz que ele está no campo extra do ZIP64.
const NO_CAMPO_EXTRA = 0xffffffff;
const CAMPO_ZIP64 = 0x0001;

const BIT_DE_CIFRADA = 0x0001;

/**
 * Lê um número de oito bytes.
 *
 * @param {DataView} bytes Onde ele está.
 * @param {number} posicao A posição do primeiro byte.
 * @returns {number} O valor. Acima de 2^53 perde precisão, mas nenhum arquivo chega lá: quem o usa
 *   o compara com o tamanho do arquivo.
 */
const lerOitoBytes = (bytes, posicao) => Number(bytes.getBigUint64(posicao, true));

// --- O fim do diretório ---

/**
 * Acha o diretório a partir do fim do arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @returns {Promise<{ inicio: number, tamanho: number, quantidade: number }>} Onde o diretório está
 *   e quantas partes ele tem.
 * @throws {ArquivoRecusado} `corrompido`, se ele não está onde o arquivo diz.
 */
const acharDiretorio = async (blob) => {
  const procurado = BYTES_DO_LOCALIZADOR + BYTES_DO_FIM + MAIOR_COMENTARIO;
  const inicioDaCauda = Math.max(0, blob.size - procurado);
  const cauda = await lerTrecho(blob, inicioDaCauda, procurado);

  // De trás para a frente: o conteúdo de uma parte pode ter os mesmos bytes da assinatura.
  let fim = cauda.byteLength - BYTES_DO_FIM;
  while (fim >= 0 && cauda.getUint32(fim, true) !== FIM) fim -= 1;
  if (fim < 0) throw new ArquivoRecusado("corrompido");

  let quantidade = cauda.getUint16(fim + 10, true);
  let tamanho = cauda.getUint32(fim + 12, true);
  let inicio = cauda.getUint32(fim + 16, true);
  let limite = inicioDaCauda + fim;

  const localizador = fim - BYTES_DO_LOCALIZADOR;
  if (localizador >= 0 && cauda.getUint32(localizador, true) === LOCALIZADOR_ZIP64) {
    limite = lerOitoBytes(cauda, localizador + 8);
    const zip64 = await lerTrecho(blob, limite, BYTES_DO_FIM_ZIP64);
    if (zip64.byteLength < BYTES_DO_FIM_ZIP64) throw new ArquivoRecusado("corrompido");
    quantidade = lerOitoBytes(zip64, 32);
    tamanho = lerOitoBytes(zip64, 40);
    inicio = lerOitoBytes(zip64, 48);
  }

  if (inicio + tamanho > limite) throw new ArquivoRecusado("corrompido");
  return { inicio, tamanho, quantidade };
};

// --- As entradas ---

/**
 * Acha o campo extra do ZIP64 de uma entrada.
 *
 * @param {DataView} extras Os campos extras dela.
 * @returns {number[]} Os valores do campo, na ordem; nenhum, se ele não existe.
 */
const lerCampoZip64 = (extras) => {
  let posicao = 0;
  while (posicao + 4 <= extras.byteLength) {
    const fim = posicao + 4 + extras.getUint16(posicao + 2, true);
    if (extras.getUint16(posicao, true) === CAMPO_ZIP64) {
      const valores = [];
      for (let i = posicao + 4; i + 8 <= Math.min(fim, extras.byteLength); i += 8) {
        valores.push(lerOitoBytes(extras, i));
      }
      return valores;
    }
    posicao = fim;
  }
  return [];
};

/**
 * Lê uma entrada do diretório.
 *
 * @param {DataView<ArrayBuffer>} diretorio Os bytes do diretório.
 * @param {number} posicao Onde ela começa.
 * @returns {{ entrada: Entrada, fim: number }} A entrada e a posição da seguinte.
 * @throws {ArquivoRecusado} `corrompido`, se ela não cabe no diretório ou falta um valor.
 */
const lerEntrada = (diretorio, posicao) => {
  const inicioDoNome = posicao + BYTES_DA_ENTRADA;
  if (inicioDoNome > diretorio.byteLength) throw new ArquivoRecusado("corrompido");
  const bytesDoNome = diretorio.getUint16(posicao + 28, true);
  const bytesDosExtras = diretorio.getUint16(posicao + 30, true);
  const bytesDoComentario = diretorio.getUint16(posicao + 32, true);
  const inicioDosExtras = inicioDoNome + bytesDoNome;
  const fim = inicioDosExtras + bytesDosExtras + bytesDoComentario;
  if (fim > diretorio.byteLength) throw new ArquivoRecusado("corrompido");

  const doZip64 = lerCampoZip64(new DataView(diretorio.buffer, inicioDosExtras, bytesDosExtras));
  /**
   * @param {number} deslocamento Onde o valor de quatro bytes está na entrada.
   * @returns {number} O valor, tirado do campo do ZIP64 se é lá que ele está.
   */
  const lerValor = (deslocamento) => {
    const valor = diretorio.getUint32(posicao + deslocamento, true);
    if (valor !== NO_CAMPO_EXTRA) return valor;
    const grande = doZip64.shift();
    if (grande === undefined) throw new ArquivoRecusado("corrompido");
    return grande;
  };
  // O campo do ZIP64 só traz os valores que não couberam, sempre nesta ordem. O primeiro é o
  // tamanho descompactado: ele é tirado da fila para os outros dois não saírem trocados.
  lerValor(24);
  const tamanho = lerValor(20);
  const inicio = lerValor(42);

  const nome = new TextDecoder().decode(
    new Uint8Array(diretorio.buffer, inicioDoNome, bytesDoNome),
  );
  const cifrada = (diretorio.getUint16(posicao + 8, true) & BIT_DE_CIFRADA) !== 0;
  const metodo = diretorio.getUint16(posicao + 10, true);
  return { entrada: { nome, cifrada, metodo, tamanho, inicio }, fim };
};

/**
 * Lê o diretório de um ZIP.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<Entrada[]>} As partes, na ordem do diretório.
 * @throws {ArquivoRecusado} `corrompido`, se o diretório não se lê até o fim; `limite`, se ele é
 *   maior do que o leitor guarda na memória.
 */
export const lerDiretorio = async (blob, limites) => {
  const { inicio, tamanho, quantidade } = await acharDiretorio(blob);
  if (tamanho > limites.bytesPorParteDeEstrutura) throw new ArquivoRecusado("limite");
  const diretorio = await lerTrecho(blob, inicio, tamanho);

  /** @type {Entrada[]} */
  const entradas = [];
  let posicao = 0;
  // Pela assinatura, e não pela quantidade: se as duas discordam, há partes escondidas.
  while (posicao + 4 <= tamanho && diretorio.getUint32(posicao, true) === ENTRADA) {
    const { entrada, fim } = lerEntrada(diretorio, posicao);
    entradas.push(entrada);
    posicao = fim;
  }
  if (entradas.length !== quantidade) throw new ArquivoRecusado("corrompido");
  return entradas;
};

// --- Os dados de uma parte ---

/**
 * Acha os dados de uma parte, como estão no arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @param {Entrada} entrada A parte.
 * @returns {Promise<Blob>} Os bytes dela, ainda compactados e ainda não lidos.
 * @throws {ArquivoRecusado} `corrompido`, se a parte não está onde o diretório diz.
 */
export const acharDados = async (blob, entrada) => {
  const cabecalho = await lerTrecho(blob, entrada.inicio, BYTES_DA_PARTE);
  if (cabecalho.byteLength < BYTES_DA_PARTE || cabecalho.getUint32(0, true) !== PARTE) {
    throw new ArquivoRecusado("corrompido");
  }
  // O nome e os extras daqui podem ter tamanho diferente dos do diretório.
  const inicio =
    entrada.inicio + BYTES_DA_PARTE + cabecalho.getUint16(26, true) + cabecalho.getUint16(28, true);
  const fim = inicio + entrada.tamanho;
  if (fim > blob.size) throw new ArquivoRecusado("corrompido");
  return blob.slice(inicio, fim);
};
