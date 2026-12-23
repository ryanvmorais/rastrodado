/**
 * @file A conta dos valores distintos.
 *
 * Cada valor vira um número, guardado numa tabela que só responde "já vi este?" e que é descartada
 * depois da contagem. O texto nunca é guardado: um `Set` com os textos daria a mesma resposta com
 * mais de três vezes a memória.
 */

// @ts-check

/**
 * @typedef {object} Contagem
 * @property {number} total Quantos.
 */

/**
 * @typedef {object} Distintos
 * @property {(numero: number) => void} guardar Guarda um valor, se ele ainda não foi visto.
 * @property {() => Contagem} contar Diz quantos já foram guardados.
 */

// As contas com bits só veem 32 deles: um número maior é tratado em duas partes.
const DOIS_A_32 = 2 ** 32;

// O valor inicial de um `Float64Array`. Nenhum valor vira zero: o documento de algarismos todos
// iguais não é aceito, um telefone não começa por zero, e os códigos são negativos.
const VAZIO = 0;

// Uma aba pode ter 16.384 colunas, e cada uma tem a sua tabela: ela começa pequena.
const LUGARES_INICIAIS = 16;

// Com a tabela mais cheia do que isto, achar um lugar livre passa a pedir muitas tentativas.
const OCUPACAO_MAXIMA = 0.7;

const SO_ALGARISMOS = /^\d+$/;

/**
 * Sorteia o que muda de uma análise para a outra.
 *
 * Sem o sorteio, um arquivo montado de propósito poderia trazer só valores que disputam o mesmo
 * lugar da tabela, e a contagem levaria horas.
 *
 * @returns {Uint32Array} Quatro números ímpares: multiplicar por um par perderia informação.
 */
export const sortearSementes = () =>
  crypto.getRandomValues(new Uint32Array(4)).map((semente) => semente | 1);

/**
 * Resume um texto num código de 53 bits, o que um número guarda sem arredondar.
 *
 * @param {string} texto O texto.
 * @param {Uint32Array} sementes As da análise.
 * @returns {number} O código, de 0 a 2^53 - 1. É muito raro dois textos terem o mesmo.
 */
const resumir = (texto, sementes) => {
  const [a = 1, b = 1, c = 1, d = 1] = sementes;
  let alto = a;
  let baixo = b;
  for (let posicao = 0; posicao < texto.length; posicao += 1) {
    const codigo = texto.charCodeAt(posicao);
    alto = Math.imul(alto ^ codigo, c);
    alto ^= alto >>> 15;
    baixo = Math.imul(baixo ^ codigo, d);
    baixo ^= baixo >>> 13;
  }
  return (alto >>> 11) * DOIS_A_32 + (baixo >>> 0);
};

/**
 * Transforma um documento, um e-mail ou um telefone num número.
 *
 * @param {string} valor O documento sem pontuação e com as letras em maiúsculas, o e-mail em
 *   minúsculas ou só os algarismos do telefone.
 * @param {Uint32Array} sementes As da análise.
 * @returns {number} Os próprios algarismos, exatos, ou o código do que tem letras. O código sai
 *   negativo, e por isso nunca é igual a um CNPJ só de algarismos.
 */
export const comoNumero = (valor, sementes) =>
  SO_ALGARISMOS.test(valor) ? Number(valor) : -1 - resumir(valor, sementes);

/**
 * Cria uma tabela de valores distintos.
 *
 * @param {Uint32Array} sementes As da análise.
 * @returns {Distintos} A tabela, vazia.
 */
export const criarDistintos = (sementes) => {
  const [a = 1, b = 1] = sementes;
  let lugares = new Float64Array(LUGARES_INICIAIS);
  let total = 0;

  /**
   * @param {number} numero O valor.
   * @returns {number} O lugar em que ele está ou, se é novo, o lugar livre em que ele entra.
   */
  const acharLugar = (numero) => {
    // Os documentos de uma planilha podem vir em sequência: a mistura os espalha pela tabela.
    let mistura = Math.imul(numero, a) + Math.imul(Math.floor(numero / DOIS_A_32), b);
    mistura = Math.imul(mistura ^ (mistura >>> 16), 0x85ebca6b);
    mistura ^= mistura >>> 13;
    // O tamanho é sempre uma potência de 2, e a máscara faz o papel do resto da divisão.
    const mascara = lugares.length - 1;
    let lugar = mistura & mascara;
    while (lugares[lugar] !== VAZIO && lugares[lugar] !== numero) lugar = (lugar + 1) & mascara;
    return lugar;
  };

  /**
   * Dobra a tabela.
   *
   * @returns {void}
   */
  const dobrar = () => {
    const antigos = lugares;
    lugares = new Float64Array(antigos.length * 2);
    for (const numero of antigos) {
      if (numero !== VAZIO) lugares[acharLugar(numero)] = numero;
    }
  };

  /** @type {Distintos["guardar"]} */
  const guardar = (numero) => {
    const lugar = acharLugar(numero);
    if (lugares[lugar] === numero) return;
    lugares[lugar] = numero;
    total += 1;
    if (total > lugares.length * OCUPACAO_MAXIMA) dobrar();
  };

  return { guardar, contar: () => ({ total }) };
};
