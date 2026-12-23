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
/** @import { Contagem, Distintos } from "./distintos.js" */
/** @import { Tipo, TipoComDistintos } from "./formas.js" */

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
 * @property {number} soltosErrados Os números sem pontuação do tamanho dele que não conferem.
 * @property {number} recuperaveis As células que só conferem com os zeros à esquerda de volta.
 */

/**
 * @typedef {object} Contadores
 * @property {number} preenchidas As células com algum valor.
 * @property {Record<Tipo, ContadoresDoTipo>} tipos O que há de cada tipo.
 */

/**
 * Os tipos que uma coluna de clientes, pessoas e empresas, mistura no mesmo lugar.
 *
 * @type {readonly Tipo[]}
 */
const DOCUMENTOS = ["cpf", "cpf-mascarado", "cnpj"];

/**
 * Escreve o valor de uma célula sem os espaços das pontas.
 *
 * @param {Valor} valor O valor.
 * @returns {string} O texto.
 */
const textoDaCelula = (valor) => comoTexto(valor).trim();

// --- Primeira leitura: o veredito ---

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
});

/**
 * Cria os contadores de uma coluna.
 *
 * @returns {Contadores} Os contadores, zerados.
 */
export const criarContadores = () => ({
  preenchidas: 0,
  tipos: {
    cpf: criarContadoresDoTipo(),
    "cpf-mascarado": criarContadoresDoTipo(),
    cnpj: criarContadoresDoTipo(),
    email: criarContadoresDoTipo(),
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
  for (const { tipo, solto, inteiro, confere, recuperado } of acharDados(texto)) {
    const doTipo = contadores.tipos[tipo];
    if (recuperado) {
      doTipo.recuperaveis += 1;
    } else if (!confere) {
      if (solto) doTipo.soltosErrados += 1;
    } else if (inteiro) {
      doTipo[solto ? "celulasSoltas" : "celulasMarcadas"] += 1;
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
const tiposDaColuna = ({ preenchidas, tipos }) => {
  /**
   * @param {Tipo} tipo O tipo.
   * @returns {number} Quantas células são, inteiras, dele.
   */
  const celulas = (tipo) => tipos[tipo].celulasMarcadas + tipos[tipo].celulasSoltas;
  /**
   * @param {number} quantas Quantas células.
   * @returns {boolean} `true` se são mais da metade das preenchidas.
   */
  const saoMaioria = (quantas) => quantas * 2 > preenchidas;

  const sozinhos = PROCURADOS.filter((tipo) => saoMaioria(celulas(tipo)));
  if (sozinhos.length > 0) return sozinhos;
  // Nenhum é a maioria sozinho, mas uma coluna de clientes pode misturar pessoas e empresas.
  const presentes = DOCUMENTOS.filter((tipo) => celulas(tipo) > 0);
  const soma = presentes.reduce((total, tipo) => total + celulas(tipo), 0);
  return saoMaioria(soma) ? presentes : [];
};

/**
 * Dá o veredito de uma coluna.
 *
 * @param {Contadores} contadores Os contadores, depois da última linha.
 * @param {readonly Tipo[]} [daColuna=tiposDaColuna(contadores)] Os tipos de que ela é; vazia
 *   para o que não é uma coluna, como as linhas acima do cabeçalho.
 * @returns {Veredito} O que ela tem.
 */
export const julgar = (contadores, daColuna = tiposDaColuna(contadores)) => {
  /** @type {Veredito} */
  const resposta = { achados: [], coincidencias: 0, comSoltos: [] };
  for (const tipo of PROCURADOS) {
    const doTipo = contadores.tipos[tipo];
    const ehDaColuna = daColuna.includes(tipo);
    const soltos = doTipo.celulasSoltas + doTipo.textoSoltos;
    let celulas = doTipo.celulasMarcadas;
    let emTexto = doTipo.textoMarcados;
    // Entre códigos do mesmo tamanho, os poucos que conferem são coincidência. Se a maioria deles
    // confere, são documentos, mesmo que quase toda a coluna seja outra coisa.
    if (ehDaColuna || soltos > doTipo.soltosErrados) {
      celulas += doTipo.celulasSoltas;
      emTexto += doTipo.textoSoltos;
      resposta.comSoltos.push(tipo);
    } else {
      resposta.coincidencias += soltos;
    }
    // Completar qualquer número curto multiplicaria as coincidências: os zeros só voltam na coluna
    // que já é do tipo sem contar com eles.
    const recuperados = ehDaColuna ? doTipo.recuperaveis : 0;
    celulas += recuperados;
    if (celulas + emTexto === 0) continue;
    resposta.achados.push({
      tipo,
      veredito: ehDaColuna ? "coluna" : "no-meio",
      celulas,
      emTexto,
      recuperados,
      distintos: tipo === "cpf-mascarado" ? null : { total: 0 },
      linhas: [],
    });
  }
  return resposta;
};

// --- Segunda leitura: os distintos e as linhas ---

/**
 * @typedef {object} ContagemDaColuna
 * @property {(valor: Valor, linha: number) => number} contar Conta uma célula, com o número da
 *   linha em que ela está. Devolve a combinação dos tipos que ela tem, pelas `MARCAS`.
 * @property {() => void} fechar Escreve os distintos em cada achado.
 */

/**
 * Abre a contagem de uma coluna que já foi julgada.
 *
 * @param {Veredito} veredito O dela; os achados recebem as linhas e os distintos.
 * @param {Record<TipoComDistintos, Distintos>} doArquivo Os distintos do arquivo, que recebem os
 *   dela.
 * @param {Uint32Array} sementes As da análise.
 * @returns {ContagemDaColuna} A contagem, ainda sem células.
 */
export const abrirContagem = ({ achados, comSoltos }, doArquivo, sementes) => {
  /** @type {Partial<Record<Tipo, { achado: Achado, distintos: Distintos }>>} */
  const porTipo = Object.fromEntries(
    achados.map((achado) => [achado.tipo, { achado, distintos: criarDistintos(sementes) }]),
  );

  /** @type {ContagemDaColuna["contar"]} */
  const contar = (valor, linha) => {
    let combinacao = 0;
    for (const dado of acharDados(textoDaCelula(valor))) {
      const { tipo, solto, confere, recuperado } = dado;
      const doTipo = porTipo[tipo];
      if (!doTipo || !confere || (solto && !comSoltos.includes(tipo))) continue;
      const { veredito, linhas } = doTipo.achado;
      if (recuperado && veredito !== "coluna") continue;

      combinacao |= MARCAS[tipo];
      if (tipo !== "cpf-mascarado") {
        const guardado = comoNumero(dado.valor, sementes);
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
    }
  };

  return { contar, fechar };
};
