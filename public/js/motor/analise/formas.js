/**
 * @file As formas de cada tipo de dado procurado, numa célula inteira, no meio de um texto e no
 * nome de uma coluna.
 *
 * Diz o que um valor sozinho pode ser. Se ele é mesmo daquele tipo, quem decide é o `coluna.js`: um
 * número qualquer também passa no cálculo do CPF, cerca de 1 vez em 100.
 *
 * O CPF mascarado é um tipo à parte: sem todos os algarismos, não há o que conferir nem comparar.
 */

// @ts-check

import { cnpjValido, cpfValido } from "../digitos.js";
import { ZEROS_DO_CNPJ, ZEROS_DO_CPF } from "./limites.js";
import { comSinaisDoTeclado } from "./sinais.js";

/** @typedef {"cpf" | "cpf-mascarado" | "cnpj" | "email" | "telefone"} Tipo */

/**
 * Os tipos em que dois valores podem ser comparados. No CPF mascarado, os algarismos à vista podem
 * ser os mesmos em mais de uma pessoa.
 *
 * @typedef {Exclude<Tipo, "cpf-mascarado">} TipoComDistintos
 */

/**
 * @typedef {object} Dado
 * @property {Tipo} tipo O tipo que tem esta forma.
 * @property {string} valor O documento sem pontuação e com as letras em maiúsculas, o e-mail em
 *   minúsculas ou o telefone só com o DDD e o número: duas escritas do mesmo dado dão um valor só.
 * @property {boolean} solto `true` se a escrita não diz o que ele é: o documento e o telefone sem
 *   pontuação, e o telefone sem DDD. O CPF mascarado e o e-mail nunca são soltos.
 * @property {boolean} inteiro `true` se ocupa a célula inteira.
 * @property {boolean} confere Se os dígitos verificadores são os certos; sempre `true` nos tipos
 *   que não os têm à vista, e por isso não têm como ser conferidos.
 * @property {boolean} recuperado `true` se só confere com os zeros à esquerda de volta.
 */

/**
 * Um dado com o lugar dele, para comparar duas leituras do mesmo texto.
 *
 * @typedef {Dado & { inicio: number, fim: number }} DadoNoTexto
 */

/**
 * Os tipos que a análise procura, na ordem em que saem no resultado.
 *
 * @type {readonly Tipo[]}
 */
export const PROCURADOS = Object.freeze(["cpf", "cpf-mascarado", "cnpj", "email", "telefone"]);

/**
 * Tira a pontuação de um documento.
 *
 * @param {string} texto O documento.
 * @returns {string} Só os algarismos e as letras, em maiúsculas.
 */
const semPontuacao = (texto) => texto.replace(/[ .,/-]/g, "").toUpperCase();

// Os sinais que escondem um algarismo do CPF.
const SINAIS_DA_MASCARA = "*xX•";
const POSICAO_MASCARADA = String.raw`[\d${SINAIS_DA_MASCARA}]`;
const ESCONDIDAS = new RegExp(`[${SINAIS_DA_MASCARA}]`, "g");

// Só os verificadores escondidos, que se calculam com os outros nove: esconde menos do que qualquer
// outra máscara.
const SO_SEM_VERIFICADORES = new RegExp(String.raw`^\d{9}[${SINAIS_DA_MASCARA}]{2}$`);

// Nas outras, com menos do que isto escondido ou à vista, a escrita não basta: uma medida como
// "100x100x100" também tem 11 posições.
const MENOR_PARTE_DA_MASCARA = 3;

/**
 * Diz se um trecho com as posições de um CPF está mesmo mascarado.
 *
 * @param {string} trecho O trecho, com ou sem pontuação.
 * @returns {boolean} `true` se há posições escondidas e algarismos à vista em número suficiente.
 */
const estaMascarado = (trecho) =>
  SO_SEM_VERIFICADORES.test(semPontuacao(trecho)) ||
  ((trecho.match(ESCONDIDAS)?.length ?? 0) >= MENOR_PARTE_DA_MASCARA &&
    (trecho.match(/\d/g)?.length ?? 0) >= MENOR_PARTE_DA_MASCARA);

// ---------------------------------------------------------------------------
// NUMA CÉLULA
// ---------------------------------------------------------------------------

const TAMANHO_DO_CPF = 11;
const TAMANHO_DO_CNPJ = 14;

// O CPF que perdeu os zeros e o telefone sem DDD são as mais curtas das formas com algarismos: uma
// célula menor nem chega aos padrões delas.
const MENOR_FORMA = TAMANHO_DO_CPF - ZEROS_DO_CPF;

// Marcado, com o hífen antes dos verificadores. Digitado à mão, o ponto também vira espaço.
const CPF_MARCADO = String.raw`\d{3}[. ]?\d{3}[. ]?\d{3}-\d{2}`;

// Marcado, com a barra ou com o hífen antes dos verificadores. A pontuação já diz o que ele é, e
// por isso a letra minúscula também vale.
const POSICAO = "[0-9A-Za-z]";
const RAIZ_DO_CNPJ = String.raw`${POSICAO}{2}\.?${POSICAO}{3}\.?${POSICAO}{3}`;
const CNPJ_MARCADO = String.raw`${RAIZ_DO_CNPJ}(?:/${POSICAO}{4}-?|${POSICAO}{4}-)\d{2}`;

// O CNPJ digitado à mão: a vírgula ou o espaço no lugar do ponto ou junto dele, e o mesmo no hífen.
// Com três grupos antes da barra, a escrita ainda diz o que ele é.
const CNPJ_MAL_DIGITADO = String.raw`\d{2}[., ]{1,2}\d{3}[., ]{1,2}\d{3}/\d{4} ?-? ?\d{2}`;

// Com a pontuação completa, nem a palavra emendada deixa dúvida: falta o espaço depois de "CPF", ou
// o sistema de origem cortou o nome da pessoa.
const PONTUACAO_COMPLETA = String.raw`\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}`;

// Um dado colado a um destes é pedaço de outra coisa. As letras são as do português, sem o "ª" e o
// "º": o segundo vem colado ao número em "nº".
const LETRAS = "A-Za-zÀ-ÖØ-öø-ÿ";
const COLADO = `[0-9${LETRAS}]`;

// O ponto entre algarismos faz dos dois lados um número só. A vírgula não faz, porque um número com
// hífen não tem casas decimais: ela separa os documentos de uma lista.
const MARCADOS = new RegExp(
  String.raw`(?<!${COLADO}|\d\.)(?:${CPF_MARCADO}|${CNPJ_MARCADO}|${CNPJ_MAL_DIGITADO})(?!${COLADO}|\.\d)` +
    String.raw`|(?<!\d|\d\.)(?:${PONTUACAO_COMPLETA})(?!\d|\.\d)`,
  "g",
);

// Com letras e sem a barra, o hífen não basta no meio de um texto: "2024NE000123-45" é o número de
// uma nota de empenho, e um em cada 100 passa no cálculo.
const LETRAS_SEM_BARRA = /^[^/]*[A-Za-z][^/]*$/;

// Sem pontuação, a vírgula pode ser a das casas decimais. Ela só separa uma lista se tem 11
// algarismos ou mais de cada lado: uma planilha não guarda um número com tantos.
const ANTES_DO_SOLTO = String.raw`(?<!${COLADO}|\d\.|(?<!\d{10})\d,)`;
const DEPOIS_DO_SOLTO = String.raw`(?!${COLADO}|\.\d|,\d(?!\d{10}))`;

// Só com espaços, o documento não tem nenhuma marca: também pode ser uma sequência de números.
const COM_ESPACOS = String.raw`\d{3} \d{3} \d{3} {1,2}\d{2}|\d{2} \d{3} \d{3} \d{4} {1,2}\d{2}`;

// Emendado a uma palavra ou a um nome, o número ainda é um documento. Uma ou duas letras são o
// prefixo de um código, ou o pedaço de um identificador que as mistura com algarismos.
const PALAVRA = `[${LETRAS}]{3}`;
const SOLTOS = new RegExp(
  String.raw`${ANTES_DO_SOLTO}[0-9A-Z]{12}\d{2}${DEPOIS_DO_SOLTO}` +
    String.raw`|(?:${ANTES_DO_SOLTO}|(?<=${PALAVRA}))(?:\d{11}|\d{14}|${COM_ESPACOS})(?:${DEPOIS_DO_SOLTO}|(?=${PALAVRA}))`,
  "g",
);

// "CPF" e os 11 algarismos somam as 14 posições de um CNPJ com letras.
const SIGLA_E_CPF = /^[A-Z]{3}\d{11}$/;

// Um sinal da máscara está no lugar de um algarismo, e por isso também é fronteira.
const COLADO_A_MASCARA = `${COLADO}|[${SINAIS_DA_MASCARA}]`;
const TRES_POSICOES = `${POSICAO_MASCARADA}{3}`;
const CPF_MASCARADO = String.raw`${TRES_POSICOES}\.?${TRES_POSICOES}\.?${TRES_POSICOES}-${POSICAO_MASCARADA}{2}`;
const MASCARADOS = new RegExp(
  String.raw`(?<!${COLADO_A_MASCARA}|\d\.)${CPF_MASCARADO}(?!${COLADO_A_MASCARA}|\.\d)`,
  "g",
);

// Sem pontuação, só na célula inteira: no meio de um texto, pode ser parte de um código.
const MASCARADO_SEM_PONTUACAO = new RegExp(`^${POSICAO_MASCARADA}{${TAMANHO_DO_CPF}}$`);

// Cada parte do endereço tem o tamanho máximo que o padrão do e-mail lhe dá, e oito níveis de
// domínio são mais do que se usa: sem um máximo, uma célula de milhões de caracteres travaria a
// busca. As letras com acento valem, porque um domínio ".br" pode tê-las.
const PARTE_DO_DOMINIO = String.raw`${COLADO}(?:[0-9${LETRAS}-]{0,61}${COLADO})?`;
const EMAILS = new RegExp(
  String.raw`(?<!${COLADO}|_)(?:${COLADO}|_)[0-9${LETRAS}._%+-]{0,63}@(?:${PARTE_DO_DOMINIO}\.){1,8}[A-Za-z]{2,63}(?!${COLADO})`,
  "g",
);

// Os DDDs que existem. É o que mais separa um telefone de um código do mesmo tamanho.
const DDD = "(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])";

// O que se escreve entre as partes de um telefone, também o hífen entre espaços.
const ENTRE_PARTES = "(?: ?[.-] ?| {0,2})";
const CELULAR = String.raw`9${ENTRE_PARTES}\d{4}${ENTRE_PARTES}\d{4}`;
// O primeiro algarismo de um fixo vai de 2 a 5; de 6 a 9, é um celular de antes do nono dígito.
const FIXO = String.raw`[2-5]\d{3}${ENTRE_PARTES}\d{4}`;
const FIXO_OU_CELULAR_ANTIGO = String.raw`[2-9]\d{3}${ENTRE_PARTES}\d{4}`;
const NUMERO = `(?:${CELULAR}|${FIXO_OU_CELULAR_ANTIGO})`;

// Com o DDD, no meio de um texto ou não. O hífen junto de outro algarismo faz do trecho um pedaço
// de um código maior: sem essa fronteira, os verificadores de um CPF passariam por DDD. O parêntese
// do 55 só vale com o par: o que abre a lista de pontos de um mapa não é marca de telefone.
const COM_DDD = String.raw`(?:(?:\(\+?55\)|\+?55)${ENTRE_PARTES})?(?:\(0?${DDD}\)|0?${DDD})${ENTRE_PARTES}${NUMERO}`;
const TELEFONES = new RegExp(String.raw`(?<!${COLADO}|\d[.-])${COM_DDD}(?!${COLADO}|[.-]\d)`, "g");

// O que diz que é um telefone, e não um código: os parênteses, o hífen ou o "+" do código do país.
const MARCA_DE_TELEFONE = /[(+-]/;

// No meio de um texto, o hífen não basta se o DDD está colado ao número: "Convênio 113333-4444" é
// um código. Sem os parênteses e sem o "+", nada mais diz que é um telefone.
const DDD_COLADO = new RegExp(`^(?:55${ENTRE_PARTES})?0?${DDD}${NUMERO}$`);

// Sem marca nenhuma, só na célula inteira, e sem o celular antigo: quanto mais larga a forma, mais
// códigos de 10 algarismos cabem nela.
const TELEFONE_SOLTO = new RegExp(
  `^(?:55${ENTRE_PARTES})?${DDD}${ENTRE_PARTES}(?:${CELULAR}|${FIXO})$`,
);
const TELEFONE_SEM_DDD = new RegExp(`^${NUMERO}$`);

// O que vem depois de um telefone e não é outro. Em "3333-4444/5555", o segundo número do mesmo
// lugar só traz o final; em "3333-4444 (ramal 55)", o que segue é da mesa, e não da linha.
const OUTRO_FINAL = String.raw`/\d{4}`;
const RAMAL = String.raw` ?[,-]? ?\(?(?:ramal|r)\.? ?:? ?\d{1,5}\)?`;
const COM_SOBRA = new RegExp(`^(${COM_DDD}|${NUMERO})(?:${OUTRO_FINAL}|${RAMAL})$`, "i");

// O código do país e o zero que se disca antes do DDD. Com menos de 10 algarismos depois dele, o
// "55" do começo é um DDD.
const PREFIXOS_DO_TELEFONE = /^(?:55(?=\d{10}))?0?/;

const SO_ALGARISMOS = /^\d+$/;

/** @type {readonly DadoNoTexto[]} */
const NENHUM = Object.freeze([]);

/**
 * Acha os trechos de um texto que têm uma forma.
 *
 * @param {string} texto O texto.
 * @param {RegExp} padrao A forma, com a marca `g`.
 * @returns {{ trecho: string, inicio: number }[]} Os trechos, na ordem do texto.
 */
const acharTrechos = (texto, padrao) =>
  // Quase sempre não há nenhum, e a busca simples custa menos do que a que dá a posição.
  texto.search(padrao) === -1
    ? []
    : Array.from(texto.matchAll(padrao), ({ 0: trecho, index }) => ({ trecho, inicio: index }));

/**
 * Devolve a um número curto os zeros à esquerda que a planilha apagou.
 *
 * @param {string} texto A célula inteira.
 * @returns {DadoNoTexto | null} O documento; `null` se o número não confere nem com os zeros.
 */
const devolverZeros = (texto) => {
  const ehCpf = texto.length < TAMANHO_DO_CPF;
  const tamanho = ehCpf ? TAMANHO_DO_CPF : TAMANHO_DO_CNPJ;
  const faltam = tamanho - texto.length;
  if (faltam < 1 || faltam > (ehCpf ? ZEROS_DO_CPF : ZEROS_DO_CNPJ)) return null;
  if (!SO_ALGARISMOS.test(texto)) return null;
  const valor = texto.padStart(tamanho, "0");
  if (!(ehCpf ? cpfValido(valor) : cnpjValido(valor))) return null;
  return {
    tipo: ehCpf ? "cpf" : "cnpj",
    valor,
    solto: true,
    inteiro: true,
    confere: true,
    recuperado: true,
    inicio: 0,
    fim: texto.length,
  };
};

/**
 * Acha os CPFs mascarados de uma célula.
 *
 * @param {string} texto A célula inteira.
 * @returns {DadoNoTexto[]} Os CPFs, com a máscara.
 */
const acharMascarados = (texto) => {
  const trechos = MASCARADO_SEM_PONTUACAO.test(texto)
    ? [{ trecho: texto, inicio: 0 }]
    : acharTrechos(texto, MASCARADOS);
  const mascarados = trechos.filter(({ trecho }) => estaMascarado(trecho));
  return mascarados.map(({ trecho, inicio }) => ({
    tipo: "cpf-mascarado",
    valor: semPontuacao(trecho),
    solto: false,
    inteiro: trecho.length === texto.length,
    confere: true,
    recuperado: false,
    inicio,
    fim: inicio + trecho.length,
  }));
};

/**
 * Acha tudo o que tem a forma de um documento numa célula.
 *
 * @param {string} texto O valor, sem espaços nas pontas.
 * @returns {readonly DadoNoTexto[]} Os documentos, também os que não conferem: é a proporção deles
 *   que diz se os outros são coincidência. O que perdeu os zeros só vem se confere.
 */
const acharDocumentos = (texto) => {
  if (texto.length < MENOR_FORMA) return NENHUM;
  const recuperado = devolverZeros(texto);
  if (recuperado) return [recuperado];
  if (texto.length < TAMANHO_DO_CPF) return NENHUM;
  const marcados = acharTrechos(texto, MARCADOS).filter(
    ({ trecho }) => trecho.length === texto.length || !LETRAS_SEM_BARRA.test(trecho),
  );
  const soltos = acharTrechos(texto, SOLTOS);
  const mascarados = acharMascarados(texto);
  if (marcados.length === 0 && soltos.length === 0) return mascarados;

  /**
   * @param {{ trecho: string, inicio: number }} achado O que casou com uma das formas.
   * @param {boolean} solto Se ele está sem pontuação.
   * @returns {DadoNoTexto} O documento.
   */
  const descrever = ({ trecho: casado, inicio }, solto) => {
    // Se o CNPJ com letras confere, as três primeiras são dele, e não uma palavra.
    const temPalavra = solto && SIGLA_E_CPF.test(casado) && !cnpjValido(casado);
    const trecho = temPalavra ? casado.slice(-TAMANHO_DO_CPF) : casado;
    const valor = semPontuacao(trecho);
    const ehCpf = valor.length === TAMANHO_DO_CPF;
    return {
      tipo: ehCpf ? "cpf" : "cnpj",
      valor,
      solto,
      inteiro: trecho.length === texto.length,
      confere: ehCpf ? cpfValido(valor) : cnpjValido(valor),
      recuperado: false,
      inicio: inicio + casado.length - trecho.length,
      fim: inicio + casado.length,
    };
  };
  return [
    ...marcados.map((achado) => descrever(achado, false)),
    ...soltos.map((achado) => descrever(achado, true)),
    ...mascarados,
  ];
};

/**
 * Descreve um telefone.
 *
 * @param {{ trecho: string, inicio: number }} achado O telefone, com ou sem pontuação.
 * @param {boolean} solto Se a escrita não basta para dizer que é um.
 * @param {boolean} inteiro Se ele ocupa a célula inteira.
 * @returns {DadoNoTexto} O telefone, sem o código do país e sem o zero que se disca antes do DDD.
 */
const descreverTelefone = ({ trecho, inicio }, solto, inteiro) => {
  const valor = trecho.replace(/\D/g, "").replace(PREFIXOS_DO_TELEFONE, "");
  return {
    tipo: "telefone",
    valor,
    solto,
    inteiro,
    confere: true,
    recuperado: false,
    inicio,
    fim: inicio + trecho.length,
  };
};

/**
 * Diz se um trecho com a forma de um telefone tem uma marca que só um telefone tem.
 *
 * @param {string} trecho O trecho.
 * @param {boolean} inteiro Se ele ocupa a célula inteira.
 * @returns {boolean} `true` se há parênteses, hífen ou o "+" do código do país; no meio de um
 *   texto, o hífen só vale com o DDD separado do número.
 */
const estaMarcado = (trecho, inteiro) =>
  MARCA_DE_TELEFONE.test(trecho) && (inteiro || !DDD_COLADO.test(trecho));

/**
 * Acha os documentos e os telefones de uma célula.
 *
 * @param {string} texto O valor, sem os e-mails.
 * @param {boolean} semDddTambem Se um número sem DDD também pode ser telefone.
 * @returns {readonly DadoNoTexto[]} Os dados. Só a célula que é, inteira, um número pode trazer duas
 *   leituras do mesmo trecho, a do documento e, depois dela, a do telefone.
 */
const acharNumeros = (texto, semDddTambem) => {
  if (texto.length < MENOR_FORMA) return NENHUM;
  /**
   * @param {string} trecho Um trecho da célula.
   * @returns {boolean} Se ele é a célula inteira.
   */
  const ehInteiro = (trecho) => trecho.length === texto.length;
  const marcados = acharTrechos(texto, TELEFONES).filter(({ trecho }) =>
    estaMarcado(trecho, ehInteiro(trecho)),
  );
  if (marcados.length > 0) {
    // Em "+55 11987654321", os 11 algarismos do fim não são outro número. Os espaços guardam o lugar
    // do telefone, para o que vem depois dele ficar na mesma posição.
    const resto = texto.replace(TELEFONES, (trecho) =>
      estaMarcado(trecho, ehInteiro(trecho)) ? " ".repeat(trecho.length) : trecho,
    );
    return [
      ...acharDocumentos(resto),
      ...marcados.map((achado) => descreverTelefone(achado, false, ehInteiro(achado.trecho))),
    ];
  }
  const documentos = acharDocumentos(texto);
  return TELEFONE_SOLTO.test(texto) || (semDddTambem && TELEFONE_SEM_DDD.test(texto))
    ? [...documentos, descreverTelefone({ trecho: texto, inicio: 0 }, true, true)]
    : documentos;
};

// Procurar isto antes custa menos do que o padrão inteiro em cada célula.
const HIFEN_COM_ESPACO = / -|- /;

// O hífen do CPF entre espaços. Só os pontos dizem que os dois lados são um número só: sem eles,
// pode ser um código e, depois do traço, outro número.
const CPF_COM_HIFEN_ESPACADO = new RegExp(
  String.raw`(?<!${COLADO}|\d\.)\d{3}\.\d{3}\.\d{3}(?: - ?|- )\d{2}(?!${COLADO}|\.\d)`,
  "g",
);

/**
 * Acha os CPFs que têm o hífen entre espaços.
 *
 * @param {string} texto O texto, com os sinais do teclado.
 * @returns {readonly DadoNoTexto[]} Os CPFs, também os que não conferem.
 */
const acharCpfsComHifenEspacado = (texto) =>
  HIFEN_COM_ESPACO.test(texto)
    ? acharTrechos(texto, CPF_COM_HIFEN_ESPACADO).map(({ trecho, inicio }) => ({
        tipo: "cpf",
        valor: semPontuacao(trecho),
        solto: false,
        inteiro: trecho.length === texto.length,
        confere: cpfValido(semPontuacao(trecho)),
        recuperado: false,
        inicio,
        fim: inicio + trecho.length,
      }))
    : NENHUM;

/**
 * Junta duas leituras do mesmo texto, com cada trecho dele numa leitura só.
 *
 * Num trecho que as duas leram de modos diferentes, fica o dado que confere. Entre dois assim, o que
 * tem pontuação: o outro a coluna ainda pode recusar, e não sobraria nenhum. O telefone que começa
 * dentro de um documento com pontuação perde para ele, porque o DDD são os verificadores. No que
 * ainda empata, fica o mais longo, que explica mais algarismos.
 *
 * @param {number} tamanho O do texto.
 * @param {(readonly DadoNoTexto[])[]} leituras As leituras; no empate, fica o da primeira.
 * @param {readonly DadoNoTexto[]} duvidosos Os que só valem onde não há outro que confere e tem
 *   pontuação.
 * @returns {Set<DadoNoTexto>} Os dados que ficam.
 */
const escolherPorTrecho = (tamanho, leituras, duvidosos) => {
  // Um byte por posição do texto. Assim o custo cresce com o tamanho dele, e não com o quadrado dos
  // dados: uma célula pode ter dezenas de milhares.
  const dentroDeDocumento = new Uint8Array(tamanho);
  for (const { tipo, solto, confere, inicio, fim } of leituras.flat()) {
    if (confere && !solto && tipo !== "telefone") dentroDeDocumento.fill(1, inicio + 1, fim);
  }
  /**
   * @param {DadoNoTexto} dado O dado.
   * @returns {number} O peso dele, o maior primeiro.
   */
  const pesar = ({ tipo, solto, confere, inicio }) => {
    if (!confere) return 0;
    if (solto) return 1;
    return tipo === "telefone" && dentroDeDocumento[inicio] === 1 ? 2 : 4;
  };
  const candidatos = [
    ...leituras.flatMap((dados, indice) =>
      dados.map((dado) => ({ dado, leitura: indice + 1, peso: pesar(dado) })),
    ),
    ...duvidosos.map((dado) => ({
      dado,
      leitura: leituras.length + 1,
      peso: dado.confere ? 3 : 0,
    })),
  ].sort(
    (um, outro) =>
      outro.peso - um.peso || outro.dado.fim - outro.dado.inicio - (um.dado.fim - um.dado.inicio),
  );
  const donos = new Uint8Array(tamanho);
  /** @type {Set<DadoNoTexto>} */
  const aceitos = new Set();
  for (const { dado, leitura } of candidatos) {
    const trecho = donos.subarray(dado.inicio, dado.fim);
    // Na mesma leitura, os dois ficam: o número que é documento ou telefone vem com os dois.
    if (trecho.some((dono) => dono !== 0 && dono !== leitura)) continue;
    trecho.fill(leitura);
    aceitos.add(dado);
  }
  return aceitos;
};

/**
 * Procura num texto como ele veio e, se ele tem sinais tipográficos ou um CPF com o hífen entre
 * espaços, também dessas formas.
 *
 * A leitura com os sinais trocados não basta. Um traço também separa duas coisas, sem espaços:
 * trocado pelo hífen, ele emendaria o dado ao número do lado, e o dado se perderia.
 *
 * @param {string} texto O valor, sem os e-mails: um travessão colado a um endereço viraria um hífen
 *   dele.
 * @param {(escrito: string) => readonly DadoNoTexto[]} procurar A procura.
 * @returns {readonly DadoNoTexto[]} Os dados, com o telefone sem pontuação por último, depois da outra
 *   leitura do mesmo número.
 */
const procurarNasEscritas = (texto, procurar) => {
  // A troca é de um sinal por outro: o que é curto demais aqui continua sendo depois dela, e a posição
  // de um dado vale nos dois textos. Fogem disso só os hífens fora do plano básico do Unicode, que
  // ocupam duas posições.
  if (texto.length < MENOR_FORMA) return NENHUM;
  const comoVeio = procurar(texto);
  const trocado = comSinaisDoTeclado(texto);
  const espacados = acharCpfsComHifenEspacado(trocado);
  const trocados = trocado === texto ? NENHUM : procurar(trocado);
  if (trocados.length === 0 && espacados.length === 0) return comoVeio;
  const aceitos = escolherPorTrecho(texto.length, [trocados, comoVeio], espacados);
  return [...espacados, ...comoVeio, ...trocados].filter((dado) => aceitos.has(dado));
};

/**
 * Acha tudo o que tem a forma de um dos tipos procurados numa célula.
 *
 * @param {string} celula O valor, sem espaços nas pontas.
 * @param {boolean} semDddTambem Se um número sem DDD também pode ser telefone: só o nome da coluna
 *   o distingue de um código. Pela mesma razão, só com ele o ramal e o final de outro
 *   número são ignorados.
 * @returns {readonly Dado[]} Os documentos, também os que não conferem, os telefones e os e-mails.
 */
export const acharDados = (celula, semDddTambem) => {
  // Quase nenhuma célula tem um "@", e procurá-lo custa muito menos do que o padrão inteiro.
  const enderecos = celula.includes("@") ? celula.match(EMAILS) : null;
  if (enderecos === null) {
    return procurarNasEscritas(celula, (escrito) =>
      acharNumeros(semDddTambem ? escrito.replace(COM_SOBRA, "$1") : escrito, semDddTambem),
    );
  }
  return [
    // O número de um endereço é parte dele: um celular ali passaria por CPF 1 vez em 100. O espaço
    // que fica no lugar também diz que nenhum número ocupa a célula inteira, e por isso o ramal e o
    // final de outro número não saem.
    ...procurarNasEscritas(celula.replace(EMAILS, " "), (escrito) =>
      acharNumeros(escrito, semDddTambem),
    ),
    ...enderecos.map(
      (endereco) =>
        /** @type {const} */ ({
          tipo: "email",
          valor: endereco.toLowerCase(),
          solto: false,
          inteiro: endereco.length === celula.length,
          confere: true,
          recuperado: false,
        }),
    ),
  ];
};

// ---------------------------------------------------------------------------
// NO NOME DE UMA COLUNA OU DE UMA ABA
// ---------------------------------------------------------------------------

// Dentro de um nome, a busca é mais larga: omitir um nome à toa custa menos do que mostrar um
// documento. A pontuação pode faltar, dobrar ou ser outra, porque o Excel não aceita a barra no
// nome de uma aba, e o número pode estar colado a uma letra ("CPF123..."). Só o CNPJ com letras
// precisa da fronteira: sem ela, qualquer palavra longa teria vários candidatos. O hífen e a barra
// podem estar entre espaços, e por isso são até três sinais no lugar deles.
const NO_NOME = [
  /(?<!\d)\d{3}[ .,/-]{0,2}\d{3}[ .,/-]{0,2}\d{3}[ .,/-]{0,3}\d{2}(?!\d)/g,
  /(?<!\d)\d{2}[ .,/-]{0,2}\d{3}[ .,/-]{0,2}\d{3}[ .,/-]{0,3}\d{4}[ .,/-]{0,3}\d{2}(?!\d)/g,
  /(?<![0-9A-Z])[0-9A-Z]{2}[ ./-]?[0-9A-Z]{3}[ ./-]?[0-9A-Z]{3}[ ./-]?[0-9A-Z]{4}[ ./-]?\d{2}(?![0-9A-Z])/gi,
];
// O telefone vale com ou sem a marca, mas não sem o DDD: um ano e um lote no mesmo nome já teriam a
// forma de um.
const TELEFONE_NO_NOME = new RegExp(
  String.raw`(?<!\d)(?:55${ENTRE_PARTES})?(?:\(0?${DDD}\)|0?${DDD})${ENTRE_PARTES}${NUMERO}(?!\d)`,
);
// Sem o DDD, só o próprio nome diz que é um telefone.
const TELEFONE_SEM_DDD_NO_NOME = new RegExp(String.raw`(?<!\d)${NUMERO}(?!\d)`);
const MASCARADO_NO_NOME = new RegExp(`(?:${TRES_POSICOES}[ ./-]?){3}${POSICAO_MASCARADA}{2}`, "g");

/**
 * Diz se um nome de coluna ou de aba traz um dado dos tipos procurados.
 *
 * @param {string} nome O nome.
 * @param {boolean} anunciaTelefone Se ele anuncia telefone: um número sem DDD também conta.
 * @returns {boolean} `true` se há pelo menos um, sozinho ou no meio de outras palavras.
 */
export const temDado = (nome, anunciaTelefone) =>
  nome.search(EMAILS) !== -1 ||
  TELEFONE_NO_NOME.test(nome) ||
  (anunciaTelefone && TELEFONE_SEM_DDD_NO_NOME.test(nome)) ||
  (nome.match(MASCARADO_NO_NOME) ?? []).some(estaMascarado) ||
  NO_NOME.some((padrao) =>
    Array.from(nome.matchAll(padrao), ([trecho]) => semPontuacao(trecho)).some(
      (documento) => cpfValido(documento) || cnpjValido(documento),
    ),
  );
