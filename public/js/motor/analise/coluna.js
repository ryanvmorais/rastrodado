/**
 * @file Os contadores de uma coluna, o veredito dela e a contagem do que foi achado.
 *
 * Julga a coluna inteira, não o valor: poucos números que conferem numa coluna de códigos são
 * coincidência, e a maioria não é. O veredito depende de todas as linhas, e a contagem depende do
 * veredito: por isso a coluna é percorrida duas vezes. Nenhum valor fica guardado como texto.
 */

// @ts-check

import { comoTexto } from "../planilha/cabecalho.js";
import { comoNumero, criarDistintos } from "./distintos.js";
import { acharDados, PROCURADOS } from "./formas.js";
import { LINHAS_CITADAS } from "./limites.js";
import { MARCAS } from "./pessoas.js";

/** @import { Valor } from "../planilha/tabela.js" */
/** @import { Contagem, Distintos, Reserva } from "./distintos.js" */
/** @import { Dado, Tipo, TipoComDistintos } from "./formas.js" */
/** @import { TipoAnunciado } from "./nomes.js" */

/**
 * @typedef {object} Achado
 * @property {Tipo} tipo O que foi achado.
 * @property {"coluna" | "no-meio"} veredito Se a coluna é do tipo, ou só o traz entre outros
 *   valores.
 * @property {number} celulas As células que são, inteiras, do tipo.
 * @property {number} emTexto Os achados no meio de um texto maior; uma célula pode ter mais de um.
 * @property {number} recuperados Quantas das `celulas` tiveram os zeros à esquerda de volta.
 * @property {Contagem | null} distintos Quantos valores diferentes há entre todos eles; `null` no
 *   CPF mascarado, que não tem como ser comparado.
 * @property {number[]} linhas Os números das primeiras linhas em que há um, só no `"no-meio"`;
 *   vazia na coluna do tipo.
 */

/**
 * @typedef {object} Veredito
 * @property {Achado[]} achados Os tipos achados, na ordem dos procurados. Os distintos e as linhas
 *   saem zerados: só com o veredito dado se sabe quais valores contar.
 * @property {number} coincidencias Os números que conferem, mas não foram tomados por documento.
 * @property {Tipo[]} comSoltos Os tipos em que o número sem pontuação também conta.
 * @property {boolean} anunciaTelefone Como nos contadores.
 */

/**
 * O que se conta de um tipo. Só o `soltosErrados` conta o que não confere, e o que está em
 * `recuperaveis` não está em nenhum dos outros.
 *
 * @typedef {object} ContadoresDoTipo
 * @property {number} celulasMarcadas As células inteiras em que a própria escrita diz o que ele é.
 * @property {number} celulasSoltas As células inteiras sem pontuação.
 * @property {number} textoMarcados Os que a escrita também diz, no meio de um texto.
 * @property {number} textoSoltos Os sem pontuação no meio de um texto.
 * @property {number} soltosErrados Os números sem pontuação do tamanho dele que não conferem. No
 *   telefone, que não tem o que conferir, as células só de algarismos sem a forma de um, e só se o
 *   nome da coluna o anuncia.
 * @property {number} recuperaveis As células que só conferem com os zeros à esquerda de volta.
 * @property {number} soltasOuTelefone Quantas das `celulasSoltas` também têm a forma de telefone.
 * @property {number} recuperaveisOuTelefone Quantas das `recuperaveis` também a têm.
 */

/**
 * @typedef {object} Contadores
 * @property {number} preenchidas As células com algum valor.
 * @property {boolean} anunciaTelefone Se o nome da coluna anuncia telefone: aí o número sem DDD
 *   também pode ser um.
 * @property {readonly Tipo[]} anunciados Os tipos que o nome dela anuncia: o documento deles sem os
 *   zeros à esquerda ajuda a dizer de que tipo ela é.
 * @property {Record<Tipo, ContadoresDoTipo>} tipos O que há de cada tipo.
 */

/**
 * Os tipos que uma coluna de clientes, pessoas e empresas, mistura no mesmo lugar.
 *
 * @type {readonly Tipo[]}
 */
const DOCUMENTOS = ["cpf", "cpf-mascarado", "cnpj"];

const SO_ALGARISMOS = /^\d+$/;

/**
 * Escreve o valor de uma célula sem os espaços das pontas.
 *
 * @param {Valor} valor O valor.
 * @returns {string} O texto.
 */
const textoDaCelula = (valor) => comoTexto(valor).trim();

// ---------------------------------------------------------------------------
// PRIMEIRA LEITURA
// O veredito da coluna.
// ---------------------------------------------------------------------------

/**
 * Cria os contadores de um tipo.
 *
 * @returns {ContadoresDoTipo} Os contadores, zerados.
 */
const criarContadoresDoTipo = () => ({
  celulasMarcadas: 0,
  celulasSoltas: 0,
  textoMarcados: 0,
  textoSoltos: 0,
  soltosErrados: 0,
  recuperaveis: 0,
  soltasOuTelefone: 0,
  recuperaveisOuTelefone: 0,
});

/**
 * Cria os contadores de uma coluna.
 *
 * @param {readonly TipoAnunciado[]} [anunciados=[]] Os tipos que o nome dela anuncia.
 * @returns {Contadores} Os contadores, zerados.
 */
export const criarContadores = (anunciados = []) => ({
  preenchidas: 0,
  anunciaTelefone: anunciados.includes("telefone"),
  anunciados,
  tipos: {
    cpf: criarContadoresDoTipo(),
    "cpf-mascarado": criarContadoresDoTipo(),
    cnpj: criarContadoresDoTipo(),
    email: criarContadoresDoTipo(),
    telefone: criarContadoresDoTipo(),
  },
});

/**
 * Conta uma célula.
 *
 * @param {Contadores} contadores Os da coluna dela.
 * @param {Valor} valor O valor.
 * @returns {void}
 */
export const contarCelula = (contadores, valor) => {
  const texto = textoDaCelula(valor);
  // Uma célula só com espaços parece vazia para quem olha a planilha, e contá-la tiraria a maioria
  // de uma coluna de documentos.
  if (texto === "") return;
  contadores.preenchidas += 1;
  const dados = acharDados(texto, contadores.anunciaTelefone);
  const ultimo = dados.at(-1);
  // Só a célula que é, inteira, um número tem um telefone solto, e o documento é a outra leitura
  // desse mesmo número.
  const telefoneSolto = ultimo?.tipo === "telefone" && ultimo.solto;
  if (contadores.anunciaTelefone && !telefoneSolto && SO_ALGARISMOS.test(texto)) {
    contadores.tipos.telefone.soltosErrados += 1;
  }
  for (const { tipo, solto, inteiro, confere, recuperado } of dados) {
    const doTipo = contadores.tipos[tipo];
    if (recuperado) {
      doTipo.recuperaveis += 1;
      if (telefoneSolto) doTipo.recuperaveisOuTelefone += 1;
    } else if (!confere) {
      if (solto) doTipo.soltosErrados += 1;
    } else if (inteiro) {
      doTipo[solto ? "celulasSoltas" : "celulasMarcadas"] += 1;
      if (telefoneSolto && tipo !== "telefone") doTipo.soltasOuTelefone += 1;
    } else {
      doTipo[solto ? "textoSoltos" : "textoMarcados"] += 1;
    }
  }
};

/**
 * Diz de que tipos uma coluna é.
 *
 * @param {Contadores} contadores Os contadores, depois da última linha.
 * @returns {readonly Tipo[]} Os tipos; vazia se ela não é de nenhum.
 */
const tiposDaColuna = ({ preenchidas, tipos, anunciados }) => {
  /**
   * @param {Tipo} tipo O tipo.
   * @returns {number} Quantas células são, inteiras, dele. As que perderam os zeros só entram se o
   *   nome da coluna o anuncia: sem ele, seriam números curtos quaisquer.
   */
  const celulas = (tipo) =>
    tipos[tipo].celulasMarcadas +
    tipos[tipo].celulasSoltas +
    (anunciados.includes(tipo) ? tipos[tipo].recuperaveis : 0);
  /**
   * @param {number} quantas Quantas células.
   * @returns {boolean} `true` se são mais da metade das preenchidas.
   */
  const saoMaioria = (quantas) => quantas * 2 > preenchidas;

  const sozinho = DOCUMENTOS.find((tipo) => saoMaioria(celulas(tipo)));
  if (sozinho) return [sozinho];
  // Nenhum é a maioria sozinho, mas uma coluna de clientes pode misturar pessoas e empresas.
  const presentes = DOCUMENTOS.filter((tipo) => celulas(tipo) > 0);
  const soma = presentes.reduce((total, tipo) => total + celulas(tipo), 0);
  if (saoMaioria(soma)) return presentes;
  // O telefone vem depois: um CPF pode ter a forma de um celular, e uma coluna em que a maioria
  // confere não é de telefones.
  return PROCURADOS.filter((tipo) => saoMaioria(celulas(tipo)));
};

/**
 * Dá o veredito de uma coluna.
 *
 * @param {Contadores} contadores Os contadores, depois da última linha.
 * @param {boolean} [ehColuna=true] `false` para o que não é uma coluna, como as linhas acima do
 *   cabeçalho: elas não são de nenhum tipo.
 * @returns {Veredito} O que ela tem.
 */
export const julgar = (contadores, ehColuna = true) => {
  const daColuna = ehColuna ? tiposDaColuna(contadores) : [];
  const { tipos, anunciaTelefone } = contadores;
  /** @type {Veredito} */
  const resposta = { achados: [], coincidencias: 0, comSoltos: [], anunciaTelefone };
  const colunaDeTelefone = daColuna.includes("telefone");
  // Fora da coluna do tipo, 10 ou 11 algarismos podem ser qualquer código: é preciso que o nome o
  // anuncie, e que os outros números dela também sejam telefones.
  const comTelefoneSolto =
    colunaDeTelefone ||
    (anunciaTelefone && tipos.telefone.celulasSoltas > tipos.telefone.soltosErrados);
  // Os números com as duas formas que ficaram com o documento. O telefone é o último dos
  // procurados: quando chega a vez dele, a conta está pronta.
  let ficaramComODocumento = 0;

  for (const tipo of PROCURADOS) {
    const doTipo = tipos[tipo];
    const ehTelefone = tipo === "telefone";
    const ehDaColuna = daColuna.includes(tipo);
    // Cada célula tem uma leitura só. Na coluna de telefones, a dúvida se resolve por eles.
    const celulasSoltas =
      doTipo.celulasSoltas -
      (ehTelefone ? ficaramComODocumento : colunaDeTelefone ? doTipo.soltasOuTelefone : 0);
    const soltos = celulasSoltas + doTipo.textoSoltos;
    let celulas = doTipo.celulasMarcadas;
    let emTexto = doTipo.textoMarcados;
    // Entre códigos do mesmo tamanho, os poucos que conferem são coincidência. Se a maioria deles
    // confere, são documentos, mesmo que quase toda a coluna seja outra coisa. Num título não há
    // coluna que tire a dúvida, e um celular ao lado não diz nada do CPF: entra todo o que confere.
    const comDocumentoSolto = ehDaColuna || !ehColuna || soltos > doTipo.soltosErrados;
    if (ehTelefone ? comTelefoneSolto : comDocumentoSolto) {
      celulas += celulasSoltas;
      emTexto += doTipo.textoSoltos;
      resposta.comSoltos.push(tipo);
      if (!colunaDeTelefone) ficaramComODocumento += doTipo.soltasOuTelefone;
    } else if (!ehTelefone) {
      const lidosComoTelefone = comTelefoneSolto && !colunaDeTelefone ? doTipo.soltasOuTelefone : 0;
      resposta.coincidencias += soltos - lidosComoTelefone;
    }
    // Completar qualquer número curto multiplicaria as coincidências: os zeros só voltam na coluna
    // que é do tipo.
    const recuperados = ehDaColuna ? doTipo.recuperaveis : 0;
    celulas += recuperados;
    if (ehDaColuna) ficaramComODocumento += doTipo.recuperaveisOuTelefone;
    if (celulas + emTexto === 0) continue;
    resposta.achados.push({
      tipo,
      veredito: ehDaColuna ? "coluna" : "no-meio",
      celulas,
      emTexto,
      recuperados,
      distintos: tipo === "cpf-mascarado" ? null : { total: 0, parcial: false },
      linhas: [],
    });
  }
  return resposta;
};

// ---------------------------------------------------------------------------
// SEGUNDA LEITURA
// Os distintos e as linhas em que estão.
// ---------------------------------------------------------------------------

/**
 * @typedef {object} ContagemDaColuna
 * @property {(valor: Valor, linha: number) => number} contar Conta uma célula, com o número da
 *   linha em que ela está. Devolve a combinação dos tipos que ela tem, pelas `MARCAS`.
 * @property {() => void} fechar Escreve os distintos em cada achado e devolve à reserva os lugares
 *   deles.
 */

/**
 * Abre a contagem de uma coluna que já foi julgada.
 *
 * @param {Veredito} veredito O dela; os achados recebem as linhas e os distintos.
 * @param {Record<TipoComDistintos, Distintos>} doArquivo Os distintos do arquivo, que recebem os
 *   dela.
 * @param {Reserva} reserva A da análise.
 * @returns {ContagemDaColuna} A contagem, ainda sem células.
 */
export const abrirContagem = ({ achados, comSoltos, anunciaTelefone }, doArquivo, reserva) => {
  /** @type {Partial<Record<Tipo, { achado: Achado, distintos: Distintos }>>} */
  const porTipo = Object.fromEntries(
    achados.map((achado) => [achado.tipo, { achado, distintos: criarDistintos(reserva) }]),
  );

  /**
   * Diz se um dado foi aceito pelo veredito.
   *
   * @param {Dado} dado O dado.
   * @returns {boolean} `true` se ele conta.
   */
  const aceita = ({ tipo, solto, confere, recuperado }) => {
    const achado = porTipo[tipo]?.achado;
    return (
      achado !== undefined &&
      confere &&
      (!solto || comSoltos.includes(tipo)) &&
      (!recuperado || achado.veredito === "coluna")
    );
  };

  /**
   * Escolhe entre as duas leituras de uma célula que é, inteira, um número.
   *
   * @param {readonly Dado[]} dados Os da célula.
   * @returns {readonly Dado[]} Os mesmos, sem a leitura que perdeu. É a mesma escolha do `julgar`:
   *   o telefone na coluna dele e, nas outras, o documento, se ele foi aceito.
   */
  const escolher = (dados) => {
    const [documento, telefone] = dados;
    if (!documento || telefone?.tipo !== "telefone" || !telefone.solto) return dados;
    const ficaOTelefone = porTipo.telefone?.achado.veredito === "coluna" || !aceita(documento);
    return [ficaOTelefone ? telefone : documento];
  };

  /** @type {ContagemDaColuna["contar"]} */
  const contar = (valor, linha) => {
    let combinacao = 0;
    for (const dado of escolher(acharDados(textoDaCelula(valor), anunciaTelefone))) {
      const { tipo } = dado;
      const doTipo = porTipo[tipo];
      if (!doTipo || !aceita(dado)) continue;
      const { veredito, linhas } = doTipo.achado;

      combinacao |= MARCAS[tipo];
      if (tipo !== "cpf-mascarado") {
        const guardado = comoNumero(dado.valor, reserva.sementes);
        doTipo.distintos.guardar(guardado);
        doArquivo[tipo].guardar(guardado);
      }
      // Dois achados na mesma linha a citam uma vez só.
      if (veredito === "no-meio" && linhas.length < LINHAS_CITADAS && linhas.at(-1) !== linha) {
        linhas.push(linha);
      }
    }
    return combinacao;
  };

  /** @type {ContagemDaColuna["fechar"]} */
  const fechar = () => {
    for (const { achado, distintos } of Object.values(porTipo)) {
      if (achado.distintos !== null) achado.distintos = distintos.contar();
      distintos.descartar();
    }
  };

  return { contar, fechar };
};
