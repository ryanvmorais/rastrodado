/**
 * @file Um ZIP: que partes o arquivo tem, onde está cada uma e o texto delas, descompactado.
 *
 * O diretório fica no fim do arquivo. Ele é lido inteiro e conferido: um diretório que não se lê
 * até a última parte esconderia as que faltam. Os dados das partes ficam no arquivo até alguém os
 * pedir, e saem aos poucos. O que a parte diz ter é conferido no fim: o `DecompressionStream` não
 * confere nem o tamanho nem o CRC-32.
 */

// @ts-check

import { ArquivoRecusado, FalhaDeLeitura, LimiteAtingido } from "../avisos.js";
import { descobrirPeloBom, juntar, lerBytes, lerTrecho } from "../bytes.js";
import { somarCrc32 } from "./crc32.js";

/** @import { Limites } from "../limites.js" */

/**
 * @typedef {object} Entrada
 * @property {string} nome O caminho da parte dentro do ZIP, sempre com `/`.
 * @property {boolean} cifrada `true` se ela só se abre com senha.
 * @property {number} metodo Como foi compactada.
 * @property {number} crc32 A soma de verificação do conteúdo.
 * @property {number} tamanho Os bytes que ela ocupa no arquivo.
 * @property {number} tamanhoOriginal Os bytes do conteúdo, segundo quem gravou.
 * @property {number} inicio A posição do cabeçalho dela no arquivo.
 */

/** @typedef {"bytesPorParteDeEstrutura" | "bytesDaListaDeTextos"} LimiteDaParte */

/**
 * @typedef {object} Zip
 * @property {Entrada[]} entradas As partes, na ordem do diretório.
 * @property {(nome: string) => Entrada | undefined} achar Acha uma parte pelo caminho, sem
 *   distinguir maiúsculas, como manda o padrão do Office.
 * @property {(entrada: Entrada) => AsyncGenerator<string, void, undefined>} lerTexto Entrega o
 *   texto de uma parte, aos poucos.
 * @property {(entrada: Entrada) => AsyncGenerator<string, void, undefined>} lerEstrutura Faz o
 *   mesmo com uma parte de estrutura, que tem um limite só dela.
 * @property {(entrada: Entrada) => AsyncGenerator<string, void, undefined>} lerListaDeTextos Faz o
 *   mesmo com a lista de textos, que também tem o seu.
 */

// Os dois métodos que o Excel grava e abre: a parte guardada como é e a compactada.
const SEM_COMPACTAR = 0;
const COMPACTADA = 8;

// As assinaturas de cada registro, como número: no arquivo, são "PK" e mais dois bytes.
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

// Os bytes que distinguem o UTF-16 do UTF-8 no começo de uma parte.
const BYTES_DO_BOM = 2;

/**
 * Lê um número de oito bytes.
 *
 * @param {DataView} bytes Onde ele está.
 * @param {number} posicao A posição do primeiro byte.
 * @returns {number} O valor. Acima de 2^53 perde precisão, mas nenhum arquivo chega lá: quem o usa
 *   o compara com o tamanho do arquivo.
 */
const lerOitoBytes = (bytes, posicao) => Number(bytes.getBigUint64(posicao, true));

// ---------------------------------------------------------------------------
// O FIM DO DIRETÓRIO
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// AS ENTRADAS
// ---------------------------------------------------------------------------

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
  // O campo do ZIP64 só traz os valores que não couberam, sempre nesta ordem.
  const tamanhoOriginal = lerValor(24);
  const tamanho = lerValor(20);
  const inicio = lerValor(42);

  // Há programas do Windows que gravam os caminhos com a barra dele, e o Excel os abre.
  const nome = new TextDecoder()
    .decode(new Uint8Array(diretorio.buffer, inicioDoNome, bytesDoNome))
    .replaceAll("\\", "/");
  const cifrada = (diretorio.getUint16(posicao + 8, true) & BIT_DE_CIFRADA) !== 0;
  const metodo = diretorio.getUint16(posicao + 10, true);
  const crc32 = diretorio.getUint32(posicao + 16, true);
  return { entrada: { nome, cifrada, metodo, crc32, tamanho, tamanhoOriginal, inicio }, fim };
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
const lerDiretorio = async (blob, limites) => {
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

// ---------------------------------------------------------------------------
// OS DADOS DE UMA PARTE
// ---------------------------------------------------------------------------

/**
 * Acha os dados de uma parte, como estão no arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @param {Entrada} entrada A parte.
 * @returns {Promise<Blob>} Os bytes dela, ainda compactados e ainda não lidos.
 * @throws {FalhaDeLeitura} `parte-corrompida`, se a parte não cabe no arquivo. A que está fora do
 *   lugar é percebida depois, pelo CRC-32.
 */
const acharDados = async (blob, entrada) => {
  const cabecalho = await lerTrecho(blob, entrada.inicio, BYTES_DA_PARTE);
  if (cabecalho.byteLength < BYTES_DA_PARTE) throw new FalhaDeLeitura("parte-corrompida");
  // O nome e os extras daqui podem ter tamanho diferente dos do diretório.
  const inicio =
    entrada.inicio + BYTES_DA_PARTE + cabecalho.getUint16(26, true) + cabecalho.getUint16(28, true);
  const fim = inicio + entrada.tamanho;
  if (fim > blob.size) throw new FalhaDeLeitura("parte-corrompida");
  return blob.slice(inicio, fim);
};

/**
 * Descompacta os bytes de uma parte, aos poucos.
 *
 * @param {Blob} dados Os bytes compactados.
 * @param {number} bytesPorFatia Quantos entregar ao navegador por vez.
 * @returns {AsyncGenerator<Uint8Array, void, undefined>} O conteúdo.
 * @throws {FalhaDeLeitura} `parte-corrompida`, se os bytes não se descompactam;
 *   `leitura-interrompida`, se o sistema deixa de entregá-los.
 */
async function* descompactar(dados, bytesPorFatia) {
  const origem = lerBytes(dados);
  /** @type {Uint8Array} */
  let pedaco = new Uint8Array(0);
  // O fluxo da descompactação falha do mesmo jeito nos dois casos: só a origem diz qual deles foi.
  /** @type {unknown} */
  let interrupcao = null;

  /** @type {ReadableStream<any>} */
  const emFatias = new ReadableStream(
    {
      pull: async (controle) => {
        if (pedaco.length === 0) {
          const { done, value } = await origem.next().catch((erro) => {
            interrupcao = erro;
            throw erro;
          });
          if (done) {
            controle.close();
            return;
          }
          pedaco = value;
        }
        controle.enqueue(pedaco.subarray(0, bytesPorFatia));
        pedaco = pedaco.subarray(bytesPorFatia);
      },
    },
    // Sem fila: nenhuma fatia é adiantada.
    { highWaterMark: 0 },
  );

  const leitor = emFatias.pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  try {
    for (;;) {
      const { done, value } = await leitor.read().catch(() => {
        throw interrupcao ?? new FalhaDeLeitura("parte-corrompida");
      });
      if (done) return;
      yield value;
    }
  } finally {
    // Num fluxo que já falhou, o cancelamento repete o erro.
    await leitor.cancel().catch(() => {});
    // O cancelamento pode chegar à origem só mais tarde, e o arquivo ficaria preso até lá.
    await origem.return();
  }
}

/**
 * Abre um ZIP.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<Zip>} As partes dele e como lê-las. O limite do que se descompacta é um só,
 *   para a soma de todas.
 * @throws {ArquivoRecusado} `corrompido`, se o diretório não se lê até o fim; `limite`, se ele é
 *   maior do que o leitor guarda na memória.
 */
export const abrirZip = async (blob, limites) => {
  const entradas = await lerDiretorio(blob, limites);
  const porNome = new Map(entradas.map((entrada) => [entrada.nome.toLowerCase(), entrada]));
  let restantes = limites.bytesDescompactados;

  /**
   * Entrega o conteúdo de uma parte e, no fim, confere se é o que o ZIP diz.
   *
   * @param {Entrada} entrada A parte.
   * @param {LimiteDaParte} [limite] O limite só dela, além do de todas.
   * @returns {AsyncGenerator<Uint8Array, void, undefined>} O conteúdo, até o limite que chegar
   *   primeiro.
   */
  const lerParte = async function* (entrada, limite) {
    if (entrada.metodo !== SEM_COMPACTAR && entrada.metodo !== COMPACTADA) {
      throw new FalhaDeLeitura("parte-corrompida");
    }
    const dados = await acharDados(blob, entrada);
    const pedacos =
      entrada.metodo === COMPACTADA ? descompactar(dados, limites.bytesPorFatia) : lerBytes(dados);

    const maximo = limite === undefined ? Infinity : limites[limite];
    let tamanho = 0;
    let crc32 = 0;
    for await (const pedaco of pedacos) {
      // Pelos bytes que saem, e nunca pelo tamanho declarado, que pode ser falso.
      const cabem = Math.min(restantes, maximo - tamanho);
      const bytes = pedaco.subarray(0, cabem);
      restantes -= bytes.length;
      tamanho += bytes.length;
      crc32 = somarCrc32(crc32, bytes);
      yield bytes;
      if (bytes.length < pedaco.length) {
        const eODela = limite !== undefined && tamanho === maximo;
        throw new LimiteAtingido(eODela ? limite : "bytesDescompactados");
      }
    }
    if (tamanho !== entrada.tamanhoOriginal || crc32 !== entrada.crc32) {
      throw new FalhaDeLeitura("parte-corrompida");
    }
  };

  /**
   * Entrega o texto de uma parte. O Office grava XML em UTF-8, mas abre também o UTF-16, que o
   * padrão aceita e que sempre tem BOM.
   *
   * @param {Entrada} entrada A parte.
   * @param {LimiteDaParte} [limite] O limite só dela, além do de todas.
   * @returns {AsyncGenerator<string, void, undefined>} Os pedaços do texto, sem o BOM.
   * @throws {FalhaDeLeitura} `parte-corrompida`, se os bytes não são os que o ZIP diz ou não são de
   *   um texto; `leitura-interrompida`, se o sistema deixa de entregá-los.
   * @throws {LimiteAtingido} Se a parte passa do limite dela ou do de todas.
   */
  const lerTexto = async function* (entrada, limite) {
    /** @type {TextDecoder | null} */
    let decodificador = null;
    // O começo da parte, enquanto não chegam os bytes que dizem a codificação.
    /** @type {Uint8Array} */
    let comeco = new Uint8Array(0);
    /**
     * @param {Uint8Array} bytes Os próximos.
     * @param {boolean} continua `false` no fim da parte.
     * @returns {string} O texto deles.
     */
    const decodificar = (bytes, continua) => {
      decodificador ??= new TextDecoder(descobrirPeloBom(bytes) ?? "utf-8", { fatal: true });
      try {
        return decodificador.decode(bytes, { stream: continua });
      } catch {
        throw new FalhaDeLeitura("parte-corrompida");
      }
    };
    for await (const bytes of lerParte(entrada, limite)) {
      if (decodificador) {
        yield decodificar(bytes, true);
        continue;
      }
      comeco = juntar([comeco, bytes]);
      if (comeco.length >= BYTES_DO_BOM) yield decodificar(comeco, true);
    }
    // Um caractere cortado no fim da parte só é percebido aqui.
    yield decodificar(decodificador ? new Uint8Array(0) : comeco, false);
  };

  return {
    entradas,
    achar: (nome) => porNome.get(nome.toLowerCase()),
    lerTexto: (entrada) => lerTexto(entrada),
    lerEstrutura: (entrada) => lerTexto(entrada, "bytesPorParteDeEstrutura"),
    lerListaDeTextos: (entrada) => lerTexto(entrada, "bytesDaListaDeTextos"),
  };
};
