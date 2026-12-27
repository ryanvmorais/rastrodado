/**
 * @file Ajuda dos testes da análise: os trechos que, repetidos milhares de vezes numa célula, mais
 * dão trabalho às expressões que procuram os dados.
 *
 * Cada um é o começo ou um pedaço de uma das formas procuradas, e nunca ela inteira e separada das
 * vizinhas. As duas últimas dão trabalho à normalização do nome.
 */

// @ts-check

import { montarCpfs, pontuarCpf } from "./montar-documentos.js";

const [CPF = ""] = montarCpfs(1);

/** O que se repete, com o nome para o teste. */
export const FORMAS_DIFICEIS = [
  { forma: "só algarismos", pedaco: "1" },
  { forma: "um CPF colado ao outro", pedaco: CPF },
  { forma: "números com ponto", pedaco: "1." },
  { forma: "números com hífen", pedaco: "1-" },
  { forma: "números com vírgula", pedaco: "1," },
  { forma: "números com espaço", pedaco: "123 " },
  { forma: "números com vírgula e espaço", pedaco: "12, " },
  { forma: "palavras emendadas a algarismos", pedaco: "abc1234567890" },
  { forma: "só asteriscos", pedaco: "*" },
  { forma: "pedaços de máscara", pedaco: "***.1" },
  { forma: "letras e algarismos de um CNPJ", pedaco: "12ABC34501DE" },
  { forma: "só arrobas", pedaco: "@" },
  { forma: "começos de endereço", pedaco: "a@" },
  { forma: "endereços colados", pedaco: "a@b.co" },
  { forma: "um domínio sem fim", pedaco: "a." },
  { forma: "só letras", pedaco: "a" },
  { forma: "só parênteses", pedaco: "(" },
  { forma: "DDDs sem número", pedaco: "(11)" },
  { forma: "códigos de país", pedaco: "+55" },
  { forma: "só espaços no meio", pedaco: " " },
  { forma: "números com a meia-risca", pedaco: "1\u{2013}" },
  {
    forma: "começos de CPF e hífens entre espaços",
    pedaco: `${pontuarCpf(CPF).slice(0, 11)} - `,
  },
  { forma: "marcas fora da ordem do Unicode", pedaco: "\u{301}\u{323}" },
  { forma: "um caractere que o Unicode expande", pedaco: "\u{FDFA}" },
];
