/**
 * @file Dos bytes de um CSV para texto: que codificação o arquivo usa e a leitura dele, aos poucos.
 *
 * O BOM decide, quando existe. Sem ele, bytes zero alternados indicam UTF-16, e o arquivo inteiro é
 * conferido como UTF-8 antes da primeira linha: o primeiro acento pode estar na última. O que não é
 * UTF-8 é Windows-1252. O texto sai em pedaços do tamanho em que o sistema entrega os bytes; um
 * caractere dividido entre dois pedaços sai inteiro no segundo.
 */

// @ts-check

import { FalhaDeLeitura } from "../avisos.js";

/** @typedef {"utf-8" | "utf-16le" | "utf-16be" | "windows-1252"} Codificacao */

// A marca que alguns programas gravam no começo do arquivo para dizer a codificação dele.
/** @type {{ codificacao: Codificacao, bytes: number[] }[]} */
const BOMS = [
  { codificacao: "utf-8", bytes: [0xef, 0xbb, 0xbf] },
  { codificacao: "utf-16le", bytes: [0xff, 0xfe] },
  { codificacao: "utf-16be", bytes: [0xfe, 0xff] },
];

// O começo que decide entre UTF-16 e o resto: algumas linhas, já que cada uma tem letras, dígitos e
// separadores de sobra para os zeros aparecerem.
const BYTES_DO_COMECO = 4_096;

// O decodificador põe este caractere no lugar do que não entende. O arquivo também pode trazê-lo já
// escrito, de uma conversão anterior: esse foi lido, e não conta como ilegível.
const SUBSTITUTO = "\uFFFD";
/** @type {Record<Codificacao, number[]>} */
const BYTES_DO_SUBSTITUTO = {
  "utf-8": [0xef, 0xbf, 0xbd],
  "utf-16le": [0xfd, 0xff],
  "utf-16be": [0xff, 0xfd],
  // Não tem o caractere, e nenhum byte fica sem tradução.
  "windows-1252": [],
};

/**
 * Diz se os bytes de uma posição são os esperados.
 *
 * @param {Uint8Array} bytes Onde procurar.
 * @param {number} inicio A posição do primeiro.
 * @param {number[]} esperados Os bytes, na ordem.
 * @returns {boolean} `false` também se eles acabam antes.
 */
const temEm = (bytes, inicio, esperados) =>
  esperados.every((byte, indice) => bytes[inicio + indice] === byte);

/**
 * Junta pedaços de bytes num só.
 *
 * @param {Uint8Array[]} pedacos Os pedaços, na ordem.
 * @returns {Uint8Array} Os bytes de todos.
 */
const juntar = (pedacos) => {
  const junto = new Uint8Array(pedacos.reduce((total, { length }) => total + length, 0));
  let posicao = 0;
  for (const pedaco of pedacos) {
    junto.set(pedaco, posicao);
    posicao += pedaco.length;
  }
  return junto;
};

// --- Leitura dos bytes ---

/**
 * Entrega os bytes do arquivo, pedaço por pedaço.
 *
 * Quem para no meio cancela a leitura, e o sistema libera o arquivo.
 *
 * @param {Blob} blob O arquivo.
 * @returns {AsyncGenerator<Uint8Array, void, undefined>} Os pedaços.
 * @throws {FalhaDeLeitura} `leitura-interrompida`, se o sistema deixa de entregar os bytes.
 */
async function* lerBytes(blob) {
  // Pelo `getReader`, e não por `for await`: nem todo navegador atendido percorre um fluxo assim.
  const leitor = blob.stream().getReader();
  try {
    for (;;) {
      const { done, value } = await leitor.read().catch(() => {
        throw new FalhaDeLeitura("leitura-interrompida");
      });
      if (done) return;
      yield value;
    }
  } finally {
    // Num fluxo que já falhou, o cancelamento repete o erro, que a leitura acima já tratou.
    await leitor.cancel().catch(() => {});
  }
}

// --- Descoberta ---

/**
 * Descobre um UTF-16 sem BOM pelos bytes zero.
 *
 * Quase todo caractere de um texto em português cabe num byte, e o outro do par é zero: o segundo,
 * se o byte menor vem antes.
 *
 * @param {Uint8Array} comeco O começo do arquivo.
 * @returns {Codificacao | null} `null` se os zeros não se alternam. Um arquivo com zeros espalhados
 *   não é texto, e quem decide o formato o recusa.
 */
const utf16PelosZeros = (comeco) => {
  const zeros = [0, 0];
  comeco.forEach((byte, indice) => {
    if (byte === 0) zeros[indice % 2] = (zeros[indice % 2] ?? 0) + 1;
  });
  const [nosPrimeiros = 0, nosSegundos = 0] = zeros;
  const metade = comeco.length / 4;
  if (nosPrimeiros === 0 && nosSegundos > metade) return "utf-16le";
  if (nosSegundos === 0 && nosPrimeiros > metade) return "utf-16be";
  return null;
};

/**
 * Descobre a codificação de um arquivo de texto.
 *
 * Sem BOM nem sinal de UTF-16, lê o arquivo até o fim ou até o primeiro byte que não é UTF-8.
 *
 * @param {Blob} blob O arquivo.
 * @returns {Promise<Codificacao>} A codificação. Se o sistema para de entregar os bytes, vale o que
 *   se viu até ali: a leitura seguinte para no mesmo ponto e avisa.
 */
export const descobrirCodificacao = async (blob) => {
  const estrito = new TextDecoder("utf-8", { fatal: true });
  /**
   * @param {Uint8Array} [pedaco] Os próximos bytes; nenhum, no fim do arquivo.
   * @returns {boolean} `true` se tudo até aqui é UTF-8.
   */
  const aindaEUtf8 = (pedaco) => {
    try {
      estrito.decode(pedaco, { stream: pedaco !== undefined });
      return true;
    } catch {
      return false;
    }
  };

  const bytes = lerBytes(blob);
  let interrompida = false;
  /** @returns {Promise<Uint8Array | null>} Os próximos bytes; `null` se não há mais. */
  const proximo = async () => {
    try {
      return (await bytes.next()).value ?? null;
    } catch {
      interrompida = true;
      return null;
    }
  };

  try {
    /** @type {Uint8Array[]} */
    const doComeco = [];
    let tamanho = 0;
    let pedaco = await proximo();
    while (pedaco && tamanho < BYTES_DO_COMECO) {
      doComeco.push(pedaco);
      tamanho += pedaco.length;
      pedaco = await proximo();
    }
    const comeco = juntar(doComeco);
    const bom = BOMS.find((candidato) => temEm(comeco, 0, candidato.bytes));
    const indicada = bom?.codificacao ?? utf16PelosZeros(comeco);
    if (indicada) return indicada;

    if (!aindaEUtf8(comeco)) return "windows-1252";
    for (; pedaco; pedaco = await proximo()) if (!aindaEUtf8(pedaco)) return "windows-1252";
    // Um caractere cortado no fim do arquivo não é UTF-8; cortado pela interrupção, não se sabe.
    return interrompida || aindaEUtf8() ? "utf-8" : "windows-1252";
  } finally {
    await bytes.return();
  }
};

// --- Leitura do texto ---

/**
 * Cria a contagem dos caracteres que a codificação não explica.
 *
 * @param {Codificacao} codificacao A do arquivo.
 * @returns {(bytes: Uint8Array, texto: string) => number} Recebe cada pedaço, com o texto que saiu
 *   dele, e devolve quantos são ilegíveis.
 */
const criarContagemDeIlegiveis = (codificacao) => {
  const escrito = BYTES_DO_SUBSTITUTO[codificacao];
  const passo = codificacao === "utf-8" ? 1 : 2;
  // Um substituto escrito no arquivo pode estar dividido entre dois pedaços.
  let sobra = new Uint8Array(0);

  return (bytes, texto) => {
    const junto = juntar([sobra, bytes]);
    // No UTF-16 a sobra é o byte sem par, para os pares seguirem alinhados.
    sobra = junto.slice(passo === 1 ? -2 : junto.length - (junto.length % 2));

    let ilegiveis = texto.split(SUBSTITUTO).length - 1;
    if (ilegiveis === 0) return 0;
    for (let i = 0; i < junto.length; i += passo) if (temEm(junto, i, escrito)) ilegiveis -= 1;
    return ilegiveis;
  };
};

/**
 * Entrega o texto do arquivo, pedaço por pedaço, sem o BOM.
 *
 * @param {Blob} blob O arquivo.
 * @param {Codificacao} codificacao A codificação dele.
 * @param {(quantidade: number) => void} aoAcharIlegiveis Recebe quantos caracteres de um pedaço não
 *   puderam ser lidos. No texto, cada um sai como U+FFFD.
 * @returns {AsyncGenerator<string, void, undefined>} Os pedaços, nenhum deles vazio.
 * @throws {FalhaDeLeitura} `leitura-interrompida`, se o sistema deixa de entregar os bytes.
 */
export async function* lerTexto(blob, codificacao, aoAcharIlegiveis) {
  const decodificador = new TextDecoder(codificacao);
  const contarIlegiveis = criarContagemDeIlegiveis(codificacao);

  for await (const bytes of lerBytes(blob)) {
    const texto = decodificador.decode(bytes, { stream: true });
    const ilegiveis = contarIlegiveis(bytes, texto);
    if (ilegiveis > 0) aoAcharIlegiveis(ilegiveis);
    if (texto !== "") yield texto;
  }
  // O que resta é um caractere cortado no fim do arquivo.
  const resto = decodificador.decode();
  if (resto !== "") {
    aoAcharIlegiveis(1);
    yield resto;
  }
}
