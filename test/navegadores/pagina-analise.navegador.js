/**
 * @file A página analisando planilhas no Chromium, no Firefox e no WebKit: da escolha ao total, uma
 * só ou várias juntas, a de exemplo, o cancelamento e a falha.
 *
 * Confere o que a pessoa vê e, principalmente, o que não pode acontecer: um pedido depois de a
 * página abrir, um envio feito de dentro do worker, um valor da planilha na tela.
 *
 * O nome não termina em `.test.js` de propósito: `pnpm test` não pede navegador instalado. Este
 * arquivo roda com `pnpm test:navegadores`.
 */

// @ts-check

import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, describe, it } from "node:test";

import { lerPlanilha } from "../../public/js/motor/planilha/ler-planilha.js";
import { servir } from "../../scripts/servir.mjs";
import { NAVEGADORES } from "../ajudas/abrir-navegador.js";
import { abrirServidor } from "../ajudas/abrir-servidor.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCpf,
  semZeros,
} from "../ajudas/montar-documentos.js";
import {
  celulaDeTexto,
  cortarNoMeio,
  estragarParte,
  montarFolha,
  montarZip,
  partesComAbas,
} from "../ajudas/montar-xlsx.js";

/** @import { Server } from "node:http" */
/** @import { TestContext } from "node:test" */
/** @import { Browser, BrowserContextOptions, Page, Worker as WorkerAberto } from "playwright" */

/**
 * O que o teste entrega à página. A pasta só pode ser solta: a janela de escolha não a devolve.
 *
 * @typedef {{ name: string, mimeType: string, buffer: Buffer, pasta?: true }} Arquivo
 */

const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

// O título do começo da página, escrito aqui de novo: é por ele que se sabe que ela voltou.
const COMECO = "Encontre CPFs, e-mails e telefones na sua planilha e saiba de quantas pessoas são";

// A menor que a página atende, as duas do desenho e as vizinhas de cada quebra do leiaute.
const LARGURAS = [360, 390, 719, 720, 1279, 1280, 1440];

// Onde a página aberta guarda as mensagens que o teste segurou.
const SEGURADAS = "mensagensSeguradas";

// Onde ela guarda os workers que criou.
const WORKERS = "workersCriados";

// Onde um worker, depois do `prenderLeitura`, anota os arquivos que começou a ler e se ainda prende
// os dois que não acabam.
const LIDOS = "arquivosLidos";
const PRENDE = "prendeALeitura";

// Onde a página guarda o texto copiado ou como responder a uma cópia que demora.
const COPIA = "copiaDoTeste";

// Onde ela anota quantas linhas havia a cada quadro.
const QUADROS = "linhasPorQuadro";

// Uma tela que não vem falha logo: nenhuma destas planilhas leva um segundo.
const PRAZO_DA_TELA = 10_000;

// Mais do que o segundo que a página dá à leitura cancelada para parar.
const DEPOIS_DO_PRAZO = 1_500;

// ---------------------------------------------------------------------------
// AS PLANILHAS
// ---------------------------------------------------------------------------

// Dois grupos: o que está no cabeçalho e na aba não pode repetir um das linhas.
const CPFS = montarCpfs(4);
const [DO_CABECALHO = "", DA_ABA = ""] = montarCpfs(2, "7");

/**
 * Monta um arquivo para entregar à página.
 *
 * @param {string} name O nome.
 * @param {string | Uint8Array} conteudo O conteúdo.
 * @returns {Arquivo} O arquivo.
 */
const arquivo = (name, conteudo) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: Buffer.from(conteudo),
});

// Três pessoas em quatro linhas; a última tem um e-mail e nenhum CPF.
const CLIENTES = arquivo(
  "clientes.csv",
  [
    "Nome;Documento;E-mail;Recado",
    ...[0, 1, 2, 0].map(
      (pessoa, i) => `Cliente ${i};${pontuarCpf(CPFS[pessoa] ?? "")};c${i}@exemplo.com.br;ok`,
    ),
    "Cliente 5;;c5@exemplo.com.br;ok",
    "",
  ].join("\r\n"),
);

// Uma pessoa só, para o total não se confundir com o da primeira.
const OUTRA = arquivo("outra.csv", `Documento\r\n${pontuarCpf(CPFS[3] ?? "")}\r\n`);

// As mesmas três pessoas, em arquivos cuja leitura não acaba: o `prenderLeitura` os reconhece pelo
// nome.
const SEM_FIM = { ...CLIENTES, name: "sem-fim.csv" };
const PRESA = { ...CLIENTES, name: "presa.csv" };

/**
 * Diz a letra de uma coluna.
 *
 * @param {number} i A posição dela, a partir de 0.
 * @returns {string} A letra ou, depois da 26ª, as letras.
 */
const letra = (i) =>
  (i < 26 ? "" : letra(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

/**
 * Escreve uma linha de uma aba.
 *
 * @param {number} numero O número dela.
 * @param {string[]} valores As células, a partir da coluna A.
 * @returns {string} O elemento `row`.
 */
const linha = (numero, valores) =>
  `<row r="${numero}">${valores
    .map((valor, i) => celulaDeTexto(`${letra(i)}${numero}`, valor))
    .join("")}</row>`;

// O que não pode aparecer: um valor de cada tipo, um texto comum, e o CPF no cabeçalho e na aba.
const PLANTADOS = [
  pontuarCpf(CPFS[0] ?? ""),
  "plantado@exemplo.com.br",
  "(81) 98765-4321",
  "texto comum plantado",
  DO_CABECALHO,
  DA_ABA,
];

// Traz os valores acima em cada lugar de onde poderiam vazar: células, cabeçalho e nome da aba.
const PLANTADA = arquivo(
  "plantada.xlsx",
  montarZip(
    partesComAbas([
      {
        nome: `Ficha ${DA_ABA}`,
        conteudo: montarFolha(
          linha(1, ["Documento", "E-mail", "Celular", "Recado", `Ficha ${DO_CABECALHO}`]) +
            linha(2, [...PLANTADOS.slice(0, 4), "ok"]) +
            linha(3, [pontuarCpf(CPFS[1] ?? ""), "b@exemplo.com.br", "(81) 98765-1234", "", "ok"]),
        ),
      },
    ]),
  ),
);

// Uma pessoa que está também na primeira e uma que não está.
const REPETIDA = arquivo(
  "repetida.csv",
  `Documento\r\n${pontuarCpf(CPFS[0] ?? "")}\r\n${pontuarCpf(CPFS[3] ?? "")}\r\n`,
);

/** @type {Arquivo} */
const PASTA = { ...arquivo("planilhas", ""), pasta: true };

// As que a página explica, em vez de contar pessoas.
const VAZIA = arquivo("vazia.csv", "");
const EMPRESAS = arquivo("empresas.csv", `Empresa;CNPJ\r\nUma;${montarCnpjs(1)[0]}\r\n`);
const SERVIDORES = arquivo(
  "servidores.csv",
  "Matrícula;CPF\r\n7001;***.201.301-**\r\n7002;***.202.302-**\r\n",
);
const ESTOQUE = arquivo("estoque.csv", "Produto;Preço\r\nLápis;3,90\r\n");

const DADOS_DO_ESTOQUE = montarFolha(linha(1, ["Produto", "Preço"]) + linha(2, ["Lápis", "3,90"]));
const ESTOQUE_COMENTADO = arquivo(
  "comentado.xlsx",
  montarZip(
    partesComAbas([
      {
        nome: "Loja",
        conteudo: DADOS_DO_ESTOQUE,
        relacoes: [{ tipo: "comments", alvo: "../comments1.xml" }],
      },
    ]),
  ),
);
const ESTOQUE_EM_ABAS = arquivo(
  "abas.xlsx",
  montarZip(
    partesComAbas([
      { nome: "Loja", conteudo: DADOS_DO_ESTOQUE },
      { nome: "Depósito", conteudo: DADOS_DO_ESTOQUE },
    ]),
  ),
);
const ESTOQUE_OCULTO = arquivo(
  "oculto.xlsx",
  montarZip(
    partesComAbas([
      {
        nome: "Painel",
        conteudo: "<chartsheet/>",
        tipo: "chartsheet",
        parte: "xl/chartsheets/sheet1.xml",
      },
      { nome: "Depósito", conteudo: DADOS_DO_ESTOQUE, estado: "hidden" },
    ]),
  ),
);

// As que não foram lidas inteiras. A aba cortada no meio entrega o começo; a que não é XML, nada.
const ILEGIVEL = { nome: "Metas", conteudo: "isto não é XML" };
const FORMULA = `<row r="2"><c r="A2"><f>SUM(A3:A4)</f></c>${celulaDeTexto("B2", pontuarCpf(CPFS[0] ?? ""))}</row>`;
const ANTIGAS = Array.from({ length: 2_000 }, (_, i) =>
  linha(i + 2, [`Cliente ${i * 7_919}`, pontuarCpf(CPFS[i % 3] ?? "")]),
);
const PELA_METADE = arquivo(
  "metade.xlsx",
  montarZip(
    partesComAbas([
      { nome: "Vendas", conteudo: montarFolha(linha(1, ["Total", "Documento"]) + FORMULA) },
      {
        nome: "Antigas",
        conteudo: montarFolha(linha(1, ["Cliente", "Documento"]) + ANTIGAS.join("")),
      },
      ILEGIVEL,
    ]).map((parte) =>
      parte.nome === "xl/worksheets/sheet2.xml" ? estragarParte(parte, cortarNoMeio) : parte,
    ),
  ),
);
// A última linha tem mais colunas do que o motor lê.
const LARGA = arquivo(
  "larga.csv",
  `Documento;Recado\r\n${pontuarCpf(CPFS[0] ?? "")};ok\r\nx${";y".repeat(16_500)}\r\n`,
);
const ESTOQUE_ILEGIVEL = arquivo(
  "ilegivel.xlsx",
  montarZip(partesComAbas([{ nome: "Loja", conteudo: DADOS_DO_ESTOQUE }, ILEGIVEL])),
);

// Mais colunas do que as linhas que a página monta por vez.
const POR_BLOCO = 200;
const MAXIMO_DE_COLUNAS = 16_384;
const NOMES_DE_COLUNA = Array.from({ length: MAXIMO_DE_COLUNAS }, (_, i) => `Campo ${i + 1}`);

/**
 * Monta um CSV em que todas as colunas têm o mesmo valor.
 *
 * @param {string} name O nome do arquivo.
 * @param {number} quantas As colunas.
 * @param {string} valor O valor.
 * @returns {Arquivo} O arquivo.
 */
const comColunas = (name, quantas, valor) =>
  arquivo(
    name,
    `${NOMES_DE_COLUNA.slice(0, quantas).join(";")}\r\n${Array(quantas).fill(valor).join(";")}\r\n`,
  );

const ENORMES = comColunas("enorme.csv", MAXIMO_DE_COLUNAS, pontuarCpf(CPFS[0] ?? ""));
// Um número: com um texto, o motor não teria certeza de que a primeira linha é o cabeçalho.
const SEM_NADA = comColunas("sem-nada.csv", 450, "1");
// Três abas, que juntas também não podem parar a página.
const ABAS_LARGAS = arquivo(
  "abas-largas.xlsx",
  montarZip(
    partesComAbas(
      ["Uma", "Duas", "Três"].map((nome) => ({
        nome,
        conteudo: montarFolha(
          linha(1, NOMES_DE_COLUNA.slice(0, 450)) +
            linha(2, Array(450).fill(pontuarCpf(CPFS[0] ?? ""))),
        ),
      })),
    ),
  ),
);

// Um e-mail no título acima da tabela e outro no nome de uma coluna, que por isso é omitido.
const COM_TITULO = arquivo(
  "titulo.csv",
  [
    "Relação enviada por ana@exemplo.com.br",
    "Recado;Turma;contato de bia@exemplo.com.br",
    `ok;A;${pontuarCpf(CPFS[0] ?? "")}`,
    `ok;B;${pontuarCpf(CPFS[1] ?? "")}`,
    "",
  ].join("\r\n"),
);
// Nenhuma coluna tem só dado: a primeira linha pode ser um cabeçalho ou uma pessoa.
const SEM_CERTEZA = arquivo(
  "incerto.csv",
  "Ana;Recife\r\nBia;Olinda\r\nCarla;avisar em carla@exemplo.com.br\r\n",
);
// Um CPF a cada 20 linhas e um e-mail a cada duas: 12 e 120.
const CITADAS = arquivo(
  "citadas.csv",
  [
    "Preço;Recado;Nota",
    ...Array.from(
      { length: 240 },
      (_, i) =>
        `3,90;${i % 20 === 0 ? `CPF ${pontuarCpf(CPFS[0] ?? "")}` : "nenhum"};${i % 2 === 0 ? "avisar ana@exemplo.com.br" : "nenhuma"}`,
    ),
    "",
  ].join("\r\n"),
);
// Dois CPFs sem o zero do começo e, no protocolo, um número que só por acaso passa no cálculo.
const [POR_ACASO = "", ...PROTOCOLOS] = montarCpfs(5, "5");
const SEM_ZEROS = arquivo(
  "zeros.csv",
  [
    "CPF;Protocolo",
    ...[...montarCpfs(2, "01").map(semZeros), ...CPFS.slice(0, 3)].map(
      (cpf, i) => `${cpf};${i === 0 ? POR_ACASO : comVerificadorErrado(PROTOCOLOS[i - 1] ?? "")}`,
    ),
    "",
  ].join("\r\n"),
);

// Nomes feitos para virar marcação, quebrar o leiaute ou trocar de lugar o texto em volta. O
// arquivo do computador não chega a tanto: o nome dele tem menos de 300 caracteres.
const MARCACAO = "<img src=x onerror=alert(1)>";
const MARCACAO_NO_XML = "&lt;img src=x onerror=alert(1)&gt;";
const INVERTIDO = "Ven\u{202E}das";
const ENORME = "x".repeat(5_000);
const NOME_HOSTIL = `${MARCACAO}${INVERTIDO}${"x".repeat(250)}`;
const HOSTIL = arquivo(
  `${NOME_HOSTIL}.xlsx`,
  montarZip(
    partesComAbas(
      [MARCACAO_NO_XML, INVERTIDO, ENORME].map((nome) => ({
        nome,
        conteudo: montarFolha(
          linha(1, [MARCACAO_NO_XML, INVERTIDO, ENORME, `${ENORME}2`]) +
            linha(2, ["ok", "ok", pontuarCpf(CPFS[0] ?? ""), "ok"]),
        ),
      })),
    ),
  ),
);

// O apoio à comunicação de incidente, escrito aqui de novo.
const TITULO_DA_COMUNICACAO = "Houve um incidente com este arquivo?";
const COPIAR_APOIO = "Copiar texto de apoio";
const APOIO_COPIADO = "Texto de apoio copiado";
const COPIA_RECUSADA = "O navegador não deixou copiar. Selecione o texto e copie:";
const PAGINA_DA_ANPD =
  "https://www.gov.br/anpd/pt-br/canais_atendimento/agente-de-tratamento/comunicado-de-incidente-de-seguranca-cis/comunicacao-de-incidentes-de-seguranca";

// O que a tela diz quando nada foi achado, escrito aqui de novo.
const NADA = "Nenhum CPF, CNPJ, e-mail ou telefone encontrado";
const PROCURADOS = [
  "São os quatro dados que a página procura.",
  "Nome, endereço, data de nascimento, RG, cartão, dado de saúde e outros não são procurados. Uma planilha sem achados ainda pode ter dado pessoal.",
];

const NADA_NA_PARTE_LIDA = "Nenhum CPF, CNPJ, e-mail ou telefone na parte lida";
const SALVAR_COPIA =
  "Abra o arquivo no Excel ou no LibreOffice, salve uma cópia e analise a cópia.";
const LINHAS_DO_CSV =
  "Os números são das linhas do arquivo. No Excel, podem ser outros se alguma célula tiver quebra de linha.";
const NOME_COM_DADO = "O nome contém um dos dados procurados.";

const SO_ARQUIVOS = "A página só analisa arquivos. Abra a pasta e escolha as planilhas.";

// Nenhuma tela pode dizer isto da planilha.
const CHAMA_DE_SEGURA = /segur[ao]|limp[ao]|livre|sem dados? pessoa/i;

// ---------------------------------------------------------------------------
// O QUE RODA DENTRO DA PÁGINA
// ---------------------------------------------------------------------------

/**
 * Solta arquivos num elemento, como o mouse faria.
 *
 * Só o mouse de verdade consegue soltar uma pasta: aqui, ela é um arquivo de que o navegador
 * responde, a quem pergunta, que é uma pasta.
 *
 * @param {Page} pagina A página aberta.
 * @param {string} seletor Onde.
 * @param {Arquivo | Arquivo[]} soltos Um ou mais.
 * @param {boolean} [depoisDeCancelar=false] Se antes o botão "Cancelar" é acionado, sem que a
 *   página receba nada do worker entre os dois.
 * @returns {Promise<boolean>} `true` se a página impediu o navegador de abri-los.
 */
const soltar = (pagina, seletor, soltos, depoisDeCancelar = false) =>
  pagina.locator(seletor).evaluate(
    (no, { lista, cancelar }) => {
      const transferencia = new DataTransfer();
      for (const { nome, conteudo } of lista) {
        transferencia.items.add(new File([Uint8Array.from(conteudo)], nome));
      }
      const pastas = lista.filter(({ pasta }) => pasta).map(({ nome }) => nome);
      if (pastas.length > 0) {
        DataTransferItem.prototype.webkitGetAsEntry = function () {
          const isDirectory = pastas.includes(this.getAsFile()?.name ?? "");
          return /** @type {FileSystemEntry} */ ({ isDirectory, isFile: !isDirectory });
        };
      }
      const evento = new DragEvent("drop", {
        dataTransfer: transferencia,
        bubbles: true,
        cancelable: true,
      });
      if (cancelar) {
        const botoes = [...document.querySelectorAll("button")];
        botoes.find(({ textContent }) => textContent === "Cancelar")?.click();
      }
      no.dispatchEvent(evento);
      return evento.defaultPrevented;
    },
    {
      lista: [soltos].flat().map(({ name, buffer, pasta }) => ({
        nome: name,
        conteudo: [...buffer],
        pasta: pasta ?? false,
      })),
      cancelar: depoisDeCancelar,
    },
  );

/**
 * Passa algo por cima da página, sem soltar.
 *
 * @param {Page} pagina A página aberta.
 * @param {"arquivo" | "texto"} oQue O que está sendo arrastado.
 * @returns {Promise<{ aceito: boolean, contorno: string }>} Se a página aceita recebê-lo e o
 *   contorno do cartão.
 */
const arrastar = (pagina, oQue) =>
  pagina.locator("footer").evaluate((no, tipo) => {
    const transferencia = new DataTransfer();
    if (tipo === "arquivo") transferencia.items.add(new File(["x"], "a.csv"));
    else transferencia.setData("text/plain", "um texto");
    const evento = new DragEvent("dragover", {
      dataTransfer: transferencia,
      bubbles: true,
      cancelable: true,
    });
    no.dispatchEvent(evento);
    const cartao = /** @type {Element} */ (document.querySelector(".envio"));
    return { aceito: evento.defaultPrevented, contorno: getComputedStyle(cartao).outlineStyle };
  }, oQue);

/**
 * Faz a página guardar os pedidos aos workers em vez de os entregar, e os próprios workers.
 *
 * @param {Page} pagina A página, antes de abrir.
 * @returns {Promise<unknown>} Quando estiver pronto.
 */
const segurarPedidos = (pagina) =>
  pagina.addInitScript(
    ({ seguradas, criados }) => {
      /** @type {(() => void)[]} */
      const pedidos = [];
      /** @type {Worker[]} */
      const workers = [];
      Reflect.set(globalThis, seguradas, pedidos);
      Reflect.set(globalThis, criados, workers);
      const entregar = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (/** @type {unknown} */ pedido) {
        pedidos.push(() => entregar.call(this, pedido));
      };
      globalThis.Worker = class extends Worker {
        /** @param {ConstructorParameters<typeof Worker>} argumentos Os do construtor. */
        constructor(...argumentos) {
          super(...argumentos);
          workers.push(this);
        }
      };
    },
    { seguradas: SEGURADAS, criados: WORKERS },
  );

/**
 * Entrega aos workers os pedidos guardados.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<number>} Quantos eram.
 */
const entregarPedidos = (pagina) =>
  pagina.evaluate((nome) => {
    const pedidos = /** @type {(() => void)[]} */ (Reflect.get(globalThis, nome));
    const quantos = pedidos.length;
    for (const entregar of pedidos.splice(0)) entregar();
    return quantos;
  }, SEGURADAS);

/**
 * Faz um worker nunca acabar de ler dois arquivos, e anotar o nome de cada um que começa a ler.
 *
 * O `sem-fim.csv` entrega uma linha atrás da outra, sem nenhuma pausa: o worker só ouve a página se
 * a leitura ceder a vez. Ele acaba se o `soltarLeitura` o deixar. O `presa.csv` nunca entrega nada,
 * e a leitura dele não tem como parar.
 *
 * @param {WorkerAberto} worker O worker, já carregado.
 * @returns {Promise<void>} Quando estiver pronto.
 */
const prenderLeitura = (worker) =>
  worker.evaluate(
    ({ onde, prende }) => {
      /** @type {string[]} */
      const lidos = [];
      Reflect.set(globalThis, onde, lidos);
      Reflect.set(globalThis, prende, true);
      const ler = Blob.prototype.stream;
      // Uma `function`, e não uma seta: o `this` é o arquivo que está sendo lido.
      Blob.prototype.stream = function () {
        const nome = this instanceof File ? this.name : "";
        if (nome && lidos.at(-1) !== nome) lidos.push(nome);
        const presa = Reflect.get(globalThis, prende) && nome;
        if (presa === "presa.csv") return new ReadableStream();
        if (presa !== "sem-fim.csv") return ler.call(this);
        const linha = new TextEncoder().encode("um;dois\r\n");
        return new ReadableStream({
          pull: (controle) => {
            if (Reflect.get(globalThis, prende)) controle.enqueue(linha.slice());
            else controle.close();
          },
        });
      };
    },
    { onde: LIDOS, prende: PRENDE },
  );

/**
 * Deixa um worker ler até o fim os arquivos que não acabavam.
 *
 * @param {WorkerAberto} worker O worker, depois do `prenderLeitura`.
 * @returns {Promise<unknown>} Quando estiver pronto.
 */
const soltarLeitura = (worker) =>
  worker.evaluate((prende) => Reflect.set(globalThis, prende, false), PRENDE);

/**
 * Prepara os dois workers com o `prenderLeitura` e descobre qual deles trabalha: o Firefox não os
 * lista na ordem em que a página os criou.
 *
 * @param {Page} pagina A página, com os dois já carregados; no fim, mostra o resultado de `OUTRA`.
 * @returns {Promise<{ emUso: WorkerAberto, reserva: WorkerAberto }>} O que trabalha e o de reserva.
 */
const separarWorkers = async (pagina) => {
  const [um, outro, ...demais] = pagina.workers();
  assert.ok(um && outro && demais.length === 0);
  await prenderLeitura(um);
  await prenderLeitura(outro);
  await soltar(pagina, "footer", OUTRA);
  await esperarTitulo(pagina, "1 pessoa");
  return (await lerNomes(um)).length > 0
    ? { emUso: um, reserva: outro }
    : { emUso: outro, reserva: um };
};

/**
 * Espera o worker começar a ler um arquivo.
 *
 * @param {WorkerAberto} worker O worker, depois do `prenderLeitura`.
 * @param {string} nome O nome do arquivo.
 * @returns {Promise<void>} Quando a leitura começou.
 */
const esperarLeitura = async (worker, nome) => {
  const prazo = Date.now() + PRAZO_DA_TELA;
  while ((await lerNomes(worker)).at(-1) !== nome) {
    assert.ok(Date.now() < prazo, `o worker não começou a ler ${nome}`);
  }
};

/**
 * Lista os arquivos que o worker começou a ler. O motor abre o mesmo arquivo várias vezes seguidas,
 * e elas contam como uma.
 *
 * @param {WorkerAberto} worker O worker, depois do `prenderLeitura`.
 * @returns {Promise<string[]>} Os nomes, na ordem.
 */
const lerNomes = (worker) => worker.evaluate((onde) => Reflect.get(globalThis, onde), LIDOS);

/**
 * Provoca, dentro do worker, um erro que ninguém trata.
 *
 * @param {WorkerAberto} worker O worker.
 * @returns {Promise<void>} Quando o erro foi marcado para acontecer.
 */
const derrubar = (worker) =>
  worker.evaluate(() => {
    setTimeout(() => {
      throw new Error("falha provocada");
    });
  });

/**
 * Avisa a página de que um worker falhou, como o navegador avisaria.
 *
 * @param {Page} pagina A página, aberta com o `segurarPedidos`.
 * @param {number} qual O worker, na ordem em que a página os criou.
 * @returns {Promise<void>} Quando ela foi avisada.
 */
const avisarFalha = (pagina, qual) =>
  pagina.evaluate(
    ({ onde, posicao }) => {
      const workers = /** @type {Worker[]} */ (Reflect.get(globalThis, onde));
      workers[posicao]?.dispatchEvent(new ErrorEvent("error", { cancelable: true }));
    },
    { onde: WORKERS, posicao: qual },
  );

/**
 * Faz a página guardar o texto de cada cópia que o navegador aceitou.
 *
 * @param {Page} pagina A página, antes de abrir.
 * @returns {Promise<unknown>} Quando estiver pronto.
 */
const anotarCopia = (pagina) =>
  pagina.addInitScript((onde) => {
    const escrever = Clipboard.prototype.writeText;
    Clipboard.prototype.writeText = async function (texto) {
      await escrever.call(this, texto);
      Reflect.set(globalThis, onde, texto);
    };
  }, COPIA);

/**
 * Cola o que está na área de transferência e o devolve. Só o Chromium deixa um script a ler.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<string>} O texto colado.
 */
const colar = async (pagina) => {
  await pagina.evaluate(() => {
    const campo = document.createElement("textarea");
    campo.id = "colado";
    document.body.append(campo);
    campo.focus();
  });
  await pagina.keyboard.press("ControlOrMeta+V");
  const campo = pagina.locator("#colado");
  const texto = await campo.inputValue();
  await campo.evaluate((no) => no.remove());
  return texto;
};

/**
 * Troca o que o navegador faz com um pedido de cópia.
 *
 * @param {Page} pagina A página, antes de abrir.
 * @param {"recusa" | "não tem" | "demora"} comoReage Se ele a recusa, se nem tem a área de
 *   transferência, como fora de um endereço seguro, ou se só responde quando o `responderCopia`
 *   manda.
 * @returns {Promise<unknown>} Quando estiver pronto.
 */
const trocarCopia = (pagina, comoReage) =>
  pagina.addInitScript(
    ({ reacao, onde }) => {
      /** @returns {Promise<void>} A resposta. */
      const writeText = () =>
        reacao === "recusa"
          ? Promise.reject(new DOMException("recusada", "NotAllowedError"))
          : new Promise((resolver) => Reflect.set(globalThis, onde, resolver));
      Object.defineProperty(navigator, "clipboard", {
        value: reacao === "não tem" ? undefined : { writeText },
      });
    },
    { reacao: comoReage, onde: COPIA },
  );

/**
 * Faz o navegador recusar a cópia.
 *
 * @param {Page} pagina A página, antes de abrir.
 * @returns {Promise<unknown>} Quando estiver pronto.
 */
const recusarCopia = (pagina) => trocarCopia(pagina, "recusa");

/**
 * Tira do navegador a ancoragem da rolagem, como num Safari anterior ao 27: ele não a tem e diz
 * isso à página.
 *
 * @param {Page} pagina A página, antes de abrir.
 * @returns {Promise<unknown>} Quando estiver pronto.
 */
const tirarAncoragem = (pagina) =>
  pagina.addInitScript(() => {
    const { supports } = CSS;
    Reflect.set(
      CSS,
      "supports",
      (/** @type {string[]} */ ...pedido) =>
        pedido[0] !== "overflow-anchor" && Reflect.apply(supports, CSS, pedido),
    );
    const folha = new CSSStyleSheet();
    folha.replaceSync("* { overflow-anchor: none; }");
    document.adoptedStyleSheets = [folha];
  });

/**
 * Responde que a cópia deu certo, depois do `trocarCopia` com "demora".
 *
 * @param {Page} pagina A página.
 * @returns {Promise<void>} Quando a página já tratou a resposta.
 */
const responderCopia = (pagina) =>
  pagina.evaluate(async (onde) => {
    Reflect.get(globalThis, onde)();
    await new Promise((resolver) => setTimeout(resolver));
  }, COPIA);

/**
 * Diz onde está o foco.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<string>} O texto do elemento.
 */
const lerFoco = (pagina) =>
  pagina.evaluate(() => /** @type {HTMLElement} */ (document.activeElement).innerText);

/**
 * Lê o contorno do foco de cada controle à vista e diz se algo o corta. O estilo calculado não
 * basta: quem esconde o que sai da própria caixa apaga o contorno sem mudar o estilo dele.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<{ controle: string, estilo: string, cortadoPor: string[] }[]>} O texto de cada
 *   um, o estilo do contorno e as classes ou os nomes dos elementos que o cortam.
 */
const lerContornos = async (pagina) => {
  // Depois de uma tecla, o navegador mostra o contorno também no foco dado pelo código.
  await pagina.keyboard.press("Tab");
  return pagina
    .locator("a:visible, button:visible, summary:visible, textarea:visible")
    .evaluateAll((controles) =>
      controles.map((controle) => {
        /** @type {HTMLElement} */ (controle).focus();
        const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(controle);
        const folga = parseFloat(outlineWidth) + parseFloat(outlineOffset);
        const caixa = controle.getBoundingClientRect();
        const cortadoPor = [];
        for (let no = controle.parentElement; no && no !== document.body; no = no.parentElement) {
          const estilo = getComputedStyle(no);
          if (estilo.overflow === "visible") continue;
          const { left, top, right, bottom } = no.getBoundingClientRect();
          // O corte é na parte de dentro da borda. O `clientHeight` não serve: ele arredonda, e
          // acusaria um corte numa lista de altura quebrada.
          const cabe =
            caixa.left - folga >= left + parseFloat(estilo.borderLeftWidth) &&
            caixa.top - folga >= top + parseFloat(estilo.borderTopWidth) &&
            caixa.right + folga <= right - parseFloat(estilo.borderRightWidth) &&
            caixa.bottom + folga <= bottom - parseFloat(estilo.borderBottomWidth);
          if (!cabe) cortadoPor.push(no.className || no.localName);
        }
        return {
          controle: /** @type {HTMLElement} */ (controle).innerText,
          estilo: outlineStyle,
          cortadoPor,
        };
      }),
    );
};

/**
 * Confere, em cada largura, que nada passa da borda direita da página.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<void>} Quando todas foram conferidas.
 */
const conferirLarguras = async (pagina) => {
  for (const width of LARGURAS) {
    await pagina.setViewportSize({ width, height: 800 });
    // O `overflow-x: clip` do corpo esconderia a sobra: cada elemento é medido.
    const sobras = await pagina.evaluate(() =>
      [...document.querySelectorAll("body *")]
        .filter((no) => !no.closest(".oculto-visual"))
        .filter((no) => no.getBoundingClientRect().right > document.documentElement.clientWidth)
        .map((no) => no.outerHTML.slice(0, 80)),
    );
    assert.deepEqual(sobras, [], `a ${width} px`);
  }
};

/**
 * Mede o contraste entre a parte cheia da barra de andamento e o trilho, nas cores que a tela
 * mostra: as do CSS são transparentes e se somam ao que está embaixo.
 *
 * @param {Page} pagina A página, na espera, com a ponta esquerda da barra cheia e a direita vazia.
 * @returns {Promise<number>} O contraste, como na WCAG: de 1 a 21.
 */
const medirBarra = async (pagina) => {
  // Sem animação, a foto pega o pedaço que vai e volta no começo da barra.
  const foto = await pagina.locator("progress").screenshot({ animations: "disabled" });
  const [cheia = 0, trilho = 0] = await pagina.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (letraDaVez) => letraDaVez.charCodeAt(0));
    const imagem = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const quadro = document.createElement("canvas");
    quadro.width = imagem.width;
    quadro.height = imagem.height;
    const desenho = quadro.getContext("2d");
    if (desenho === null) throw new Error("O navegador não desenha a foto da barra");
    desenho.drawImage(imagem, 0, 0);
    return [0.1, 0.9].map((parte) => {
      const x = Math.round(imagem.width * parte);
      const [r = 0, g = 0, b = 0] = desenho.getImageData(x, imagem.height >> 1, 1, 1).data;
      const [vermelho = 0, verde = 0, azul = 0] = [r, g, b].map((cor) =>
        cor / 255 <= 0.04045 ? cor / 255 / 12.92 : ((cor / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * vermelho + 0.7152 * verde + 0.0722 * azul;
    });
  }, foto.toString("base64"));
  return (Math.max(cheia, trilho) + 0.05) / (Math.min(cheia, trilho) + 0.05);
};

/**
 * Lê as linhas em que o navegador quebrou o título à vista.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<string[][]>} As palavras de cada linha.
 */
const lerLinhasDoTitulo = (pagina) =>
  pagina.locator("h1:visible").evaluate((titulo) => {
    /** @type {Map<number, string[]>} */
    const linhas = new Map();
    const textos = document.createTreeWalker(titulo, NodeFilter.SHOW_TEXT);
    while (textos.nextNode()) {
      const no = /** @type {Text} */ (textos.currentNode);
      for (const { 0: palavra, index } of no.data.matchAll(/\S+/g)) {
        const trecho = document.createRange();
        trecho.setStart(no, index);
        trecho.setEnd(no, index + palavra.length);
        const altura = Math.round(trecho.getBoundingClientRect().top);
        linhas.set(altura, [...(linhas.get(altura) ?? []), palavra]);
      }
    }
    return [...linhas.values()];
  });

/**
 * Abre a lista do apoio à comunicação de incidente, que só então é montada.
 *
 * @param {Page} pagina A página, com um resultado que tem achado.
 * @returns {Promise<import("playwright").Locator>} O que há dentro dela.
 */
const abrirComunicacao = async (pagina) => {
  await pagina.locator(".apoio-anpd > summary").click();
  const ficha = pagina.locator(".apoio-anpd > .ficha");
  await ficha.getByRole("button", { name: COPIAR_APOIO }).waitFor();
  return ficha;
};

/**
 * Junta os espaços de um texto, para comparar o da tela, partido em linhas, com o copiado.
 *
 * @param {string} texto O texto.
 * @returns {string} O mesmo, numa linha só.
 */
const juntarEspacos = (texto) => texto.replace(/\s+/g, " ").trim();

/**
 * Abre todas as listas da tela. A das colunas sem achado e a do apoio só são preenchidas quando
 * abrem.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<void>} Quando nenhuma estiver vazia.
 */
const abrirListas = async (pagina) => {
  await pagina.locator("#tela details").evaluateAll((listas) => {
    for (const lista of listas) lista.setAttribute("open", "");
  });
  await pagina.locator("#tela details > :empty").first().waitFor({ state: "detached" });
};

/**
 * Anota, a cada quadro, quantos elementos há, sempre que o número muda.
 *
 * @param {Page} pagina A página.
 * @param {string} seletor Quais.
 * @returns {Promise<void>} Quando estiver anotando.
 */
const anotarQuadros = (pagina, seletor) =>
  pagina.evaluate(
    ({ quais, onde }) => {
      /** @type {number[]} */
      const quadros = [];
      Reflect.set(globalThis, onde, quadros);
      // Pedido antes do quadro da página, ele vê o que ela pôs até o quadro anterior.
      const anotar = () => {
        const quantos = document.querySelectorAll(quais).length;
        if (quantos !== (quadros.at(-1) ?? 0)) quadros.push(quantos);
        requestAnimationFrame(anotar);
      };
      requestAnimationFrame(anotar);
    },
    { quais: seletor, onde: QUADROS },
  );

/**
 * Lê o que o `anotarQuadros` anotou.
 *
 * @param {Page} pagina A página.
 * @returns {Promise<number[]>} As quantidades, na ordem.
 */
const lerQuadros = (pagina) =>
  pagina.evaluate(async (onde) => {
    // O último bloco só é anotado no quadro seguinte ao dele.
    for (let i = 0; i < 2; i++) {
      await new Promise((resolver) => requestAnimationFrame(resolver));
    }
    return Reflect.get(globalThis, onde);
  }, QUADROS);

/**
 * Espera um título e confere que é o único à vista.
 *
 * @param {Page} pagina A página.
 * @param {string} titulo O título.
 * @returns {Promise<void>} Quando ele estiver à vista.
 */
const esperarTitulo = async (pagina, titulo) => {
  await pagina.getByRole("heading", { level: 1, name: titulo, exact: true }).waitFor();
  assert.equal(await pagina.locator("h1:visible").count(), 1);
};

// ---------------------------------------------------------------------------
// OS TESTES
// ---------------------------------------------------------------------------

for (const { nome, motor } of NAVEGADORES) {
  describe(`a análise na página, no ${nome}`, () => {
    /** @type {Server} */
    let servidor;
    /** @type {string} */
    let endereco;
    /** @type {Browser} */
    let navegador;
    // Contados no servidor: o que sai de dentro de um worker também chega aqui.
    /** @type {string[]} */
    let pedidos;

    before(async () => {
      ({ servidor, endereco } = await servir(0));
      servidor.on("request", (pedido) => pedidos.push(pedido.url ?? ""));
      navegador = await motor.launch();
    });

    after(async () => {
      await navegador?.close();
      servidor?.close();
    });

    /**
     * Abre a página numa sessão nova, que fecha com o teste, e espera os workers carregarem.
     *
     * @param {TestContext} t O teste.
     * @param {(pagina: Page) => Promise<unknown>} [preparar] O que fazer antes de abrir.
     * @param {BrowserContextOptions} [opcoes] O tema e a largura.
     * @param {string} [onde=endereco] O endereço, se não é o da página como ela é.
     * @param {"networkidle" | "load"} [ate="networkidle"] Quando ela conta como aberta; com `load`,
     *   os workers ainda podem estar carregando.
     * @returns {Promise<{ pagina: Page, erros: string[] }>} A página e o que ela escreveu no
     *   console.
     */
    const abrir = async (
      t,
      preparar = async () => {},
      opcoes = {},
      onde = endereco,
      ate = "networkidle",
    ) => {
      pedidos = [];
      const sessao = await navegador.newContext(opcoes);
      t.after(() => sessao.close());
      sessao.setDefaultTimeout(PRAZO_DA_TELA);
      const pagina = await sessao.newPage();
      /** @type {string[]} */
      const erros = [];
      pagina.on("console", (msg) => erros.push(msg.text()));
      pagina.on("pageerror", (erro) => erros.push(erro.message));
      await preparar(pagina);
      await pagina.goto(onde, { waitUntil: ate });
      return { pagina, erros };
    };

    /**
     * Escolhe arquivos pelo botão, na janela do sistema.
     *
     * No WebKit, o Playwright não vê a janela aberta pelo `showPicker()`: ali o teste confere que o
     * botão o chamou e entrega os arquivos direto ao campo.
     *
     * @param {Page} pagina A página.
     * @param {string} botao O botão que a abre.
     * @param {Arquivo | Arquivo[]} escolhidos Um ou mais.
     * @returns {Promise<void>} Quando eles foram entregues.
     */
    const escolher = async (pagina, botao, escolhidos) => {
      const acionar = () => pagina.getByRole("button", { name: botao }).click();
      if (motor.name() !== "webkit") {
        const janela = pagina.waitForEvent("filechooser");
        await acionar();
        await (await janela).setFiles(escolhidos);
        return;
      }
      await pagina.evaluate(() => {
        HTMLInputElement.prototype.showPicker = function () {
          this.dataset["aberto"] = "sim";
        };
      });
      await acionar();
      const campo = pagina.locator("#campo[data-aberto]");
      await campo.setInputFiles(escolhidos);
      await campo.evaluate((no) => no.removeAttribute("data-aberto"));
    };

    it("da escolha ao total, sem nenhum pedido ao servidor", async (t) => {
      const { pagina, erros } = await abrir(t);
      // Controle: a mesma contagem viu a página abrir, e cada worker pediu os módulos dele.
      assert.ok(pedidos.includes("/js/motor/analise/analisar-planilhas.js"));
      pedidos = [];

      await escolher(pagina, "Escolher planilhas", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      const faixa = pagina.locator("#tela .faixa");
      assert.deepEqual(await faixa.locator("p").allInnerTexts(), [
        "clientes.csv",
        "Contadas pelos CPFs diferentes.",
        "Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
      ]);
      const linhas = await pagina
        .locator("#tela tbody tr")
        .evaluateAll((nos) =>
          nos.map((no) => [...no.children].map((celula) => celula.textContent)),
        );
      assert.deepEqual(linhas, [
        ["Coluna\xa0B,\xa0Documento", "CPF", "4", "Na coluna inteira", "Veja se precisa ir junto"],
        ["Coluna\xa0C,\xa0E-mail", "E-mail", "5", "Na coluna inteira", "Veja se precisa ir junto"],
      ]);

      // As colunas sem achado ficam recolhidas, com a quantidade à vista.
      const lista = pagina.locator(".aba details");
      assert.equal(await lista.locator("ul").isVisible(), false);
      await lista.getByText("2 colunas sem os dados procurados").click();
      await lista.locator("li").last().waitFor();
      assert.deepEqual(await lista.locator("bdi").allInnerTexts(), ["Nome", "Recado"]);

      // O campo foi esvaziado: cheio, o navegador não avisaria da escolha do mesmo arquivo.
      assert.equal(await pagina.locator("#campo").inputValue(), "");
      // O mesmo arquivo, outra vez: a análise nova não soma com a anterior.
      await pagina.getByRole("button", { name: "Analisar outros" }).click();
      await esperarTitulo(pagina, COMECO);
      await escolher(pagina, "Escolher planilhas", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");

      assert.deepEqual(pedidos, []);
      assert.deepEqual(erros, []);
    });

    it("recebe o arquivo solto em qualquer ponto, e o navegador não o abre", async (t) => {
      const { pagina } = await abrir(t);
      assert.equal(await soltar(pagina, "footer", CLIENTES), true);
      await esperarTitulo(pagina, "3 pessoas");
      // Com um resultado na tela, outro arquivo começa do zero.
      assert.equal(await soltar(pagina, "header.sobre-cor", OUTRA), true);
      await esperarTitulo(pagina, "1 pessoa");
      assert.equal(pagina.url(), endereco);
    });

    it("mostra que recebe um arquivo, e deixa em paz um texto arrastado", async (t) => {
      const { pagina } = await abrir(t);
      assert.deepEqual(await arrastar(pagina, "texto"), { aceito: false, contorno: "none" });
      assert.deepEqual(await arrastar(pagina, "arquivo"), { aceito: true, contorno: "solid" });
      await pagina.evaluate(() => dispatchEvent(new DragEvent("dragleave")));
      const cartao = pagina.locator(".envio");
      assert.equal(await cartao.evaluate((no) => getComputedStyle(no).outlineStyle), "none");
    });

    it("na espera, diz o que está lendo e não aceita outro arquivo", async (t) => {
      const { pagina } = await abrir(t, segurarPedidos);
      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "Analisando 1 arquivo");
      assert.equal(await pagina.getByRole("status").innerText(), "Lendo clientes.csv");
      const barra = pagina.getByRole("progressbar", { name: "Análise em andamento" });
      assert.ok(await barra.isVisible());

      // O navegador também não abre o segundo no lugar da página.
      assert.equal(await soltar(pagina, "footer", OUTRA), true);
      assert.equal(await entregarPedidos(pagina), 1);
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await pagina.locator("#tela .faixa bdi").innerText(), "clientes.csv");
    });

    for (const colorScheme of /** @type {const} */ (["light", "dark"])) {
      it(`a parte cheia da barra se destaca do trilho (${colorScheme})`, async (t) => {
        const { pagina } = await abrir(t, segurarPedidos, { colorScheme });
        await soltar(pagina, "footer", CLIENTES);
        await esperarTitulo(pagina, "Analisando 1 arquivo");
        const sozinho = await medirBarra(pagina);
        assert.ok(sozinho >= 3, `com um arquivo: ${sozinho.toFixed(2)}`);

        const { pagina: outra } = await abrir(t, undefined, { colorScheme });
        await separarWorkers(outra);
        await soltar(outra, "footer", [CLIENTES, SEM_FIM, VAZIA]);
        await outra.locator("#tela .arquivo").waitFor();
        const varios = await medirBarra(outra);
        assert.ok(varios >= 3, `com vários: ${varios.toFixed(2)}`);
      });
    }

    it("o título sem achados não deixa uma palavra sozinha na última linha", async (t) => {
      const { pagina } = await abrir(t);
      for (const planilhas of [ESTOQUE, [ESTOQUE, ESTOQUE_EM_ABAS]]) {
        await soltar(pagina, "footer", planilhas);
        await esperarTitulo(pagina, NADA);
        // Em três linhas, no celular, o Firefox não as equilibra.
        for (const width of motor.name() === "firefox" ? [1280] : [390, 1280]) {
          await pagina.setViewportSize({ width, height: 800 });
          const linhas = await lerLinhasDoTitulo(pagina);
          // Controle: o título inteiro foi lido, e ele não cabe numa linha.
          assert.equal(linhas.flat().join(" "), NADA);
          assert.ok(linhas.length > 1, `a ${width} px`);
          assert.notDeepEqual(linhas.at(-1), ["encontrado"], `a ${width} px`);
        }
      }
    });

    it("um worker que falha dá lugar ao outro, sem mostrar um resultado", async (t) => {
      const { pagina } = await abrir(t, segurarPedidos);
      await soltar(pagina, "footer", CLIENTES);
      // Duas vezes: o segundo aviso do mesmo worker não pode levar embora o de reserva.
      await avisarFalha(pagina, 0);
      await avisarFalha(pagina, 0);
      await esperarTitulo(pagina, "A análise não terminou");
      await entregarPedidos(pagina);

      await escolher(pagina, "Escolher outra planilha", OUTRA);
      assert.equal(await entregarPedidos(pagina), 1);
      await esperarTitulo(pagina, "1 pessoa");
    });

    it("cancelar para a leitura na hora, com e sem internet, e o worker continua", async (t) => {
      // Com o relógio do teste, o prazo do worker passa sem ninguém esperar por ele.
      const { pagina, erros } = await abrir(t, (nova) => nova.clock.install());
      const { emUso } = await separarWorkers(pagina);
      pedidos = [];

      for (const semInternet of [false, true]) {
        await pagina.context().setOffline(semInternet);
        await soltar(pagina, "footer", SEM_FIM);
        await esperarTitulo(pagina, "Analisando 1 arquivo");
        await esperarLeitura(emUso, SEM_FIM.name);
        await pagina.getByRole("button", { name: "Cancelar" }).click();
        await esperarTitulo(pagina, COMECO);
        assert.equal(await pagina.locator("#tela").innerHTML(), "");

        await soltar(pagina, "footer", CLIENTES);
        await esperarTitulo(pagina, "3 pessoas");
        // Vencido o prazo, os dois continuam: a leitura parou sozinha.
        await pagina.clock.fastForward(DEPOIS_DO_PRAZO);
        assert.equal(pagina.workers().length, 2);
        assert.deepEqual((await lerNomes(emUso)).slice(-2), [SEM_FIM.name, CLIENTES.name]);
      }
      assert.deepEqual(pedidos, []);
      assert.deepEqual(erros, []);
    });

    it("a leitura que não para é encerrada em 1 segundo, e o de reserva assume", async (t) => {
      const { pagina } = await abrir(t, (nova) => nova.clock.install());
      const { emUso, reserva } = await separarWorkers(pagina);
      const cancelar = pagina.getByRole("button", { name: "Cancelar" });

      await soltar(pagina, "footer", PRESA);
      await esperarLeitura(emUso, PRESA.name);
      await cancelar.click();
      // A tela volta sem esperar o worker.
      await esperarTitulo(pagina, COMECO);
      // A que é pedida antes do prazo espera por ele; cancelada, não chega a worker nenhum.
      await soltar(pagina, "footer", CLIENTES);
      await cancelar.click();
      assert.equal(pagina.workers().length, 2);
      await pagina.clock.fastForward(DEPOIS_DO_PRAZO);
      await soltar(pagina, "footer", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
      assert.equal(pagina.workers().length, 1);
      assert.deepEqual(await lerNomes(reserva), [OUTRA.name]);

      // Agora no de reserva, e a que espera não é cancelada: vencido o prazo, não há quem a leia.
      await soltar(pagina, "footer", PRESA);
      await esperarLeitura(reserva, PRESA.name);
      await cancelar.click();
      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "Analisando 1 arquivo");
      await pagina.clock.fastForward(DEPOIS_DO_PRAZO);
      await esperarTitulo(pagina, "A análise não terminou");
      assert.ok(await pagina.getByRole("link", { name: "Recarregar a página" }).isVisible());
    });

    it("cancelar antes de o worker carregar não o encerra", async (t) => {
      /** @type {(() => void)[]} */
      const retidos = [];
      let demora = true;
      // A mesma página, numa conexão em que os módulos do worker demoram.
      const lenta = await abrirServidor(t, (pedido, resposta) => {
        const entregar = () => servidor.emit("request", pedido, resposta);
        if (demora && pedido.url === "/js/pagina/trabalhador.js") retidos.push(entregar);
        else entregar();
      });
      const { pagina } = await abrir(t, (nova) => nova.clock.install(), {}, lenta, "load");
      await soltar(pagina, "footer", CLIENTES);
      await pagina.getByRole("button", { name: "Cancelar" }).click();
      await pagina.clock.fastForward(DEPOIS_DO_PRAZO);
      await soltar(pagina, "footer", OUTRA);
      await esperarTitulo(pagina, "Analisando 1 arquivo");

      // Pelo menos um: o navegador pode segurar o segundo pedido até o primeiro ser respondido.
      assert.ok(retidos.length > 0);
      demora = false;
      for (const entregar of retidos) entregar();
      await esperarTitulo(pagina, "1 pessoa");
      await pagina.clock.fastForward(DEPOIS_DO_PRAZO);
      assert.equal(pagina.workers().length, 2);
    });

    it("a falha deixa tentar de novo e, sem nenhum worker, pede para recarregar", async (t) => {
      const { pagina, erros } = await abrir(t);
      const { emUso, reserva } = await separarWorkers(pagina);
      /**
       * @param {boolean} prende Se a leitura do `presa.csv` não acaba no de reserva.
       * @returns {Promise<unknown>} Quando estiver trocado.
       */
      const prenderNaReserva = (prende) =>
        reserva.evaluate(({ onde, valor }) => Reflect.set(globalThis, onde, valor), {
          onde: PRENDE,
          valor: prende,
        });
      await prenderNaReserva(false);
      // Quem assume já tinha carregado: a troca também funciona sem internet.
      await pagina.context().setOffline(true);

      await soltar(pagina, "footer", PRESA);
      await esperarLeitura(emUso, PRESA.name);
      await derrubar(emUso);
      await esperarTitulo(pagina, "A análise não terminou");
      const tela = pagina.locator("#tela");
      assert.deepEqual(await tela.locator("p").allInnerTexts(), [
        "O navegador parou a leitura de presa.csv antes do fim. O que já tinha sido lido não é mostrado, porque estaria incompleto.",
        "Feche outras abas e tente de novo. Numa planilha muito grande, use o computador.",
      ]);
      assert.deepEqual(await tela.locator("button, a").allInnerTexts(), [
        "Tentar de novo",
        "Escolher outra planilha",
      ]);

      // O mesmo arquivo, agora no de reserva, que o lê até o fim.
      await pagina.getByRole("button", { name: "Tentar de novo" }).click();
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await tela.locator(".faixa bdi").innerText(), "presa.csv");

      await prenderNaReserva(true);
      await soltar(pagina, "footer", PRESA);
      await esperarTitulo(pagina, "Analisando 1 arquivo");
      await derrubar(reserva);
      await esperarTitulo(pagina, "A análise não terminou");
      assert.equal(
        await tela.locator("p").last().innerText(),
        "Recarregue a página para analisar outra planilha.",
      );
      assert.deepEqual(await tela.locator("button, a").allInnerTexts(), ["Recarregar a página"]);
      assert.deepEqual(erros, []);

      // Um arquivo solto agora não tem quem o leia, e a mesma tela o diz.
      await soltar(pagina, "footer", OUTRA);
      await tela.getByText("a leitura de outra.csv").waitFor();

      await pagina.context().setOffline(false);
      await pagina.getByRole("link", { name: "Recarregar a página" }).click();
      await esperarTitulo(pagina, COMECO);
      await pagina.waitForLoadState("networkidle");
      await soltar(pagina, "footer", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
    });

    it("leva o foco à tela nova e diz ao leitor de tela o que houve", async (t) => {
      const { pagina } = await abrir(t, segurarPedidos);
      const anuncio = pagina.getByRole("status");
      // A região já existe, vazia: uma criada com o texto dentro nem sempre é lida.
      assert.equal(await anuncio.innerText(), "");

      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "Analisando 1 arquivo");
      assert.equal(await lerFoco(pagina), "Analisando 1 arquivo");
      assert.equal(await anuncio.innerText(), "Lendo clientes.csv");
      const contorno = await pagina
        .locator("h1:visible")
        .evaluate((no) => getComputedStyle(no).outlineStyle);
      assert.equal(contorno, "none");

      // O Tab sai do título para o primeiro botão da tela.
      await pagina.keyboard.press("Tab");
      assert.equal(await lerFoco(pagina), "Cancelar");
      await pagina.keyboard.press("Enter");
      await esperarTitulo(pagina, COMECO);
      assert.equal(await lerFoco(pagina), "Escolher planilhas");
      assert.equal(await anuncio.innerText(), "Análise cancelada");
      // A análise e o cancelamento dela.
      assert.equal(await entregarPedidos(pagina), 2);

      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "Analisando 1 arquivo");
      // O pedido só sai depois de o worker dizer que parou.
      const prazo = Date.now() + PRAZO_DA_TELA;
      while ((await entregarPedidos(pagina)) === 0) assert.ok(Date.now() < prazo);
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await lerFoco(pagina), "3 pessoas");
      assert.equal(await anuncio.innerText(), "Análise terminada");

      await pagina.getByRole("button", { name: "Analisar outros" }).click();
      assert.equal(await lerFoco(pagina), "Escolher planilhas");
      assert.equal(await anuncio.innerText(), "");
    });

    it("o contorno do foco aparece inteiro em todos os controles do resultado", async (t) => {
      const { pagina } = await abrir(t, recusarCopia);
      await soltar(pagina, "footer", CITADAS);
      await esperarTitulo(pagina, "1 pessoa");
      await pagina.getByRole("button", { name: "Copiar resumo" }).click();
      await pagina.locator("#tela textarea").waitFor();
      for (const estado of ["fechadas", "abertas"]) {
        const contornos = await lerContornos(pagina);
        // As duas "Ver as linhas", a das colunas sem achado e a do apoio.
        const listas = contornos.filter(({ controle }) =>
          /^Ver as linhas|sem os dados|^Houve um incidente/.test(controle),
        );
        assert.equal(listas.length, 4);
        // Aberta, a do apoio traz os controles dela.
        const doApoio = contornos.filter(({ controle }) =>
          /^Copiar texto de apoio|^Página da ANPD/.test(controle),
        );
        assert.equal(doApoio.length, estado === "abertas" ? 2 : 0);
        for (const { controle, estilo, cortadoPor } of contornos) {
          assert.equal(estilo, "solid", controle);
          assert.deepEqual(cortadoPor, [], `"${controle}", com as listas ${estado}`);
        }
        await abrirListas(pagina);
      }
    });

    it("o fim da análise não tira o foco de quem já foi para outro lugar", async (t) => {
      const { pagina } = await abrir(t, segurarPedidos);
      for (const [titulo, frase, acabar] of /** @type {const} */ ([
        ["3 pessoas", "Análise terminada", () => entregarPedidos(pagina)],
        ["A análise não terminou", "Análise interrompida", () => avisarFalha(pagina, 0)],
      ])) {
        await soltar(pagina, "footer", CLIENTES);
        await esperarTitulo(pagina, "Analisando 1 arquivo");
        await pagina.locator("header a").first().focus();
        await acabar();
        await esperarTitulo(pagina, titulo);
        assert.equal(await lerFoco(pagina), "Rastrodado");
        assert.equal(await pagina.getByRole("status").innerText(), frase);
      }
    });

    for (const {
      caso,
      planilha,
      titulo,
      textos,
      falta = [],
      abas = [],
      listas = [],
      dados = [],
      botoes,
    } of [
      {
        caso: "um arquivo recusado",
        planilha: VAZIA,
        titulo: "vazia.csv não foi lido",
        textos: ["O arquivo está vazio.", "Confira se é o arquivo certo."],
        botoes: ["Escolher outra planilha"],
      },
      {
        caso: "só CNPJ",
        planilha: EMPRESAS,
        titulo: "Não há como contar as pessoas",
        textos: ["empresas.csv", "Só foram encontrados CNPJs, que identificam empresas."],
        listas: ["1 coluna sem os dados procurados"],
        dados: ["CNPJ"],
      },
      {
        caso: "só CPF mascarado",
        planilha: SERVIDORES,
        titulo: "Não há como contar as pessoas",
        textos: [
          "servidores.csv",
          "Os CPFs estão com uma parte escondida, e a parte visível não basta para saber se dois são da mesma pessoa.",
        ],
        listas: ["1 coluna sem os dados procurados"],
        dados: ["CPF mascarado"],
      },
      {
        caso: "nada encontrado",
        planilha: ESTOQUE,
        titulo: NADA,
        textos: ["estoque.csv", ...PROCURADOS],
        listas: ["2 colunas sem os dados procurados"],
      },
      {
        // Sem o quadro da aba: a faixa já respondeu por ela.
        caso: "nada encontrado numa aba só, com um aviso",
        planilha: ESTOQUE_COMENTADO,
        titulo: NADA,
        textos: [
          "comentado.xlsx",
          ...PROCURADOS,
          "Esta aba tem comentários, que não são lidos. Só as células são.",
        ],
        listas: ["2 colunas sem os dados procurados"],
      },
      {
        caso: "nada encontrado em duas abas",
        planilha: ESTOQUE_EM_ABAS,
        titulo: NADA,
        textos: ["abas.xlsx", ...PROCURADOS],
        abas: ["Aba Loja", "Aba Depósito"],
        listas: ["2 colunas sem os dados procurados", "2 colunas sem os dados procurados"],
      },
      {
        caso: "nada encontrado na única aba com células, que está oculta",
        planilha: ESTOQUE_OCULTO,
        titulo: NADA,
        textos: [
          "oculto.xlsx",
          ...PROCURADOS,
          "A aba 1 é só um gráfico e não tem células para ler.",
        ],
        abas: ["Aba Depósito"],
        listas: ["2 colunas sem os dados procurados"],
      },
      {
        caso: "o total parcial, com o que faltou longe do aviso em que nada se perdeu",
        planilha: PELA_METADE,
        titulo: "Pelo menos 3 pessoas",
        textos: [
          "metade.xlsx",
          "Contadas pelos CPFs diferentes.",
          "1 fórmula está sem o resultado salvo. Abra a planilha no programa em que ela foi feita, salve e analise de novo.",
        ],
        falta: [
          "Faltou ler uma parte do arquivo",
          "Uma parte da aba Antigas está danificada e não foi lida.",
          "A aba 3 não foi lida, porque está danificada.",
          `Por isso, pode haver mais gente. ${SALVAR_COPIA}`,
        ],
        abas: ["Aba Vendas", "Aba Antigas"],
        listas: ["1 coluna sem os dados procurados", "1 coluna sem os dados procurados"],
        dados: ["CPF", "CPF"],
      },
      {
        caso: "o total parcial de um CSV",
        planilha: LARGA,
        titulo: "Pelo menos 1 pessoa",
        textos: ["larga.csv", "Contada pelos CPFs diferentes."],
        falta: [
          "Faltou ler uma parte da planilha",
          "A planilha não foi lida até o fim, porque passa do tamanho que a página consegue ler.",
          "Por isso, pode haver mais gente.",
        ],
        listas: ["1 coluna sem os dados procurados"],
        dados: ["CPF"],
      },
      {
        caso: "nada encontrado, com uma parte não lida",
        planilha: ESTOQUE_ILEGIVEL,
        titulo: NADA_NA_PARTE_LIDA,
        textos: ["ilegivel.xlsx", ...PROCURADOS],
        falta: [
          "Faltou ler uma parte do arquivo",
          "A aba 2 não foi lida, porque está danificada.",
          `Pode haver dados nela. ${SALVAR_COPIA}`,
        ],
        listas: ["2 colunas sem os dados procurados"],
      },
      {
        caso: "um dado acima da tabela e no cabeçalho",
        planilha: COM_TITULO,
        titulo: "2 pessoas",
        textos: [
          "titulo.csv",
          "Contadas pelos CPFs diferentes.",
          "Outras 2 linhas têm dado pessoal, mas nenhum CPF. Pode haver mais gente nelas.",
          "Fora das linhas da tabela: E-mail, nas linhas 1 e 2. Revise essas linhas.",
          LINHAS_DO_CSV,
        ],
        listas: ["2 colunas sem os dados procurados"],
        dados: ["CPF"],
      },
      {
        caso: "uma primeira linha que pode não ser um cabeçalho",
        planilha: SEM_CERTEZA,
        titulo: "1 pessoa",
        textos: [
          "incerto.csv",
          "Contada pelos e-mails diferentes.",
          LINHAS_DO_CSV,
          "Não dá para saber se a primeira linha é um cabeçalho. Os nomes das colunas foram omitidos, porque podem ser os dados de alguém.",
        ],
        listas: ["1 coluna sem os dados procurados"],
        dados: ["E-mail"],
      },
    ]) {
      it(`explica: ${caso}`, async (t) => {
        const { pagina, erros } = await abrir(t);
        await soltar(pagina, "footer", planilha);
        await esperarTitulo(pagina, titulo);
        const tela = pagina.locator("#tela");
        assert.deepEqual(await tela.locator("p:not(.falta *)").allInnerTexts(), textos);
        // Na faixa, que é onde está o total.
        const caixa = tela.locator(".faixa .falta");
        assert.deepEqual(await caixa.locator("h2, p, li").allInnerTexts(), falta);
        assert.deepEqual(
          await tela.locator("h2:not(.falta *, .apoio-anpd *)").allInnerTexts(),
          abas,
        );
        assert.deepEqual(await tela.locator("summary:not(.apoio-anpd *)").allInnerTexts(), listas);
        // O apoio à comunicação de incidente só aparece com algum achado.
        assert.equal(await tela.locator(".apoio-anpd").count(), dados.length > 0 ? 1 : 0);
        assert.deepEqual(await tela.locator(".dado").allInnerTexts(), dados);
        assert.deepEqual(
          await tela.locator("button, a").allInnerTexts(),
          botoes ?? ["Copiar resumo", "Analisar outros"],
        );
        assert.doesNotMatch((await tela.textContent()) ?? "", CHAMA_DE_SEGURA);
        assert.deepEqual(erros, []);
      });
    }

    it("as linhas que não cabem na frase ficam em 'Ver as linhas'", async (t) => {
      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", CITADAS);
      await esperarTitulo(pagina, "1 pessoa");
      const celulas = pagina.locator("#tela td", { has: pagina.locator(".linhas") });
      assert.equal(await celulas.count(), 2);
      for (const [i, onde, linhas] of /** @type {const} */ ([
        [
          0,
          "No meio de outros valores, em 12 linhas",
          "Linhas 2, 22, 42, 62, 82, 102, 122, 142, 162, 182, 202 e 222",
        ],
        [
          1,
          "No meio de outros valores, em 100 linhas ou mais",
          `As 100 primeiras linhas: ${Array.from({ length: 99 }, (_, n) => 2 * n + 2).join(", ")} e 200`,
        ],
      ])) {
        const celula = celulas.nth(i);
        assert.ok((await celula.innerText()).startsWith(onde));
        const lista = celula.locator(".linhas p");
        assert.equal(await lista.isVisible(), false);
        await celula.getByText("Ver as linhas").click();
        assert.ok(await lista.isVisible());
        assert.equal(await lista.innerText(), linhas);
      }
      await conferirLarguras(pagina);
    });

    it("um nome omitido dá lugar à posição e diz por quê", async (t) => {
      const { pagina } = await abrir(t);
      const tela = pagina.locator("#tela");
      await soltar(pagina, "footer", COM_TITULO);
      await esperarTitulo(pagina, "2 pessoas");
      const coluna = tela.locator("tbody .coluna");
      assert.equal(await coluna.textContent(), `Coluna\xa0C,\xa0nome omitido.\xa0${NOME_COM_DADO}`);

      // Aqui o motivo é outro, e está no aviso da aba.
      await soltar(pagina, "footer", SEM_CERTEZA);
      await esperarTitulo(pagina, "1 pessoa");
      assert.equal(await coluna.textContent(), "Coluna\xa0B,\xa0nome omitido");

      // O nome da aba também.
      await soltar(pagina, "footer", PLANTADA);
      await esperarTitulo(pagina, "3 pessoas");
      const titulo = tela.locator(".aba > header");
      assert.equal(await titulo.textContent(), `Aba 12 linhas.\xa0${NOME_COM_DADO}`);
    });

    it("nada chega colado a quem usa leitor de tela, nem a etiqueta 'oculta'", async (t) => {
      const { pagina } = await abrir(t);
      await pagina.getByRole("button", { name: "Ver com uma planilha de exemplo" }).click();
      await esperarTitulo(pagina, "391 pessoas");
      const oculta = pagina.locator("#tela tbody .coluna", { hasText: "Cadastro antigo" });
      assert.equal(await oculta.textContent(), "Coluna\xa0H,\xa0Cadastro antigo,\xa0oculta");
      // O título da aba já é lido à parte; o que vem depois dele, não.
      const cabecalho = pagina.locator("#tela .aba > header", { hasText: "Fornecedores" });
      assert.equal(await cabecalho.textContent(), "Aba Fornecedoresoculta.\xa038 linhas");
    });

    it("diz quantos tinham perdido os zeros e quantos passam por acaso", async (t) => {
      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", SEM_ZEROS);
      await esperarTitulo(pagina, "5 pessoas");
      const tela = pagina.locator("#tela");
      assert.deepEqual(await tela.locator("td .apoio").allTextContents(), [
        ".\xa02 tinham perdido os zeros do começo",
      ]);
      await tela.locator(".aba summary").click();
      await tela.locator(".aba details li").last().waitFor();
      assert.deepEqual(await tela.locator("details .apoio").allTextContents(), [
        ".\xa01 número passa no cálculo do CPF ou do CNPJ por acaso e não foi contado",
      ]);
    });

    it("de uma recusa, a pessoa escolhe outra planilha", async (t) => {
      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", VAZIA);
      await esperarTitulo(pagina, "vazia.csv não foi lido");
      await escolher(pagina, "Escolher outra planilha", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
    });

    it("nenhum valor da planilha aparece na página, no título nem no endereço", async (t) => {
      // Controle: o leitor entrega todos eles.
      let lido = "";
      for await (const evento of lerPlanilha(new Blob([new Uint8Array(PLANTADA.buffer)]))) {
        lido += JSON.stringify(evento);
      }
      assert.deepEqual(
        PLANTADOS.filter((valor) => !lido.includes(valor)),
        [],
      );

      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", PLANTADA);
      // As duas das células e a do cabeçalho.
      await esperarTitulo(pagina, "3 pessoas");
      // A coluna com o CPF no nome não tem achado: está na lista, que só é montada ao abrir.
      await abrirListas(pagina);
      assert.match(await pagina.locator("#tela .aba details").innerText(), /nome omitido/);
      // A do apoio também está aberta, com a posição no lugar do nome da aba.
      assert.match(await pagina.locator("#tela .apoio-anpd").innerText(), /aba 1, coluna A/);
      const tudo = `${await pagina.content()} ${await pagina.title()} ${pagina.url()}`;
      assert.deepEqual(
        PLANTADOS.filter((valor) => tudo.includes(valor)),
        [],
      );
    });

    // --- Muitas colunas ---

    it("16.384 colunas com achado entram em blocos, um por quadro", async (t) => {
      const { pagina, erros } = await abrir(t);
      await anotarQuadros(pagina, "#tela tbody tr");
      await pagina.locator("#campo").setInputFiles(ENORMES);
      await esperarTitulo(pagina, "1 pessoa");
      // Numa leitura só, de dentro da página: com tantas linhas, uma busca do Playwright por vez
      // levaria mais tempo do que a montagem.
      const { nomes, escondidas } = await pagina.evaluate(
        async ({ total, prazo }) => {
          const linhas = document.querySelector("#tela table")?.getElementsByTagName("tr");
          const fim = performance.now() + prazo;
          // A do cabeçalho também conta.
          while ((linhas?.length ?? 0) <= total && performance.now() < fim) {
            await new Promise((resolver) => requestAnimationFrame(resolver));
          }
          const partes = [...document.querySelectorAll("#tela table, #tela tbody, #tela tbody tr")];
          return {
            nomes: [...document.querySelectorAll("#tela tbody bdi")].map((no) => no.textContent),
            escondidas: partes.filter((no) => getComputedStyle(no).contentVisibility !== "visible")
              .length,
          };
        },
        { total: MAXIMO_DE_COLUNAS, prazo: 3 * PRAZO_DA_TELA },
      );
      // Todas, uma vez cada e na ordem.
      assert.equal(nomes.length, MAXIMO_DE_COLUNAS);
      assert.deepEqual(nomes, NOMES_DE_COLUNA);
      // Com `auto`, o Chrome tira do leitor de tela as que estão fora da vista.
      assert.equal(escondidas, 0);

      const quadros = await lerQuadros(pagina);
      assert.equal(quadros[0], POR_BLOCO);
      assert.equal(quadros.at(-1), MAXIMO_DE_COLUNAS);
      const saltos = quadros.map((quantos, i) => quantos - (quadros[i - 1] ?? 0));
      assert.ok(Math.max(...saltos) <= POR_BLOCO, `até ${Math.max(...saltos)} linhas num quadro`);
      assert.deepEqual(erros, []);
    });

    it("a tela trocada no meio interrompe os blocos que faltam", async (t) => {
      const { pagina } = await abrir(t);
      await pagina.locator("#campo").setInputFiles(ENORMES);
      await esperarTitulo(pagina, "1 pessoa");
      const { naTroca, depois } = await pagina.evaluate(async () => {
        const quadro = () => new Promise((resolver) => requestAnimationFrame(resolver));
        const tabela = /** @type {HTMLTableElement} */ (document.querySelector("#tela table"));
        const botoes = [...document.querySelectorAll("button")];
        botoes.find(({ textContent }) => textContent === "Analisar outros")?.click();
        const quantas = tabela.rows.length;
        for (let i = 0; i < 10; i++) await quadro();
        return { naTroca: quantas, depois: tabela.rows.length };
      });
      // Controle: ainda faltava muito.
      assert.ok(naTroca < MAXIMO_DE_COLUNAS, `${naTroca} linhas na troca`);
      assert.equal(depois, naTroca);
      await esperarTitulo(pagina, COMECO);

      // A análise seguinte tem só as linhas dela.
      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await pagina.locator("#tela tbody tr").count(), 2);
    });

    it("com várias abas, entra um bloco por quadro na página inteira", async (t) => {
      const { pagina } = await abrir(t);
      await anotarQuadros(pagina, "#tela tbody tr");
      await soltar(pagina, "footer", ABAS_LARGAS);
      await esperarTitulo(pagina, "1 pessoa");
      await pagina
        .locator("#tela tbody tr")
        .nth(3 * 450 - 1)
        .waitFor();
      // O primeiro de cada aba entra com a tela.
      assert.deepEqual(await lerQuadros(pagina), [600, 800, 850, 1050, 1100, 1300, 1350]);
    });

    it("a lista das colunas sem achado só é montada ao abrir, e uma vez só", async (t) => {
      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", SEM_NADA);
      await esperarTitulo(pagina, NADA);
      const itens = pagina.locator("#tela details li");
      const resumo = pagina.getByText("450 colunas sem os dados procurados");
      await resumo.waitFor();
      assert.equal(await itens.count(), 0);

      await anotarQuadros(pagina, "#tela details li");
      await resumo.click();
      await itens.nth(449).waitFor();
      assert.deepEqual(await lerQuadros(pagina), [200, 400, 450]);
      assert.deepEqual(await itens.locator("bdi").allInnerTexts(), NOMES_DE_COLUNA.slice(0, 450));

      // Fechar e abrir de novo não a repete.
      await resumo.click();
      await itens.first().waitFor({ state: "hidden" });
      await resumo.click();
      await itens.first().waitFor();
      await pagina.evaluate(() => new Promise((resolver) => requestAnimationFrame(resolver)));
      assert.equal(await itens.count(), 450);
      await conferirLarguras(pagina);
    });

    // --- O resumo ---

    it("copia o resumo do que está na tela, e a página confirma", async (t) => {
      // O Chrome deixa copiar na aba em uso; o Chromium do teste, só com a permissão.
      const permissions = motor.name() === "chromium" ? ["clipboard-write"] : [];
      const { pagina, erros } = await abrir(t, anotarCopia, { permissions });
      pedidos = [];
      const copiar = pagina.getByRole("button", { name: "Copiar resumo" });
      const confirmacao = pagina.locator(".acoes .copia");
      // No Windows, o WebKit do Playwright cola o que está na área de transferência do computador,
      // que é da pessoa: ali vale o texto que o navegador aceitou.
      const lerCopia = () =>
        motor.name() === "webkit"
          ? pagina.evaluate((onde) => String(Reflect.get(globalThis, onde)), COPIA)
          : colar(pagina);

      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await confirmacao.count(), 0);
      // Duas vezes: a segunda confirmação toma o lugar da primeira.
      for (let vez = 0; vez < 2; vez++) {
        await pagina.getByRole("status").evaluate((no) => no.replaceChildren());
        await copiar.click();
        await pagina.getByRole("status").getByText("Resumo copiado").waitFor();
        assert.deepEqual(await confirmacao.allInnerTexts(), ["Resumo copiado"]);
      }
      const esperado = [
        "Rastrodado: resumo da análise",
        "",
        "3 pessoas, contadas pelos CPFs diferentes.",
        "Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
        "",
        "clientes.csv",
        "- coluna B (Documento): 4 de CPF. Na coluna inteira.",
        "- coluna C (E-mail): 5 de E-mail. Na coluna inteira.",
        "",
        "Procurados: CPF, CNPJ, e-mail e telefone.",
        "Nomes, endereços, datas de nascimento e outros dados não são procurados.",
      ].join("\n");
      assert.equal(await lerCopia(), esperado);

      // O de vários é o do conjunto, com todos os arquivos.
      await soltar(pagina, "footer", [OUTRA, VAZIA]);
      await esperarTitulo(pagina, "Pelo menos 1 pessoa");
      assert.equal(await confirmacao.count(), 0);
      await copiar.click();
      await confirmacao.waitFor();
      const deVarios = (await lerCopia()).split("\n");
      assert.equal(deVarios[2], "Pelo menos 1 pessoa, contada pelos CPFs diferentes.");
      assert.ok(deVarios.includes("- 1 pessoa, contada pelos CPFs diferentes."));
      assert.ok(deVarios.includes("outra.csv") && deVarios.includes("vazia.csv"));

      assert.deepEqual(pedidos, []);
      assert.deepEqual(erros, []);
    });

    for (const reacao of /** @type {const} */ (["recusa", "não tem"])) {
      it(`mostra o resumo para copiar à mão se o navegador ${reacao} a cópia`, async (t) => {
        const { pagina, erros } = await abrir(t, (nova) => trocarCopia(nova, reacao));
        await soltar(pagina, "footer", CLIENTES);
        await esperarTitulo(pagina, "3 pessoas");
        const copiar = pagina.getByRole("button", { name: "Copiar resumo" });
        const campo = pagina.getByRole("textbox", { name: COPIA_RECUSADA });
        for (let vez = 0; vez < 2; vez++) {
          await copiar.click();
          await campo.waitFor();
          assert.equal(await campo.count(), 1);
        }
        assert.equal(await pagina.getByRole("status").innerText(), COPIA_RECUSADA);
        assert.equal(await pagina.getByText("Resumo copiado").count(), 0);

        const texto = await campo.inputValue();
        assert.ok(texto.startsWith("Rastrodado: resumo da análise\n\n3 pessoas, contadas pelos"));
        assert.ok(texto.endsWith("outros dados não são procurados."));
        // Só para copiar: escrever nele não muda nada.
        await campo.focus();
        await pagina.keyboard.type("x");
        assert.equal(await campo.inputValue(), texto);
        await conferirLarguras(pagina);
        assert.deepEqual(erros, []);
      });
    }

    it("a resposta de uma cópia que demorou não aparece em outra tela", async (t) => {
      const { pagina } = await abrir(t, (nova) => trocarCopia(nova, "demora"));
      const copiar = pagina.getByRole("button", { name: "Copiar resumo" });
      const status = pagina.getByRole("status");
      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      await copiar.click();
      await soltar(pagina, "footer", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
      await responderCopia(pagina);
      assert.equal(await status.innerText(), "Análise terminada");
      assert.equal(await pagina.locator(".copia").count(), 0);

      // Controle: com a tela no lugar, a mesma resposta aparece.
      await copiar.click();
      await responderCopia(pagina);
      assert.equal(await status.innerText(), "Resumo copiado");
    });

    // --- O apoio à comunicação de incidente ---

    it("o apoio só existe com algum achado, e fechado até a pessoa o abrir", async (t) => {
      const { pagina } = await abrir(t);
      const lista = pagina.locator("#tela .apoio-anpd");
      await soltar(pagina, "footer", ESTOQUE);
      await esperarTitulo(pagina, NADA);
      assert.equal(await lista.count(), 0);
      await soltar(pagina, "footer", VAZIA);
      await esperarTitulo(pagina, "vazia.csv não foi lido");
      assert.equal(await lista.count(), 0);

      // Controle: com um CPF, ela é a primeira coisa depois da faixa.
      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await pagina.locator("#tela .corpo > .apoio-anpd:first-child").count(), 1);
      assert.equal(await lista.getAttribute("open"), null);
      assert.equal(
        await lista.locator("summary").textContent(),
        `${TITULO_DA_COMUNICACAO}\xa0Se ele vazou ou foi para a pessoa errada, veja o que responder no formulário da ANPD.`,
      );
      // Fechada, ainda não foi montada; fechar e abrir de novo não a repete.
      const botao = lista.locator("button");
      assert.equal(await botao.count(), 0);
      await abrirComunicacao(pagina);
      await lista.locator("summary").click();
      await botao.waitFor({ state: "hidden" });
      await abrirComunicacao(pagina);
      assert.equal(await botao.count(), 1);
    });

    for (const [caso, planilha, titulo, deCadaCaso] of /** @type {const} */ ([
      // Com o CPF mascarado, há mais uma pergunta.
      ["só CPF mascarado", SERVIDORES, "Não há como contar as pessoas", [7, 0]],
      ["só CNPJ", EMPRESAS, "Não há como contar as pessoas", [6, 0]],
      ["o total parcial", PELA_METADE, "Pelo menos 3 pessoas", [6, 2]],
      ["dado fora da tabela", COM_TITULO, "2 pessoas", [6, 0]],
      ["vários arquivos", [VAZIA, PELA_METADE, REPETIDA], "Pelo menos 4 pessoas", [6, 3]],
    ])) {
      it(`o texto de apoio copiado está todo na tela: ${caso}`, async (t) => {
        const { pagina, erros } = await abrir(t, recusarCopia);
        await soltar(pagina, "footer", [planilha].flat());
        await esperarTitulo(pagina, titulo);
        const ficha = await abrirComunicacao(pagina);
        const naTela = juntarEspacos(await ficha.innerText()).toLowerCase();
        await ficha.getByRole("button", { name: COPIAR_APOIO }).click();
        const texto = await ficha.getByRole("textbox", { name: COPIA_RECUSADA }).inputValue();

        // O título e o nome do arquivo estão na faixa; o endereço, no link.
        const linhas = texto
          .split("\n")
          .filter(
            (linha) => linha !== "" && !/^(Rastrodado:|Arquivos? analisados?:|https:)/.test(linha),
          );
        assert.ok(linhas.length >= 20, `só ${linhas.length} linhas`);
        // No texto, a linha tem a marca da lista e o que liga a pergunta à ajuda; na tela, não.
        const partes = linhas.flatMap((linha) =>
          linha
            .replace(/^ *- (Marque )?/, "")
            .replaceAll('"', "")
            .split(
              /(?<=\?) |: (?=[A-Z])|(?<=^(?:Não há como contar as pessoas))\. |(?<=pessoas?), /,
            ),
        );
        assert.deepEqual(
          partes
            .map((parte) => juntarEspacos(parte).toLowerCase())
            .filter((p) => !naTela.includes(p)),
          [],
        );
        const [perguntas, naoLidos] = deCadaCaso;
        assert.equal(await ficha.locator(".pendencias li").count(), perguntas);
        const campoDosNaoLidos = ficha.locator(".campo", { hasText: "O que não foi lido" });
        assert.equal(await campoDosNaoLidos.locator("li").count(), naoLidos);
        await conferirLarguras(pagina);
        assert.deepEqual(erros, []);
      });
    }

    it("copia o texto de apoio, sem nenhum pedido, com e sem internet", async (t) => {
      const permissions = motor.name() === "chromium" ? ["clipboard-write"] : [];
      const { pagina, erros } = await abrir(t, anotarCopia, { permissions });
      pedidos = [];
      for (const semInternet of [false, true]) {
        await pagina.context().setOffline(semInternet);
        await soltar(pagina, "footer", CLIENTES);
        await esperarTitulo(pagina, "3 pessoas");
        const ficha = await abrirComunicacao(pagina);
        // Duas vezes: a segunda confirmação toma o lugar da primeira.
        for (let vez = 0; vez < 2; vez++) {
          await pagina.getByRole("status").evaluate((no) => no.replaceChildren());
          await ficha.getByRole("button", { name: COPIAR_APOIO }).click();
          await pagina.getByRole("status").getByText(APOIO_COPIADO).waitFor();
          assert.deepEqual(await ficha.locator(".acoes .copia").allInnerTexts(), [APOIO_COPIADO]);
        }
        // A resposta fica ao lado do botão acionado, e não do outro.
        assert.equal(await pagina.locator("#tela .faixa .copia").count(), 0);
        const texto = await pagina.evaluate((onde) => String(Reflect.get(globalThis, onde)), COPIA);
        assert.ok(texto.startsWith("Rastrodado: apoio à comunicação de incidente à ANPD\n"));
        assert.ok(texto.includes("\nArquivo analisado: clientes.csv\n"));
        assert.ok(texto.endsWith(`\n${PAGINA_DA_ANPD}`));
      }
      assert.deepEqual(pedidos, []);
      assert.deepEqual(erros, []);
    });

    it("com as duas cópias recusadas, cada campo tem o seu texto", async (t) => {
      const { pagina } = await abrir(t, recusarCopia);
      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      const ficha = await abrirComunicacao(pagina);
      await pagina.getByRole("button", { name: "Copiar resumo" }).click();
      await ficha.getByRole("button", { name: COPIAR_APOIO }).click();
      const campos = pagina.getByRole("textbox", { name: COPIA_RECUSADA });
      await campos.nth(1).waitFor();
      const textos = await campos.evaluateAll((nos) =>
        nos.map((no) => /** @type {HTMLTextAreaElement} */ (no).value.split("\n")[0]),
      );
      assert.deepEqual(textos, [
        "Rastrodado: resumo da análise",
        "Rastrodado: apoio à comunicação de incidente à ANPD",
      ]);
      assert.equal(await pagina.getByRole("status").innerText(), COPIA_RECUSADA);
      const ids = await campos.evaluateAll((nos) => nos.map(({ id }) => id));
      assert.equal(new Set(ids).size, 2);
    });

    it("só com o teclado, abre o apoio, copia e chega à página da ANPD", async (t) => {
      const { pagina } = await abrir(t, recusarCopia);
      // O WebKit pode pular todos os links no Tab, conforme o sistema. O primeiro da página, o do
      // cabeçalho, diz se é o caso.
      await pagina.keyboard.press("Tab");
      const passaPorLinks = await pagina.evaluate(() => document.activeElement?.localName === "a");
      assert.ok(passaPorLinks || motor.name() === "webkit");

      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      await pagina.getByRole("button", { name: "Analisar outros" }).focus();
      await pagina.keyboard.press("Tab");
      assert.match(await lerFoco(pagina), /^Houve um incidente com este arquivo\?/);
      await pagina.keyboard.press("Enter");
      await pagina.getByRole("button", { name: COPIAR_APOIO }).waitFor();
      await pagina.keyboard.press("Tab");
      assert.equal(await lerFoco(pagina), COPIAR_APOIO);
      await pagina.keyboard.press("Enter");
      await pagina.locator(".ficha textarea").waitFor();
      if (passaPorLinks) await pagina.keyboard.press("Tab");
      else await pagina.locator(".ficha a").focus();
      const link = await pagina.evaluate(() => {
        const { href, target, rel } = /** @type {HTMLAnchorElement} */ (document.activeElement);
        return { href, target, rel };
      });
      assert.deepEqual(link, { href: PAGINA_DA_ANPD, target: "_blank", rel: "noopener" });
      await pagina
        .getByRole("link", { name: "Página da ANPD sobre incidentes (abre em nova aba)" })
        .waitFor();
    });

    it("16.384 lugares entram no apoio em blocos, um por quadro", async (t) => {
      const { pagina, erros } = await abrir(t);
      await pagina.locator("#campo").setInputFiles(ENORMES);
      await esperarTitulo(pagina, "1 pessoa");
      // As linhas da tabela e os lugares usam a mesma fila: ela espera a tabela acabar.
      await pagina.waitForFunction(
        (total) => document.querySelectorAll("#tela tbody tr").length === total,
        MAXIMO_DE_COLUNAS,
        { timeout: 3 * PRAZO_DA_TELA },
      );
      await anotarQuadros(pagina, ".descricao li li");
      await abrirComunicacao(pagina);
      await pagina.waitForFunction(
        (total) => document.querySelectorAll(".descricao li li").length === total,
        MAXIMO_DE_COLUNAS,
        { timeout: 3 * PRAZO_DA_TELA },
      );
      const quadros = await lerQuadros(pagina);
      assert.equal(quadros[0], POR_BLOCO);
      assert.equal(quadros.at(-1), MAXIMO_DE_COLUNAS);
      const saltos = quadros.map((quantos, i) => quantos - (quadros[i - 1] ?? 0));
      assert.ok(Math.max(...saltos) <= POR_BLOCO, `até ${Math.max(...saltos)} lugares num quadro`);
      const nomes = await pagina
        .locator(".descricao li li bdi")
        .evaluateAll((nos) => nos.map((no) => no.textContent));
      assert.deepEqual(nomes, NOMES_DE_COLUNA);
      assert.deepEqual(erros, []);
    });

    // --- A planilha de exemplo ---

    it("o exemplo sai marcado na tela e no resumo, sem internet, e o arquivo seguinte não", async (t) => {
      const { pagina, erros } = await abrir(t, recusarCopia);
      pedidos = [];
      await pagina.context().setOffline(true);
      const origem = pagina.locator("#tela .faixa p").first();
      const lerResumo = async () => {
        await pagina.getByRole("button", { name: "Copiar resumo" }).click();
        return (await pagina.locator(".faixa textarea").inputValue()).split("\n");
      };
      const lerApoio = async () => {
        const ficha = await abrirComunicacao(pagina);
        await ficha.getByRole("button", { name: COPIAR_APOIO }).click();
        return (await ficha.getByRole("textbox").inputValue()).split("\n");
      };

      await pagina.getByRole("button", { name: "Ver com uma planilha de exemplo" }).click();
      await esperarTitulo(pagina, "391 pessoas");
      assert.equal(await origem.innerText(), "Planilha de exemplo, com dados fictícios");
      assert.equal(await lerFoco(pagina), "391 pessoas");
      const resumo = await lerResumo();
      assert.equal(resumo[0], "Rastrodado: resumo da análise de uma planilha de exemplo");
      assert.equal(resumo[2], "391 pessoas, contadas pelos CPFs diferentes.");
      const doApoio = "Rastrodado: apoio à comunicação de incidente à ANPD";
      assert.equal((await lerApoio())[0], `${doApoio}, com uma planilha de exemplo`);
      await conferirLarguras(pagina);

      await soltar(pagina, "footer", CLIENTES);
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await origem.innerText(), "clientes.csv");
      assert.equal((await lerResumo())[0], "Rastrodado: resumo da análise");
      assert.equal((await lerApoio())[0], doApoio);
      assert.deepEqual(pedidos, []);
      assert.deepEqual(erros, []);
    });

    it("o exemplo que falhou continua marcado quando a pessoa tenta de novo", async (t) => {
      const { pagina } = await abrir(t, segurarPedidos);
      await pagina.getByRole("button", { name: "Ver com uma planilha de exemplo" }).click();
      await avisarFalha(pagina, 0);
      await esperarTitulo(pagina, "A análise não terminou");
      await pagina.getByRole("button", { name: "Tentar de novo" }).click();
      await esperarTitulo(pagina, "Analisando 1 arquivo");
      await entregarPedidos(pagina);
      await esperarTitulo(pagina, "391 pessoas");
      assert.equal(
        await pagina.locator("#tela .faixa p").first().innerText(),
        "Planilha de exemplo, com dados fictícios",
      );
    });

    // --- Vários arquivos ---

    it("soma os arquivos, e quem se repete conta uma vez", async (t) => {
      const { pagina, erros } = await abrir(t);
      pedidos = [];
      await escolher(pagina, "Escolher planilhas", [CLIENTES, REPETIDA]);
      // São três pessoas num e duas no outro, com uma nos dois.
      await esperarTitulo(pagina, "4 pessoas");
      assert.deepEqual(await pagina.locator("#tela .faixa p").allInnerTexts(), [
        "2 arquivos, juntos",
        "Contadas pelos CPFs diferentes.",
        "Quem aparece em mais de um arquivo conta uma vez.",
        "Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
      ]);
      const titulos = pagina.locator("#tela .arquivo > header");
      assert.deepEqual(await titulos.locator("h2").allInnerTexts(), [
        "clientes.csv",
        "repetida.csv",
      ]);
      assert.deepEqual(await titulos.locator("p").allInnerTexts(), [
        "3 pessoas, contadas pelos CPFs diferentes. Outra linha tem dado pessoal, mas nenhum CPF. Pode haver mais gente nela.",
        "2 pessoas, contadas pelos CPFs diferentes.",
      ]);
      assert.equal(await pagina.locator("#tela .arquivo tbody tr").count(), 3);
      // O apoio também é do conjunto, e fala dos arquivos no plural.
      assert.equal(
        await pagina.locator("#tela .apoio-anpd > summary").textContent(),
        "Houve um incidente com estes arquivos?\xa0Se eles vazaram ou foram para a pessoa errada, veja o que responder no formulário da ANPD.",
      );
      const ficha = await abrirComunicacao(pagina);
      assert.equal(await ficha.locator(".valor").innerText(), "4 pessoas");

      // Um arquivo só, em seguida: sem um conjunto à parte e sem somar com os anteriores.
      await soltar(pagina, "footer", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
      assert.equal(await pagina.locator("#tela .arquivo").count(), 0);
      assert.deepEqual(pedidos, []);
      assert.deepEqual(erros, []);
    });

    it("diz o que ficou fora da soma, e o motivo em cada arquivo", async (t) => {
      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", [VAZIA, PELA_METADE, REPETIDA]);
      await esperarTitulo(pagina, "Pelo menos 4 pessoas");
      const tela = pagina.locator("#tela");
      assert.equal(
        await tela.locator(".faixa p").nth(2).innerText(),
        "Quem aparece em mais de um arquivo conta uma vez. vazia.csv não foi lido e não entra na conta. Faltou ler uma parte de metade.xlsx. O motivo está abaixo, no resultado dele.",
      );
      // A caixa fica na seção do arquivo, e não junto do total do conjunto.
      assert.equal(await tela.locator(".faixa .falta").count(), 0);
      const [recusado, cortado] = await tela.locator(".arquivo").all();
      assert.ok(recusado && cortado);
      assert.deepEqual(await recusado.locator("p").allInnerTexts(), [
        "Não foi lido",
        "O arquivo está vazio. Confira se é o arquivo certo.",
      ]);
      assert.deepEqual(await cortado.locator(".falta :is(h3, li, p)").allInnerTexts(), [
        "Faltou ler uma parte do arquivo",
        "Uma parte da aba Antigas está danificada e não foi lida.",
        "A aba 3 não foi lida, porque está danificada.",
        SALVAR_COPIA,
      ]);
      assert.deepEqual(await cortado.locator(".aba h3").allInnerTexts(), [
        "Aba Vendas",
        "Aba Antigas",
      ]);
      await conferirLarguras(pagina);
    });

    it("com todos recusados, mostra os motivos e nenhum total", async (t) => {
      const { pagina } = await abrir(t);
      await soltar(pagina, "footer", [VAZIA, { ...VAZIA, name: "outra-vazia.csv" }]);
      await esperarTitulo(pagina, "Nenhum dos 2 arquivos foi lido");
      const tela = pagina.locator("#tela");
      assert.deepEqual(await tela.locator(".faixa p").allInnerTexts(), [
        "O motivo e o que fazer estão abaixo, em cada um.",
      ]);
      assert.deepEqual(await tela.locator(".arquivo h2").allInnerTexts(), [
        "vazia.csv",
        "outra-vazia.csv",
      ]);
      assert.doesNotMatch(await tela.innerText(), /pessoa/);
      assert.equal(await tela.locator(".apoio-anpd").count(), 0);
      await escolher(pagina, "Escolher outras planilhas", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
    });

    it("sem achados em nenhum, diz o que procura e não chama nada de seguro", async (t) => {
      const { pagina } = await abrir(t);
      const tela = pagina.locator("#tela");
      for (const [arquivos, titulo, explicacao, contas] of /** @type {const} */ ([
        [[ESTOQUE, ESTOQUE_EM_ABAS], NADA, [], ["Nenhum dos dados procurados foi encontrado."]],
        [
          [ESTOQUE_ILEGIVEL, VAZIA],
          NADA_NA_PARTE_LIDA,
          [
            "vazia.csv não foi lido. Faltou ler uma parte de ilegivel.xlsx. O motivo está abaixo, no resultado dele.",
          ],
          ["Nenhum dos dados procurados foi encontrado na parte lida.", "Não foi lido"],
        ],
        // Um arquivo que ninguém leu também é uma parte não lida, com o outro lido inteiro.
        [
          [ESTOQUE, VAZIA],
          NADA_NA_PARTE_LIDA,
          ["vazia.csv não foi lido."],
          ["Nenhum dos dados procurados foi encontrado.", "Não foi lido"],
        ],
      ])) {
        await soltar(pagina, "footer", [...arquivos]);
        await esperarTitulo(pagina, titulo);
        assert.deepEqual(await tela.locator(".faixa p").allInnerTexts(), [
          "2 arquivos, juntos",
          ...PROCURADOS,
          ...explicacao,
        ]);
        const ditas = await tela.locator(".arquivo > header p").allInnerTexts();
        assert.deepEqual([...new Set(ditas)], contas);
        assert.equal(await tela.locator(".apoio-anpd").count(), 0);
        assert.doesNotMatch(await tela.innerText(), CHAMA_DE_SEGURA);
      }
    });

    it("mostra o primeiro resultado antes do fim, e cancelar no segundo tira tudo", async (t) => {
      const { pagina } = await abrir(t);
      const { emUso } = await separarWorkers(pagina);
      const tela = pagina.locator("#tela");
      await soltar(pagina, "footer", [CLIENTES, SEM_FIM, VAZIA]);
      await esperarTitulo(pagina, "Analisando 3 arquivos");
      await tela.locator(".arquivo").waitFor();
      assert.deepEqual(await tela.locator(".arquivo h2").allInnerTexts(), ["clientes.csv"]);
      assert.deepEqual(await tela.locator(".faixa p").allInnerTexts(), [
        "Lendo sem-fim.csv, 2 de 3",
        "O total dos arquivos juntos aparece no fim.",
      ]);
      assert.equal(await pagina.getByRole("status").innerText(), "Lendo sem-fim.csv, 2 de 3");
      // O apoio fala do conjunto: só chega com o total.
      assert.equal(await tela.locator(".apoio-anpd").count(), 0);
      const barra = pagina.getByRole("progressbar", { name: "Arquivos lidos" });
      assert.equal(
        await barra.evaluate((/** @type {HTMLProgressElement} */ no) => no.position),
        1 / 3,
      );

      await esperarLeitura(emUso, SEM_FIM.name);
      await pagina.getByRole("button", { name: "Cancelar" }).click();
      await esperarTitulo(pagina, COMECO);
      assert.equal(await tela.innerHTML(), "");
      assert.equal(await pagina.getByRole("status").innerText(), "Análise cancelada");

      // Outra análise, pedida antes de a cancelada parar: o worker ainda manda o resto daquela.
      await soltar(pagina, "footer", [CLIENTES, SEM_FIM, VAZIA]);
      await tela.locator(".arquivo").waitFor();
      await soltar(pagina, "footer", [OUTRA, ESTOQUE], true);
      await esperarTitulo(pagina, "1 pessoa");
      assert.deepEqual(await tela.locator(".arquivo h2").allInnerTexts(), [
        "outra.csv",
        "estoque.csv",
      ]);
    });

    it("a falha no segundo arquivo tira também o resultado do primeiro", async (t) => {
      const { pagina } = await abrir(t);
      const { emUso, reserva } = await separarWorkers(pagina);
      await soltarLeitura(reserva);
      const tela = pagina.locator("#tela");
      await soltar(pagina, "footer", [CLIENTES, SEM_FIM]);
      await tela.locator(".arquivo").waitFor();
      await derrubar(emUso);
      await esperarTitulo(pagina, "A análise não terminou");
      assert.match(await tela.innerText(), /parou a leitura de sem-fim\.csv antes do fim/);
      assert.equal(await tela.locator(".arquivo").count(), 0);
      // De novo, com os dois.
      await pagina.getByRole("button", { name: "Tentar de novo" }).click();
      await esperarTitulo(pagina, "3 pessoas");
      assert.equal(await tela.locator(".arquivo").count(), 2);
    });

    for (const { caso, preparar } of [
      { caso: "", preparar: undefined },
      { caso: ", também num navegador sem ancoragem da rolagem", preparar: tirarAncoragem },
    ]) {
      it(`o total chega sem tirar do lugar quem já lê o primeiro arquivo${caso}`, async (t) => {
        const { pagina } = await abrir(t, preparar, { viewport: { width: 390, height: 500 } });
        const { emUso } = await separarWorkers(pagina);
        const lista = pagina.locator("#tela .arquivo").first().locator("details");
        const resumo = lista.locator("summary");
        /** @returns {Promise<number>} A distância da lista ao alto da janela. */
        const medirLugar = () => resumo.evaluate((no) => no.getBoundingClientRect().top);

        /**
         * Começa a análise de dois arquivos, faz algo com o primeiro já à vista e a deixa acabar.
         *
         * @param {() => Promise<unknown>} agir O que a pessoa faz.
         * @returns {Promise<{ antes: number, depois: number }>} Onde a lista estava e onde ficou.
         */
        const terminarDepoisDe = async (agir) => {
          await emUso.evaluate((prende) => Reflect.set(globalThis, prende, true), PRENDE);
          await soltar(pagina, "footer", [CLIENTES, SEM_FIM]);
          await resumo.waitFor();
          await agir();
          const antes = await medirLugar();
          const apoio = pagina.locator("#tela .corpo > .apoio-anpd:first-child");
          assert.equal(await apoio.count(), 0);
          await soltarLeitura(emUso);
          await esperarTitulo(pagina, "3 pessoas");
          // O apoio entrou acima do que a pessoa lê, junto com o total.
          assert.equal(await apoio.count(), 1);
          assert.equal(await pagina.getByRole("status").innerText(), "Análise terminada");
          return { antes, depois: await medirLugar() };
        };

        // O foco ainda no alto: vai para o total.
        await terminarDepoisDe(async () => {});
        assert.equal(await lerFoco(pagina), "3 pessoas");

        // Quem abriu a lista continua nela, e a lista, aberta e no mesmo ponto da janela.
        const comFoco = await terminarDepoisDe(() => resumo.click());
        assert.equal(await lerFoco(pagina), "2 colunas sem os dados procurados");
        assert.ok(await lista.locator("ul").isVisible());
        assert.ok(Math.abs(comFoco.depois - comFoco.antes) <= 1, JSON.stringify(comFoco));

        // Quem só rolou a página não é levado de volta ao alto.
        const rolando = await terminarDepoisDe(() =>
          resumo.evaluate((no) => no.scrollIntoView({ block: "start" })),
        );
        assert.notEqual(await lerFoco(pagina), "3 pessoas");
        assert.ok(Math.abs(rolando.depois - rolando.antes) <= 1, JSON.stringify(rolando));
      });
    }

    it("uma pasta fica de fora, e os arquivos soltos com ela são analisados", async (t) => {
      const { pagina } = await abrir(t);
      const recado = pagina.getByText(SO_ARQUIVOS).and(pagina.locator(".aviso"));
      const status = pagina.getByRole("status");

      // Sozinha: o começo continua ali, e o cartão diz o que fazer.
      assert.equal(await soltar(pagina, "footer", PASTA), true);
      assert.ok(await pagina.locator(".envio").and(pagina.locator(":has(.aviso)")).isVisible());
      assert.equal(await recado.count(), 1);
      assert.equal(await status.innerText(), SO_ARQUIVOS);
      assert.equal(await pagina.locator("#tela").innerHTML(), "");
      // O recado sai com a análise seguinte e não está no começo quando ele volta.
      await soltar(pagina, "footer", OUTRA);
      await pagina.getByRole("button", { name: "Analisar outros" }).click();
      await esperarTitulo(pagina, COMECO);
      assert.equal(await recado.count(), 0);

      // Com um arquivo: a tela dele diz que ela ficou de fora.
      await soltar(pagina, "footer", [PASTA, CLIENTES]);
      await esperarTitulo(pagina, "3 pessoas");
      assert.ok(await pagina.locator("#tela").getByText(SO_ARQUIVOS).isVisible());
      assert.equal(await recado.count(), 1);

      // A próxima análise não tem mais o recado, e outra pasta não tira o resultado dela.
      await soltar(pagina, "footer", OUTRA);
      await esperarTitulo(pagina, "1 pessoa");
      assert.equal(await recado.count(), 0);
      await soltar(pagina, "footer", PASTA);
      assert.ok(await recado.isVisible());
      assert.equal(await status.innerText(), SO_ARQUIVOS);
      await esperarTitulo(pagina, "1 pessoa");
    });

    it("um envio feito de dentro do worker é barrado pela CSP da página", async (t) => {
      /** @type {string[]} */
      const recebidos = [];
      const fora = await abrirServidor(t, (pedido, resposta) => {
        recebidos.push(pedido.url ?? "");
        resposta.end();
      });
      // A mesma página, sem a CSP: nem a da `<meta>` nem a do cabeçalho. Vem de um servidor, e não
      // de uma interceptação: o Chromium barra os pedidos à própria máquina de uma página que não
      // veio dela, e o controle não provaria nada.
      const semPolitica = await abrirServidor(t, async (pedido, resposta) => {
        // Os outros arquivos são os mesmos: quem os entrega é o servidor da página.
        if (pedido.url !== "/") {
          servidor.emit("request", pedido, resposta);
          return;
        }
        const html = await (await fetch(endereco)).text();
        resposta.setHeader("Content-Type", "text/html; charset=utf-8");
        resposta.end(html.replace("Content-Security-Policy", "sem-politica"));
      });

      for (const [caminho, onde] of [
        ["com-csp", endereco],
        ["sem-csp", semPolitica],
      ]) {
        const { pagina } = await abrir(t, undefined, undefined, onde);
        const workers = pagina.workers();
        assert.equal(workers.length, 2);
        await workers[0]?.evaluate(
          (alvo) => fetch(alvo, { mode: "no-cors" }).catch(() => {}),
          `${fora}${caminho}`,
        );
      }
      assert.deepEqual(recebidos, ["/sem-csp"]);
    });

    it("o criar() só aceita os atributos da lista dele", async (t) => {
      const { pagina } = await abrir(t);
      const aceitos = await pagina.evaluate(async () => {
        const modulo = "/js/pagina/elementos.js";
        const { criar } = await import(modulo);
        return ["class", "href", "src", "style", "onclick", "srcdoc"].filter((atributo) => {
          try {
            return criar("a", { [atributo]: "x" }).hasAttribute(atributo);
          } catch {
            return false;
          }
        });
      });
      assert.deepEqual(aceitos, ["class"]);
    });

    // Nas outras telas, o teste abre todas as listas antes de medir.
    const deixarFechadas = async () => {};

    for (const colorScheme of /** @type {const} */ (["light", "dark"])) {
      for (const [
        tela,
        titulo,
        preparar,
        quedas,
        planilha = CLIENTES,
      ] of /** @type {[string, string, (pagina: Page) => Promise<unknown>, number, (Arquivo | Arquivo[] | null)?][]} */ ([
        // Sem planilha: a de exemplo.
        ["o exemplo", "391 pessoas", async () => {}, 0, null],
        ["a espera", "Analisando 1 arquivo", segurarPedidos, 0],
        ["o resultado", "3 pessoas", async () => {}, 0],
        ["o resultado com as listas fechadas", "3 pessoas", deixarFechadas, 0],
        ["os dois textos para copiar à mão", "3 pessoas", recusarCopia, 0],
        ["a falha", "A análise não terminou", segurarPedidos, 1],
        ["o pedido para recarregar", "A análise não terminou", segurarPedidos, 2],
        ["a recusa", "vazia.csv não foi lido", async () => {}, 0, VAZIA],
        ["nada encontrado", NADA, async () => {}, 0, ESTOQUE],
        ["sem como contar", "Não há como contar as pessoas", async () => {}, 0, SERVIDORES],
        ["o total parcial", "Pelo menos 3 pessoas", async () => {}, 0, PELA_METADE],
        ["muitas linhas citadas", "1 pessoa", async () => {}, 0, CITADAS],
        ["o dado fora da tabela", "2 pessoas", async () => {}, 0, COM_TITULO],
        ["a espera de vários", "Analisando 2 arquivos", segurarPedidos, 0, [CLIENTES, REPETIDA]],
        [
          "vários arquivos",
          "Pelo menos 4 pessoas",
          async () => {},
          0,
          [PASTA, PELA_METADE, REPETIDA, VAZIA],
        ],
        ["todos recusados", "Nenhum dos 2 arquivos foi lido", async () => {}, 0, [VAZIA, VAZIA]],
        ["uma pasta solta", COMECO, async () => {}, 0, PASTA],
      ])) {
        it(`o axe não acha falha: ${tela} (${colorScheme})`, async (t) => {
          const { pagina } = await abrir(
            t,
            async (nova) => {
              await preparar(nova);
              await nova.addInitScript({ path: AXE });
            },
            // Parado: no meio da animação de abrir a lista, o texto ainda está transparente.
            { colorScheme, reducedMotion: "reduce" },
          );
          if (planilha === null) await pagina.locator("#ver-exemplo").click();
          else await soltar(pagina, "footer", planilha);
          for (let queda = 0; queda < quedas; queda++) {
            // Depois da primeira falha, a segunda análise vai para o worker de reserva.
            if (queda > 0) await pagina.getByRole("button", { name: "Tentar de novo" }).click();
            await avisarFalha(pagina, queda);
            await esperarTitulo(pagina, titulo);
          }
          await esperarTitulo(pagina, titulo);
          const recarregar = pagina.getByRole("link", { name: "Recarregar a página" });
          assert.equal(await recarregar.count(), quedas === 2 ? 1 : 0);
          if (preparar === recusarCopia) {
            await pagina.getByRole("button", { name: "Copiar resumo" }).click();
            await pagina.getByRole("textbox").waitFor();
          }
          if (preparar !== deixarFechadas) await abrirListas(pagina);
          if (preparar === recusarCopia) {
            await pagina.getByRole("button", { name: COPIAR_APOIO }).click();
            await pagina.locator(".ficha textarea").waitFor();
          }
          for (const width of [390, 1280]) {
            await pagina.setViewportSize({ width, height: 800 });
            const { falhas, conferidas } = await pagina.evaluate(async () => {
              const { axe } = /** @type {{ axe: typeof import("axe-core") }} */ (
                /** @type {unknown} */ (globalThis)
              );
              const { violations, passes } = await axe.run();
              return {
                falhas: violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.html}`),
                conferidas: passes.map(({ id }) => id),
              };
            });
            assert.deepEqual(falhas, [], `a ${width} px`);
            // Controle: o axe mediu mesmo o contraste.
            assert.ok(conferidas.includes("color-contrast"));
          }
        });
      }
    }

    it("um nome hostil aparece como texto comum, sem quebrar o leiaute", async (t) => {
      const { pagina, erros } = await abrir(t);
      const tela = pagina.locator("#tela");
      const cortado = `${ENORME.slice(0, 120)}…`;

      await soltar(pagina, "footer", HOSTIL);
      await esperarTitulo(pagina, "1 pessoa");
      assert.deepEqual(await tela.locator(".aba h2").allInnerTexts(), [
        `Aba ${MARCACAO}`,
        "Aba Vendas",
        `Aba ${cortado}`,
      ]);
      await abrirListas(pagina);
      assert.deepEqual(await tela.locator(".aba").first().locator(".coluna bdi").allInnerTexts(), [
        cortado,
        MARCACAO,
        "Vendas",
        cortado,
      ]);
      await conferirLarguras(pagina);

      // O nome do arquivo também é o título da recusa.
      await soltar(pagina, "footer", { ...VAZIA, name: HOSTIL.name });
      const naRecusa = `${`${MARCACAO}Vendas${ENORME}`.slice(0, 120)}…`;
      await esperarTitulo(pagina, `${naRecusa} não foi lido`);
      await conferirLarguras(pagina);

      // E o da seção dele, entre outros.
      await soltar(pagina, "footer", [HOSTIL, { ...VAZIA, name: HOSTIL.name }]);
      await esperarTitulo(pagina, "Pelo menos 1 pessoa");
      assert.equal(await tela.locator(".arquivo h2").last().innerText(), naRecusa);
      await conferirLarguras(pagina);

      assert.equal(await tela.locator("img").count(), 0);
      assert.deepEqual(erros, []);
    });
  });
}
