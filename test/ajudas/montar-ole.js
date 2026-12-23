/**
 * @file Ajuda dos testes do leitor: monta um contêiner OLE só com os nomes que ele guarda.
 *
 * É o que o leitor olha para dizer se o arquivo é um XLS antigo, um arquivo com senha ou outra
 * coisa. Os dados de cada item não existem: o arquivo não abre em programa nenhum.
 */

// @ts-check

const FIM_DA_CADEIA = 0xfffffffe;
const SEM_USO = 0xffffffff;
const NA_LISTA_DO_CABECALHO = 109;
const BYTES_DA_ENTRADA = 128;

// O que uma entrada do diretório é.
const PASTA = 1;
const ITEM = 2;
const RAIZ = 5;

/**
 * @typedef {object} OpcoesDoOle
 * @property {string[]} [dentro=[]] Os nomes guardados numa pasta, `ObjectPool`, e não na raiz.
 * @property {9 | 12} [expoente=9] O tamanho do setor, como potência de 2.
 * @property {number} [antes=0] Quantos setores de dados vêm antes do diretório. Com 14 mil, a
 *   tabela de setores já não cabe na lista do cabeçalho; com 31 mil, a extensão dela tem dois
 *   setores.
 * @property {number} [fimDaExtensao=0xfffffffe] O que marca o fim da extensão da lista.
 */

/**
 * @typedef {object} Ole
 * @property {Uint8Array<ArrayBuffer>} bytes O arquivo.
 * @property {number[]} setoresDoDiretorio Os setores do diretório, na ordem.
 * @property {(setor: number) => number} posicaoDoSetor Onde um setor começa.
 * @property {(setor: number) => number} posicaoNaTabela Onde a tabela diz o que vem depois dele.
 */

/**
 * Monta um contêiner OLE.
 *
 * @param {string[]} nomes Os nomes da raiz.
 * @param {OpcoesDoOle} [opcoes={}] O que foge do comum.
 * @returns {Ole} O arquivo e onde ficam as partes que um teste pode querer estragar.
 */
export const montarOle = (
  nomes,
  { dentro = [], expoente = 9, antes = 0, fimDaExtensao = FIM_DA_CADEIA } = {},
) => {
  const bytesDoSetor = 2 ** expoente;
  const porSetor = bytesDoSetor / 4;

  // --- As entradas do diretório ---
  const daRaiz = dentro.length > 0 ? [...nomes, "ObjectPool"] : nomes;
  const entradas = [
    { nome: "Root Entry", tipo: RAIZ },
    ...daRaiz.map((nome) => ({ nome, tipo: nome === "ObjectPool" ? PASTA : ITEM })),
    ...dentro.map((nome) => ({ nome, tipo: ITEM })),
  ].map((entrada) => ({ ...entrada, esquerda: SEM_USO, direita: SEM_USO, filho: SEM_USO }));
  /**
   * Liga entradas vizinhas numa árvore, com a do meio no alto.
   *
   * @param {number} primeira A primeira do trecho.
   * @param {number} depois A que vem depois da última.
   * @returns {number} A do alto.
   */
  const ligar = (primeira, depois) => {
    if (primeira >= depois) return SEM_USO;
    const meio = Math.floor((primeira + depois) / 2);
    Object.assign(entradas[meio] ?? {}, {
      esquerda: ligar(primeira, meio),
      direita: ligar(meio + 1, depois),
    });
    return meio;
  };
  Object.assign(entradas[0] ?? {}, { filho: ligar(1, daRaiz.length + 1) });
  if (dentro.length > 0) {
    Object.assign(entradas[daRaiz.length] ?? {}, {
      filho: ligar(daRaiz.length + 1, entradas.length),
    });
  }

  // --- O lugar de cada setor ---
  // O diretório fica em setores alternados, para só se achar o seguinte pela tabela.
  const quantosDoDiretorio = Math.ceil((entradas.length * BYTES_DA_ENTRADA) / bytesDoSetor);
  let daTabela = 0;
  let daExtensao = 0;
  let total = 0;
  for (let anterior = -1; anterior !== total;) {
    anterior = total;
    total = daTabela + daExtensao + antes + quantosDoDiretorio * 2;
    daTabela = Math.ceil(total / porSetor);
    daExtensao = Math.ceil(Math.max(0, daTabela - NA_LISTA_DO_CABECALHO) / (porSetor - 1));
  }
  const primeiroDoDiretorio = daTabela + daExtensao + antes;
  const setoresDoDiretorio = Array.from(
    { length: quantosDoDiretorio },
    (_, i) => primeiroDoDiretorio + i * 2,
  );

  const bytes = Buffer.alloc((total + 1) * bytesDoSetor);
  const posicaoDoSetor = (/** @type {number} */ setor) => (setor + 1) * bytesDoSetor;
  // A tabela ocupa os primeiros setores, em sequência.
  const posicaoNaTabela = (/** @type {number} */ setor) => posicaoDoSetor(0) + setor * 4;

  // --- O cabeçalho ---
  bytes.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  bytes.writeUInt16LE(expoente, 30);
  bytes.writeUInt32LE(daTabela, 44);
  bytes.writeUInt32LE(primeiroDoDiretorio, 48);
  bytes.writeUInt32LE(daExtensao > 0 ? daTabela : fimDaExtensao, 68);
  bytes.writeUInt32LE(daExtensao, 72);
  for (let i = 0; i < NA_LISTA_DO_CABECALHO; i += 1) {
    bytes.writeUInt32LE(i < daTabela ? i : SEM_USO, 76 + i * 4);
  }
  for (let i = 0; i < daExtensao; i += 1) {
    const inicio = posicaoDoSetor(daTabela + i);
    for (let j = 0; j < porSetor - 1; j += 1) {
      const setor = NA_LISTA_DO_CABECALHO + i * (porSetor - 1) + j;
      bytes.writeUInt32LE(setor < daTabela ? setor : SEM_USO, inicio + j * 4);
    }
    const seguinte = i + 1 < daExtensao ? daTabela + i + 1 : fimDaExtensao;
    bytes.writeUInt32LE(seguinte, inicio + (porSetor - 1) * 4);
  }

  // --- A tabela e o diretório ---
  setoresDoDiretorio.forEach((setor, i) => {
    bytes.writeUInt32LE(setoresDoDiretorio[i + 1] ?? FIM_DA_CADEIA, posicaoNaTabela(setor));
  });
  entradas.forEach(({ nome, tipo, esquerda, direita, filho }, indice) => {
    const porSetorDoDiretorio = bytesDoSetor / BYTES_DA_ENTRADA;
    const setor = setoresDoDiretorio[Math.floor(indice / porSetorDoDiretorio)] ?? 0;
    const inicio = posicaoDoSetor(setor) + (indice % porSetorDoDiretorio) * BYTES_DA_ENTRADA;
    bytes.write(nome, inicio, "utf16le");
    bytes.writeUInt16LE((nome.length + 1) * 2, inicio + 64);
    bytes.writeUInt8(tipo, inicio + 66);
    bytes.writeUInt32LE(esquerda, inicio + 68);
    bytes.writeUInt32LE(direita, inicio + 72);
    bytes.writeUInt32LE(filho, inicio + 76);
  });

  return { bytes: new Uint8Array(bytes), setoresDoDiretorio, posicaoDoSetor, posicaoNaTabela };
};
