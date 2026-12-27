/**
 * @file Testes do que o resultado da análise nunca traz: um valor da planilha, nem o nome de uma
 * coluna ou de uma aba que seja, ele mesmo, um dado.
 *
 * Os números plantados são os fictícios do projeto. A busca é por pedaços de 5 caracteres, com e
 * sem a pontuação, no resultado inteiro: um campo novo que os traga reprova sem que o teste o
 * conheça.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { BlobControlado } from "../ajudas/blob-controlado.js";
import { FICTICIOS } from "../ajudas/ficticios.js";
import {
  analisarColuna,
  analisarCsv,
  analisarUm,
  juntarAnalise,
} from "../ajudas/juntar-analise.js";
import { juntarEventos } from "../ajudas/juntar-eventos.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCnpj,
  pontuarCpf,
} from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

const [CPF_DO_TITULO = "", CPF_DA_CELULA = ""] = FICTICIOS.CPF;
const [CNPJ_DA_ABA = "", CNPJ_DO_NOME = ""] = FICTICIOS.CNPJ;
const PESSOA = "Zuleica Quixabeira";
const MASCARADO = "***.258.369-**";
const EMAIL = "zuleica.quixabeira@example.com";
const TELEFONE = "(81) 97531-8642";

const TAMANHO_DO_PEDACO = 5;

/**
 * Corta um texto em todos os pedaços de 5 caracteres, com e sem a pontuação.
 *
 * @param {string} texto O texto.
 * @returns {string[]} Os pedaços.
 */
const cortar = (texto) =>
  [texto, texto.replace(/[^0-9A-Za-z]/g, "")].flatMap((forma) =>
    Array.from({ length: forma.length - TAMANHO_DO_PEDACO + 1 }, (_, inicio) =>
      forma.slice(inicio, inicio + TAMANHO_DO_PEDACO),
    ),
  );

/**
 * Procura num resultado algum pedaço de um texto.
 *
 * @param {unknown} resultado O resultado, com qualquer forma.
 * @param {string} texto O que procurar.
 * @returns {boolean} `true` se há pelo menos um.
 */
const aparece = (resultado, texto) => {
  const escrito = JSON.stringify(resultado);
  return cortar(texto).some((pedaco) => escrito.includes(pedaco));
};

describe("os valores da planilha", () => {
  it("não aparecem no resultado, estejam onde estiverem", async () => {
    const linhas = [
      celulaDeTexto("A1", `${PESSOA} ${CPF_DO_TITULO} ${EMAIL} ${TELEFONE}`),
      celulaDeTexto("A2", "documento") +
        celulaDeTexto("B2", "idade") +
        celulaDeTexto("C2", `contrato ${CNPJ_DO_NOME}`),
      `${celulaDeTexto("A3", CPF_DA_CELULA)}<c r="B3"><v>31</v></c>${celulaDeTexto("C3", `${PESSOA} ${MASCARADO} ${EMAIL} ${TELEFONE}`)}`,
    ].map((celulas, indice) => `<row r="${indice + 1}">${celulas}</row>`);
    const conteudo = montarFolha(linhas.join(""));
    const arquivo = new Blob([
      montarZip(partesComAbas([{ nome: `Loja ${CNPJ_DA_ABA}`, conteudo }])),
    ]);
    const lido = await juntarEventos(lerPlanilha(arquivo));
    const item = await analisarUm(arquivo);

    for (const [oQue, texto] of [
      ["o nome da pessoa", PESSOA],
      ["o CPF do título", CPF_DO_TITULO],
      ["o CPF da célula", CPF_DA_CELULA],
      ["o CPF mascarado", MASCARADO],
      ["o e-mail", EMAIL],
      ["o telefone", TELEFONE],
      ["o CNPJ da aba", CNPJ_DA_ABA],
      ["o CNPJ do nome da coluna", CNPJ_DO_NOME],
    ]) {
      assert.equal(aparece(lido, String(texto)), true, `${oQue} não estava na planilha`);
      assert.equal(aparece(item, String(texto)), false, `${oQue} apareceu no resultado`);
    }
    // A coluna foi mesmo olhada: o silêncio não é o de uma planilha que ninguém analisou.
    assert.deepEqual(item.tabelas[0]?.colunas[0]?.achados, [
      {
        tipo: "cpf",
        veredito: "coluna",
        celulas: 1,
        emTexto: 0,
        recuperados: 0,
        distintos: { total: 1, parcial: false },
        linhas: [],
      },
    ]);
    assert.deepEqual(
      item.tabelas[0]?.colunas[2]?.achados.map(({ tipo, linhas }) => ({ tipo, linhas })),
      [
        { tipo: "cpf-mascarado", linhas: [3] },
        { tipo: "email", linhas: [3] },
        { tipo: "telefone", linhas: [3] },
      ],
    );
    assert.deepEqual(
      item.tabelas[0]?.foraDosDados.map(({ tipo, linhas }) => ({ tipo, linhas })),
      [
        { tipo: "cpf", linhas: [1] },
        { tipo: "cnpj", linhas: [2] },
        { tipo: "email", linhas: [1] },
        { tipo: "telefone", linhas: [1] },
      ],
    );
  });

  it("não aparecem na recusa de uma falha do motor, que não para os outros arquivos", async () => {
    /** Um arquivo que falha antes de o leitor poder tratar o erro. */
    class ArquivoQueFalha extends Blob {
      /** @returns {number} Nunca. */
      get size() {
        throw new Error(`${PESSOA} ${CPF_DA_CELULA}`);
      }
    }
    const { itens } = await juntarAnalise([new ArquivoQueFalha(["x"]), new Blob(["idade\n31\n"])]);
    const [falhou, outro] = itens;
    assert.deepEqual(falhou, { tipo: "recusa", arquivo: 1, motivo: "falha-interna" });
    assert.equal(outro?.tipo, "planilha");
  });

  it("não aparecem se a leitura é interrompida, nem a mensagem do sistema", async () => {
    const bytes = new TextEncoder().encode(`idade;nota\n31;${PESSOA}\n42;`);
    const falha = new Error(`não abriu ${CPF_DA_CELULA}`);
    const item = await analisarUm(new BlobControlado([bytes], falha));
    assert.equal(aparece(item, PESSOA), false);
    assert.equal(aparece(item, CPF_DA_CELULA), false);
    assert.deepEqual(item.tabelas[0]?.avisos, [{ codigo: "leitura-interrompida", aba: 1 }]);
    assert.equal(item.tabelas[0]?.colunas[1]?.preenchidas, 1);
  });
});

describe("o nome da coluna", () => {
  const [cpf = ""] = montarCpfs(1);
  const [cnpj = ""] = montarCnpjs(1);
  const [cnpjComLetras = ""] = montarCnpjs(1, "Z7");

  for (const { caso, nome } of [
    { caso: "um CPF pontuado", nome: `contrato de ${CPF_DA_CELULA}` },
    { caso: "um CPF só com os algarismos", nome: `contrato ${cpf} antigo` },
    { caso: "um CPF colado a uma palavra", nome: `cpf${cpf}` },
    { caso: "um CPF depois de outro número", nome: `${comVerificadorErrado(cpf)} e ${cpf}` },
    { caso: "um CNPJ pontuado", nome: `contrato de ${CNPJ_DA_ABA}` },
    { caso: "um CNPJ colado a uma palavra", nome: `CNPJ${cnpj}` },
    {
      caso: "um CNPJ com espaço no lugar da barra",
      nome: `loja ${pontuarCnpj(cnpj).replace("/", " ")}`,
    },
    { caso: "um CNPJ com vírgulas", nome: `loja ${pontuarCnpj(cnpj).replaceAll(".", ",")}` },
    { caso: "um CNPJ com um espaço a mais", nome: `loja ${pontuarCnpj(cnpj).replace("-", "- ")}` },
    {
      caso: "um CNPJ com o hífen entre espaços",
      nome: `loja ${pontuarCnpj(cnpj).replace("-", " - ")}`,
    },
    {
      caso: "um CNPJ com um espaço depois de cada ponto",
      nome: `loja ${pontuarCnpj(cnpj).replaceAll(".", ". ")}`,
    },
    {
      caso: "um CNPJ com um espaço depois da barra",
      nome: `loja ${pontuarCnpj(cnpj).replace("/", "/ ")}`,
    },
    {
      caso: "um CNPJ com a barra entre espaços",
      nome: `loja ${pontuarCnpj(cnpj).replace("/", " / ")}`,
    },
    {
      caso: "um CPF com o hífen entre espaços",
      nome: `de ${pontuarCpf(cpf).replace("-", " - ")}`,
    },
    {
      caso: "um CPF com um espaço depois do hífen",
      nome: `de ${pontuarCpf(cpf).replace("-", "- ")}`,
    },
    { caso: "um CPF com um espaço a mais", nome: `de ${pontuarCpf(cpf).replaceAll(".", ". ")}` },
    { caso: "um CNPJ com letras", nome: `contrato ${cnpjComLetras}` },
    {
      caso: "um CNPJ com letras minúsculas",
      nome: `contrato ${pontuarCnpj(cnpjComLetras).toLowerCase()}`,
    },
    { caso: "um CPF mascarado", nome: `contrato de ${MASCARADO}` },
    { caso: "um CPF mascarado sem pontuação", nome: "cpf***258369**" },
    { caso: "um CPF só com os verificadores escondidos", nome: "contrato de 123.456.789-**" },
    { caso: "um e-mail", nome: `contato ${EMAIL}` },
    { caso: "um telefone", nome: `contato ${TELEFONE}` },
    { caso: "um telefone fixo sem pontuação", nome: "contato 8133334444" },
    { caso: "um telefone colado a uma palavra", nome: "cel81975318642" },
    { caso: "um telefone com o código do país", nome: "whats 5581975318642" },
    { caso: "um telefone com o zero antes do DDD", nome: "contato 081 7531 8642" },
    { caso: "um telefone sem o DDD, com o nome de um", nome: "fone do plantão 98765-4321" },
    { caso: "um telefone sem o DDD e sem o hífen, com o nome de um", nome: "Tel 33334444" },
    { caso: "um telefone sem o DDD, colado ao nome de um", nome: "celular987654321" },
    {
      caso: "um CPF dividido por um caractere que inverte a ordem do texto",
      nome: `contrato ${cpf.slice(0, 5)}\u{202E}${cpf.slice(5)}`,
    },
    {
      caso: "um CPF dividido por um espaço sem largura",
      nome: `contrato ${cpf.slice(0, 5)}\u{200B}${cpf.slice(5)}`,
    },
    {
      // O Unicode o trata como letra, e a tela não mostra nada no lugar dele.
      caso: "um CPF dividido por uma letra invisível",
      nome: `contrato ${cpf.slice(0, 5)}\u{3164}${cpf.slice(5)}`,
    },
    {
      caso: "um CPF dividido por um seletor de variação",
      nome: `contrato ${cpf.slice(0, 5)}\u{FE0F}${cpf.slice(5)}`,
    },
    {
      caso: "um CPF dividido por uma tabulação",
      nome: `contrato ${cpf.slice(0, 5)}\t${cpf.slice(5)}`,
    },
    {
      caso: "um telefone cujo anúncio está dividido",
      nome: "celu\u{200B}lar 98765-4321",
    },
    {
      caso: "um CPF que uma tabulação separa de outro número",
      nome: `lote 12\t${cpf}`,
    },
    {
      caso: "um CPF com o hífen entre espaços não separáveis",
      nome: `de ${pontuarCpf(cpf).replace("-", "\u{A0}-\u{A0}")}`,
    },
    {
      caso: "um CPF com o hífen não separável",
      nome: `de ${pontuarCpf(cpf).replace("-", "\u{2011}")}`,
    },
    {
      caso: "um CPF com o sinal de menos",
      nome: `de ${pontuarCpf(cpf).replace("-", "\u{2212}")}`,
    },
    {
      caso: "um CPF com o marcador em forma de hífen",
      nome: `de ${pontuarCpf(cpf).replace("-", "\u{2043}")}`,
    },
    {
      caso: "um CPF mascarado com o hífen não separável",
      nome: `de ${MASCARADO.replace("-", "\u{2011}")}`,
    },
    {
      caso: "um CNPJ com a meia-risca",
      nome: `loja ${pontuarCnpj(cnpj).replace("-", "\u{2013}")}`,
    },
    {
      caso: "um CNPJ com letras e a meia-risca",
      nome: `loja ${pontuarCnpj(cnpjComLetras).replace("-", "\u{2013}")}`,
    },
    {
      caso: "um CNPJ com a barra de fração",
      nome: `loja ${pontuarCnpj(cnpj).replace("/", "\u{2044}")}`,
    },
    {
      caso: "um CNPJ com a barra de divisão",
      nome: `loja ${pontuarCnpj(cnpj).replace("/", "\u{2215}")}`,
    },
    {
      caso: "um CPF com um separador de linha",
      nome: `de ${pontuarCpf(cpf).replace("-", "\u{2028}")}`,
    },
    {
      caso: "um CPF em algarismos de largura inteira",
      nome: `de ${cpf.replace(/\d/g, (n) => String.fromCodePoint(0xff10 + Number(n)))}`,
    },
    {
      caso: "um telefone com o hífen não separável",
      nome: `contato ${TELEFONE.replace("-", "\u{2011}")}`,
    },
    {
      // Com a pontuação comum, o sobrescrito seria mais um algarismo do número.
      caso: "um CPF colado a um algarismo sobrescrito",
      nome: `nota\u{B9}${cpf}`,
    },
    {
      caso: "um CPF com a meia-risca e um algarismo sobrescrito no fim",
      nome: `de ${pontuarCpf(cpf).replace("-", "\u{2013}")}\u{B9}`,
    },
    {
      caso: "um telefone com a meia-risca depois de um algarismo sobrescrito",
      nome: `contato\u{B9}${TELEFONE.replace("-", "\u{2013}")}`,
    },
    {
      caso: "um CNPJ com letras e o hífen entre espaços",
      nome: `loja ${pontuarCnpj(cnpjComLetras).replace("-", " - ")}`,
    },
    {
      caso: "um CNPJ com letras e a barra entre espaços",
      nome: `loja ${pontuarCnpj(cnpjComLetras).replace("/", " / ")}`,
    },
    {
      caso: "um CPF mascarado com o hífen entre espaços",
      nome: `de ${MASCARADO.replace("-", " - ")}`,
    },
  ]) {
    it(`é omitido se traz ${caso}`, async () => {
      const coluna = await analisarColuna(["1", "2"], nome);
      // Só se há nome: a falha não pode escrever o documento no log.
      assert.deepEqual(
        { posicao: coluna.posicao, temNome: coluna.nome !== null, motivo: coluna.nomeOmitido },
        { posicao: 2, temNome: false, motivo: "contem-dado" },
      );
    });
  }

  for (const { caso, nome } of [
    { caso: "anuncia um documento sem trazê-lo", nome: "CPF ou CNPJ" },
    { caso: "tem um ano", nome: "valor em 2024" },
    { caso: "traz um número que não confere", nome: `lote ${comVerificadorErrado(cpf)}` },
    { caso: "traz um CPF com um algarismo a mais", nome: `lote ${cpf}0` },
    { caso: "tem a máscara sem nenhum algarismo", nome: "CPF ***.***.***-**" },
    { caso: "tem um arroba sem um endereço", nome: "usuário @ domínio" },
    { caso: "tem um telefone sem o DDD", nome: "ramal 3333-4444" },
    { caso: "tem dois anos", nome: "período 2023-2024" },
    {
      caso: "tem sinais tipográficos e nenhum dado",
      nome: "área em m\u{B2}, 2023\u{2013}2024\u{A0}\u{2044} loja",
    },
    { caso: "anuncia telefone e tem um ano", nome: "telefone em 2024" },
    { caso: "anuncia telefone e tem um número maior", nome: "telefone do lote 3333444455556" },
    { caso: "traz um telefone com um algarismo a mais", nome: "lote 81975318642001" },
    { caso: "traz um telefone com um algarismo antes", nome: "lote 78133334444" },
  ]) {
    it(`aparece se ${caso}`, async () => {
      const coluna = await analisarColuna(["1", "2"], nome);
      assert.equal(coluna.nome === nome, true, "o nome não veio como na planilha");
      assert.equal(coluna.nomeOmitido, null);
    });
  }

  it("é omitido em todas as colunas se o cabeçalho é incerto", async () => {
    const { cabecalho, colunas } = await analisarCsv(`${PESSOA};;Recife\nAna;Lima;Olinda\n`);
    assert.equal(cabecalho, "incerto");
    assert.deepEqual(
      colunas.map(({ posicao, nome, nomeOmitido }) => ({ posicao, nome, nomeOmitido })),
      [
        { posicao: 1, nome: null, nomeOmitido: "cabecalho-incerto" },
        // Sem nome na planilha, não há o que omitir.
        { posicao: 2, nome: null, nomeOmitido: null },
        { posicao: 3, nome: null, nomeOmitido: "cabecalho-incerto" },
      ],
    );
  });
});

describe("o nome da aba", () => {
  it("é omitido só se traz um dado", async () => {
    const conteudo = montarFolha(
      `<row r="1">${celulaDeTexto("A1", "idade")}</row><row r="2"><c r="A2"><v>31</v></c></row>`,
    );
    const abas = [
      { nome: "Clientes", conteudo },
      // O Excel não aceita a barra no nome de uma aba.
      { nome: `Loja ${CNPJ_DA_ABA.replace("/", "-")}`, conteudo },
    ];
    const { tabelas } = await analisarUm(new Blob([montarZip(partesComAbas(abas))]));
    assert.deepEqual(
      tabelas.map(({ aba, nome, nomeOmitido }) => ({ aba, nome, nomeOmitido })),
      [
        { aba: 1, nome: "Clientes", nomeOmitido: null },
        { aba: 2, nome: null, nomeOmitido: "contem-dado" },
      ],
    );
  });
});
