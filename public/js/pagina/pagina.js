/**
 * @file A entrada da página: liga a escolha dos arquivos à leitura e a leitura às telas.
 *
 * O começo é HTML e nunca sai do documento: some enquanto uma tela está no lugar dele (ADR-3 da
 * spec 004). O resultado vive só na memória e dura até a próxima análise.
 */

// @ts-check

import { fraseDaLeitura, SO_ARQUIVOS } from "../textos/frases.js";
import { escreverResumo } from "../textos/resumo.js";
import { escreverComunicacao, montarConteudo } from "./comunicacao.js";
import { criar, criarFrase } from "./elementos.js";
import { ligarArrasto, ligarCampo } from "./escolha.js";
import { montarExemplo } from "./exemplo.js";
import { criarLeitura } from "./leitura.js";
import {
  COPIA_DA_COMUNICACAO,
  COPIA_DO_RESUMO,
  criarEsperaDeVarios,
  faixaDeVarios,
  montarCopia,
  montarListaDaComunicacao,
  telaDaEspera,
  telaDaFalha,
  telaDaRecusa,
  telaDoResultado,
} from "./telas.js";

/** @import { ItemConjunto, ItemDeArquivo } from "../motor/analise/analisar-planilhas.js" */
/** @import { Destino } from "./escolha.js" */
/** @import { Acoes, AcoesDoResultado, EsperaDeVarios, RespostaDaCopia } from "./telas.js" */

/**
 * Pega um elemento do HTML.
 *
 * @template {HTMLElement} Elemento
 * @param {string} id O `id` dele.
 * @param {new () => Elemento} Classe O que ele é.
 * @returns {Elemento} O elemento.
 * @throws {Error} Se o HTML não o tem.
 */
const pegar = (id, Classe) => {
  const elemento = document.getElementById(id);
  if (!(elemento instanceof Classe)) throw new Error(`falta no HTML: #${id}`);
  return elemento;
};

/**
 * Tira do HTML um link que espera escondido ali, porque nenhum nasce no código (ADR-6 da spec 004).
 *
 * @param {string} id O `id` dele.
 * @returns {HTMLAnchorElement} O link, já fora do documento e pronto para entrar numa tela.
 */
const tirarLink = (id) => {
  const link = pegar(id, HTMLAnchorElement);
  link.remove();
  link.hidden = false;
  return link;
};

const comeco = pegar("comeco", HTMLElement);
const lugarDaTela = pegar("tela", HTMLElement);
const anuncio = pegar("anuncio", HTMLElement);
const botaoDeEscolher = pegar("escolher", HTMLButtonElement);
const recarregar = tirarLink("recarregar");
const linkDaAnpd = tirarLink("link-da-anpd");
// O que a página diz de uma pasta solta.
const recado = criar("p", { class: "aviso" }, SO_ARQUIVOS);

const leitura = criarLeitura();
let analisando = false;
// O que "Tentar de novo" faz: a última análise, outra vez.
let repetir = () => {};

/**
 * Diz algo a quem usa leitor de tela, sem tirar o foco de onde está.
 *
 * @param {(string | Node)[]} frase A frase, em pedaços; sem nenhum, cala a anterior.
 * @returns {void}
 */
const anunciar = (...frase) => anuncio.replaceChildren(...frase);

/**
 * Diz, acima dos botões da tela ou do cartão de envio, que uma pasta não é analisada.
 *
 * @returns {void}
 */
const mostrarRecado = () => (lugarDaTela.querySelector(".acoes") ?? botaoDeEscolher).before(recado);

/**
 * Leva o foco ao título da tela, que é lido em seguida.
 *
 * @returns {boolean} `false` se nenhuma tela está à vista, só o começo.
 */
const focarTitulo = () => {
  const titulo = lugarDaTela.querySelector("h1");
  if (!titulo) return false;
  // Um título só recebe o foco com isto, e o Tab continua a pular por cima dele.
  titulo.tabIndex = -1;
  titulo.focus();
  return true;
};

/**
 * Troca o que está à vista.
 *
 * @param {HTMLElement[]} tela Os elementos da tela; vazia para mostrar o começo.
 * @param {boolean} [levarOFoco=true] Se o foco vai para o título da tela, que é lido em seguida,
 *   ou, no começo, para o botão de escolher.
 * @returns {void}
 */
const mostrar = (tela, levarOFoco = true) => {
  comeco.hidden = tela.length > 0;
  recado.remove();
  lugarDaTela.replaceChildren(...tela);
  // A tela nova começa do alto, mesmo que a anterior estivesse rolada.
  scrollTo(0, 0);
  if (levarOFoco && !focarTitulo()) botaoDeEscolher.focus();
};

/**
 * Troca a espera pela tela do que houve.
 *
 * @param {HTMLElement[]} tela A tela.
 * @param {string} frase O que o leitor de tela ouve, mesmo com o foco em outro lugar.
 * @returns {void}
 */
const terminar = (tela, frase) => {
  analisando = false;
  // Só se o foco ainda está no que vai sair: quem já foi para outro lugar não é trazido de volta.
  mostrar(tela, lugarDaTela.contains(document.activeElement));
  anunciar(frase);
};

/**
 * Troca o andamento de vários arquivos pelo total deles. O resultado de cada um já está abaixo e
 * fica como está, com a rolagem, o foco e as listas que a pessoa abriu.
 *
 * @param {EsperaDeVarios} espera A tela da espera, de que sai o andamento.
 * @param {HTMLElement} total A faixa que entra no lugar dele.
 * @param {HTMLElement | null} comunicacao A lista do apoio à comunicação de incidente, que só
 *   existe com o total; `null` se nada foi achado.
 * @returns {void}
 */
const terminarVarios = ({ faixa: andamento, corpo }, total, comunicacao) => {
  analisando = false;
  // Quem rolou a página até um resultado já o está lendo, mesmo que o foco tenha ficado no alto.
  const olhaOAndamento =
    andamento.contains(document.activeElement) && andamento.getBoundingClientRect().top >= 0;
  const primeiro = corpo.firstElementChild;
  const lugarAntes = primeiro?.getBoundingClientRect().top ?? 0;
  andamento.replaceWith(total);
  if (comunicacao !== null) corpo.prepend(comunicacao);
  if (olhaOAndamento) {
    focarTitulo();
  } else if (scrollY > 0 && !CSS.supports("overflow-anchor", "auto")) {
    // O que entra acima empurra o que a pessoa lê. Os outros navegadores compensam sozinhos, e o
    // Safari, só a partir do 27.
    scrollBy(0, (primeiro?.getBoundingClientRect().top ?? 0) - lugarAntes);
  }
  anunciar("Análise terminada");
};

/**
 * Copia um texto do resultado que está na tela ou, se o navegador não deixa, mostra-o.
 *
 * @param {string} texto O texto.
 * @param {Element | null} botoes A fileira do botão acionado, em que a resposta aparece.
 * @param {RespostaDaCopia} resposta As frases dela.
 * @returns {Promise<void>} Quando a página já respondeu.
 */
const copiar = async (texto, botoes, resposta) => {
  let copiou = true;
  try {
    // Fora de um endereço seguro, o navegador nem tem a área de transferência, e isto também falha.
    await navigator.clipboard.writeText(texto);
  } catch {
    copiou = false;
  }
  // O navegador pode ter feito uma pergunta antes, e a tela já ser outra.
  if (!botoes?.isConnected) return;
  botoes.querySelector(".copia")?.remove();
  botoes.append(montarCopia(copiou ? null : texto, resposta));
  anunciar(copiou ? resposta.copiado : resposta.recusado);
};

/**
 * Monta a lista do apoio à comunicação de incidente.
 *
 * @param {string[]} nomes Os nomes dos arquivos, na ordem.
 * @param {ItemDeArquivo[]} itens O resultado de cada um, na mesma ordem.
 * @param {ItemConjunto} conjunto O total deles.
 * @param {boolean} exemplo Se é a planilha de exemplo.
 * @returns {HTMLElement | null} A lista, fechada; `null` se nada foi achado.
 */
const montarComunicacao = (nomes, itens, conjunto, exemplo) => {
  const conteudo = montarConteudo(nomes, itens, conjunto, exemplo);
  if (conteudo === null) return null;
  return montarListaDaComunicacao(conteudo, linkDaAnpd, (botoes) => {
    void copiar(escreverComunicacao(conteudo), botoes, COPIA_DA_COMUNICACAO);
  });
};

/**
 * Analisa os arquivos e mostra a espera e, depois, o que houve.
 *
 * @param {File[]} arquivos Os escolhidos, pelo menos um.
 * @param {boolean} temPasta Se uma pasta foi solta junto: o resultado não a inclui, e a tela diz
 *   isso até o fim.
 * @param {boolean} [exemplo=false] Se é a planilha de exemplo: o resultado e o resumo dizem isso.
 * @returns {void}
 */
const analisar = (arquivos, temPasta, exemplo = false) => {
  const nomes = arquivos.map(({ name }) => name);
  const [nome = ""] = nomes;
  const varios = nomes.length > 1 ? criarEsperaDeVarios(nomes, acoes) : null;
  /** @type {ItemDeArquivo[]} */
  const itens = [];
  /** @type {ItemConjunto | null} */
  let conjunto = null;

  /** @returns {void} */
  const anunciarLeitura = () => anunciar(...criarFrase(fraseDaLeitura(nomes, itens.length)));

  /**
   * @param {boolean} daParaRepetir Se ainda há quem analise.
   * @returns {void}
   */
  const falhar = (daParaRepetir) => {
    const emLeitura = nomes[itens.length] ?? nomes.at(-1) ?? "";
    const link = daParaRepetir ? null : recarregar;
    terminar(telaDaFalha(emLeitura, acoes, link), "Análise interrompida");
  };

  repetir = () => analisar(arquivos, temPasta, exemplo);
  analisando = true;
  mostrar(varios ? [varios.faixa, varios.corpo] : telaDaEspera(nome, acoes));
  if (temPasta) mostrarRecado();
  anunciarLeitura();
  leitura.analisar(arquivos, {
    item: (item) => {
      if (item.tipo === "conjunto") {
        conjunto = item;
        return;
      }
      itens.push(item);
      varios?.receber(item);
      if (itens.length < nomes.length) anunciarLeitura();
    },
    fim: () => {
      const [unico] = itens;
      if (conjunto === null || !unico) return falhar(true);
      const total = conjunto;
      /** @type {AcoesDoResultado} */
      const doResultado = {
        ...acoes,
        copiar: () => {
          const resumo = escreverResumo(nomes, itens, total, exemplo);
          void copiar(resumo, lugarDaTela.querySelector(".acoes"), COPIA_DO_RESUMO);
        },
      };
      const comunicacao = montarComunicacao(nomes, itens, total, exemplo);
      if (varios) {
        terminarVarios(varios, faixaDeVarios(nomes, itens, total, doResultado), comunicacao);
      } else {
        // O do conjunto repete, com um arquivo só, o que já está no dele.
        const tela =
          unico.tipo === "recusa"
            ? telaDaRecusa(nome, unico.motivo, acoes)
            : telaDoResultado(nome, unico, doResultado, comunicacao, exemplo);
        terminar(tela, "Análise terminada");
      }
      if (temPasta) mostrarRecado();
    },
    falha: falhar,
  });
};

/** @type {Destino} */
const destino = {
  aceita: () => !analisando,
  receber: (arquivos, temPasta) => {
    if (arquivos.length > 0) {
      analisar(arquivos, temPasta);
      return;
    }
    // Só uma pasta: o que está à vista fica, também o resultado da análise anterior.
    mostrarRecado();
    recado.scrollIntoView({ block: "nearest" });
    anunciar(SO_ARQUIVOS);
  },
};
const escolher = ligarCampo(pegar("campo", HTMLInputElement), destino);

/** @type {Acoes} */
const acoes = {
  escolher,
  recomecar: () => {
    mostrar([]);
    anunciar();
  },
  cancelar: () => {
    leitura.cancelar();
    analisando = false;
    mostrar([]);
    anunciar("Análise cancelada");
  },
  repetir: () => repetir(),
};

botaoDeEscolher.addEventListener("click", escolher);
pegar("ver-exemplo", HTMLButtonElement).addEventListener("click", () =>
  analisar([montarExemplo()], false, true),
);
ligarArrasto(destino);
