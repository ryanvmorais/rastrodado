/**
 * @file O CRC-32, a soma de verificação que o ZIP guarda de cada parte.
 *
 * Nem todo byte trocado interrompe a descompactação: sem esta conta, o valor de uma célula mudaria
 * sem aviso. O navegador não a oferece pronta.
 */

// @ts-check

// O polinômio do padrão, com os bits na ordem inversa.
const POLINOMIO = 0xedb88320;

// Oito bytes por volta, com uma tabela para cada posição: byte a byte, a conta pesaria no tempo de
// leitura de uma planilha grande.
const BYTES_POR_VOLTA = 8;

// As oito tabelas, uma depois da outra, com 256 valores cada.
const TABELAS = new Uint32Array(BYTES_POR_VOLTA * 256);

/**
 * Lê um valor das tabelas.
 *
 * @param {number} tabela De 0 a 7: quantos bytes da volta vêm depois deste.
 * @param {number} byte O byte, sozinho ou com outros acima dele, que são ignorados.
 * @returns {number} O valor.
 */
const consultar = (tabela, byte) => TABELAS[tabela * 256 + (byte & 0xff)] ?? 0;

for (let byte = 0; byte < 256; byte += 1) {
  let valor = byte;
  for (let bit = 0; bit < 8; bit += 1) valor = (valor >>> 1) ^ (valor & 1 ? POLINOMIO : 0);
  TABELAS[byte] = valor;
}
for (let tabela = 1; tabela < BYTES_POR_VOLTA; tabela += 1) {
  for (let byte = 0; byte < 256; byte += 1) {
    const anterior = consultar(tabela - 1, byte);
    TABELAS[tabela * 256 + byte] = (anterior >>> 8) ^ consultar(0, anterior);
  }
}

/**
 * Soma mais bytes ao CRC-32 de uma parte.
 *
 * @param {number} anterior O CRC-32 do que veio antes; 0 no começo.
 * @param {Uint8Array} bytes Os próximos bytes.
 * @returns {number} O CRC-32 de tudo até aqui, sem sinal.
 */
export const somarCrc32 = (anterior, bytes) => {
  const visao = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Lidos com sinal, como o resultado do `^`: sem sinal, a conta sairia dos inteiros de 32 bits e
  // ficaria mais lenta.
  let crc = ~anterior;
  let i = 0;
  for (; i + BYTES_POR_VOLTA <= bytes.length; i += BYTES_POR_VOLTA) {
    const primeiros = crc ^ visao.getInt32(i, true);
    const ultimos = visao.getInt32(i + 4, true);
    crc =
      consultar(7, primeiros) ^
      consultar(6, primeiros >>> 8) ^
      consultar(5, primeiros >>> 16) ^
      consultar(4, primeiros >>> 24) ^
      consultar(3, ultimos) ^
      consultar(2, ultimos >>> 8) ^
      consultar(1, ultimos >>> 16) ^
      consultar(0, ultimos >>> 24);
  }
  for (; i < bytes.length; i += 1) crc = (crc >>> 8) ^ consultar(0, crc ^ visao.getUint8(i));
  return ~crc >>> 0;
};
