/**
 * @file Os nomes que um contêiner OLE guarda na raiz: é por eles que se sabe o que o arquivo é.
 *
 * O contêiner é um sistema de arquivos em miniatura, dividido em setores. O XLS antigo e o arquivo
 * do Office com senha são guardados assim, e o leitor não abre nenhum dos dois: daqui só saem os
 * nomes. Os que ficam dentro de uma pasta não contam, porque um documento de texto guarda ali as
 * planilhas inseridas nele.
 */

// @ts-check

import { ArquivoRecusado } from "./avisos.js";
import { lerTrecho } from "./bytes.js";

/** @import { Limites } from "./limites.js" */

// O mesmo nas duas versões do formato, seja qual for o tamanho do setor.
const BYTES_DO_CABECALHO = 512;
// O tamanho do setor é uma potência de 2: 512 bytes, ou 4.096 na versão 4 do formato.
const EXPOENTES_DO_SETOR = [9, 12];

// A tabela de setores diz, para cada um, qual vem depois. O cabeçalho traz o endereço dos primeiros
// 109 setores dela; o dos outros está numa cadeia à parte.
const INICIO_DA_LISTA_DA_TABELA = 76;

const FIM_DA_CADEIA = 0xfffffffe;
// Um setor sem uso. Há programas que o gravam no lugar do fim da cadeia.
const SEM_USO = 0xffffffff;

// Cada entrada do diretório começa pelo nome, em UTF-16, num espaço de tamanho fixo.
const BYTES_DA_ENTRADA = 128;
const BYTES_DO_NOME = 64;

/**
 * Lê os números de 4 bytes de um trecho.
 *
 * @param {DataView} bytes O trecho.
 * @param {number} [inicio=0] A posição do primeiro.
 * @returns {number[]} Os números, até o fim do trecho.
 */
const lerNumeros = (bytes, inicio = 0) => {
  const numeros = [];
  for (let i = inicio; i < bytes.byteLength; i += 4) numeros.push(bytes.getUint32(i, true));
  return numeros;
};

/**
 * Lê os setores do diretório.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<DataView[]>} Os setores, na ordem.
 * @throws {ArquivoRecusado} `corrompido`, se algum deles não pode ser achado; `limite`, se são mais
 *   do que o leitor guarda na memória.
 */
const lerDiretorio = async (blob, limites) => {
  const cabecalho = await lerTrecho(blob, 0, BYTES_DO_CABECALHO);
  if (cabecalho.byteLength < BYTES_DO_CABECALHO) throw new ArquivoRecusado("corrompido");
  const expoente = cabecalho.getUint16(30, true);
  if (!EXPOENTES_DO_SETOR.includes(expoente)) throw new ArquivoRecusado("corrompido");
  const bytesDoSetor = 2 ** expoente;
  const numerosPorSetor = bytesDoSetor / 4;

  /**
   * @param {number | undefined} numero O setor, a partir de 0. O cabeçalho ocupa o lugar de um.
   * @returns {Promise<DataView>} Os bytes dele.
   */
  const lerSetor = async (numero = SEM_USO) => {
    const inicio = (numero + 1) * bytesDoSetor;
    if (inicio + bytesDoSetor > blob.size) throw new ArquivoRecusado("corrompido");
    return lerTrecho(blob, inicio, bytesDoSetor);
  };

  /**
   * @param {number} primeiro O setor em que a cadeia começa.
   * @param {(setor: DataView, numero: number) => number | Promise<number>} acharSeguinte Diz o
   *   setor que vem depois de um já lido.
   * @returns {Promise<DataView[]>} Os setores da cadeia.
   */
  const lerCadeia = async (primeiro, acharSeguinte) => {
    /** @type {Map<number, DataView>} */
    const lidos = new Map();
    for (let numero = primeiro; numero !== FIM_DA_CADEIA;) {
      // Uma cadeia que volta a um setor já lido não acabaria nunca.
      if (lidos.has(numero)) throw new ArquivoRecusado("corrompido");
      if ((lidos.size + 1) * bytesDoSetor > limites.bytesPorParteDeEstrutura) {
        throw new ArquivoRecusado("limite");
      }
      const setor = await lerSetor(numero);
      lidos.set(numero, setor);
      numero = await acharSeguinte(setor, numero);
    }
    return [...lidos.values()];
  };

  // 1. Onde está cada setor da tabela.
  const ouFim = (/** @type {number} */ numero) => (numero === SEM_USO ? FIM_DA_CADEIA : numero);
  const ultimo = bytesDoSetor - 4;
  const extensao = await lerCadeia(ouFim(cabecalho.getUint32(68, true)), (setor) =>
    ouFim(setor.getUint32(ultimo, true)),
  );
  const daTabela = [
    ...lerNumeros(cabecalho, INICIO_DA_LISTA_DA_TABELA),
    // O último número de cada setor da extensão é o endereço do seguinte.
    ...extensao.flatMap((setor) => lerNumeros(setor).slice(0, -1)),
  ];

  // 2. O diretório, setor por setor, pela tabela.
  return lerCadeia(cabecalho.getUint32(48, true), async (_, numero) => {
    const parte = await lerSetor(daTabela[Math.floor(numero / numerosPorSetor)]);
    return parte.getUint32((numero % numerosPorSetor) * 4, true);
  });
};

/**
 * Lê os nomes que estão na raiz de um contêiner OLE.
 *
 * @param {Blob} blob O arquivo.
 * @param {Limites} limites Os limites da leitura.
 * @returns {Promise<string[]>} Os nomes, sem ordem definida.
 * @throws {ArquivoRecusado} `corrompido`, se o diretório não se lê até o fim; `limite`, se ele é
 *   maior do que o leitor guarda na memória.
 */
export const lerNomesDaRaiz = async (blob, limites) => {
  const setores = await lerDiretorio(blob, limites);
  const entradas = setores.flatMap((setor) =>
    Array.from(
      { length: setor.byteLength / BYTES_DA_ENTRADA },
      (_, i) => new DataView(setor.buffer, i * BYTES_DA_ENTRADA, BYTES_DA_ENTRADA),
    ),
  );

  const decodificador = new TextDecoder("utf-16le");
  const nomes = [];
  // A primeira entrada é a raiz. O que há nela é uma árvore: a raiz aponta para um dos itens, e
  // cada item, para dois vizinhos. Uma pasta aponta também para o que tem dentro, que não
  // interessa.
  const aVisitar = [entradas[0]?.getUint32(76, true)];
  const vistas = new Set();
  while (aVisitar.length > 0) {
    const indice = aVisitar.pop();
    const entrada = indice === undefined ? undefined : entradas[indice];
    // Sem vizinho, o número é maior que qualquer índice.
    if (!entrada || vistas.has(indice)) continue;
    vistas.add(indice);
    aVisitar.push(entrada.getUint32(68, true), entrada.getUint32(72, true));
    // O tamanho do nome conta o caractere nulo do fim.
    const bytesDoNome = Math.min(entrada.getUint16(64, true), BYTES_DO_NOME) - 2;
    nomes.push(
      decodificador.decode(
        new Uint8Array(entrada.buffer, entrada.byteOffset, Math.max(0, bytesDoNome)),
      ),
    );
  }
  return nomes;
};
