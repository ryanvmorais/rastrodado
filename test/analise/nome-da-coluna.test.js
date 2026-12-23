/**
 * @file Testes do que o nome da coluna anuncia: a ajuda para reconhecer o telefone sem DDD e o
 * aviso quando os valores o desmentem.
 *
 * Quando o nome é omitido do resultado é assunto do `privacidade.test.js`.
 */

// @ts-check

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { analisarColuna, analisarCsv, analisarUm } from "../ajudas/juntar-analise.js";
import {
  comVerificadorErrado,
  montarCnpjs,
  montarCpfs,
  pontuarCpf,
} from "../ajudas/montar-documentos.js";
import { celulaDeTexto, montarFolha, montarZip, partesComAbas } from "../ajudas/montar-xlsx.js";

const [CPF = "", OUTRO_CPF = "", TERCEIRO_CPF = ""] = montarCpfs(3);
const [CNPJ = ""] = montarCnpjs(1);
const MASCARADO = "***.258.369-**";
const EMAIL = "ana@example.com";
const TELEFONE = "(11) 98765-4321";

/**
 * Analisa uma coluna, a segunda da tabela, e diz que tipos o nome dela anunciou em vão.
 *
 * @param {string} nome O nome da coluna.
 * @param {string[]} valores As células.
 * @returns {Promise<string[]>} Os tipos dos avisos.
 */
const desmentidos = async (nome, valores) => {
  const linhas = valores.map((valor, indice) => `${indice + 1};${valor}`);
  const { avisos } = await analisarCsv([`ordem;${nome}`, ...linhas].join("\n"));
  return avisos.map((aviso) => {
    assert.ok(aviso.codigo === "nome-contradito", "saiu um aviso que não é do nome");
    const { tipo, ...onde } = aviso;
    assert.deepEqual(onde, { codigo: "nome-contradito", aba: 1, coluna: 2 });
    return tipo;
  });
};

// ---------------------------------------------------------------------------
// O QUE O NOME ANUNCIA
// ---------------------------------------------------------------------------

describe("o nome da coluna", () => {
  for (const { tipo, nomes } of [
    { tipo: "cpf", nomes: ["CPF", "cpf do cliente", "nrCpf", "CPF_TITULAR", "numcpf"] },
    { tipo: "cnpj", nomes: ["CNPJ", "cnpj da loja", "nrCnpj", "numcnpj"] },
    {
      tipo: "email",
      nomes: [
        "email",
        "E-mail",
        "E-mails",
        "E-MAIL COMERCIAL",
        "eMail",
        "e mail",
        "mail",
        "emailcliente",
      ],
    },
    {
      tipo: "telefone",
      nomes: [
        "telefone",
        "Telefone Residencial",
        "TELEFONES",
        "numtelefone",
        "celular",
        "Celulares",
        "célular",
        "WhatsApp",
        "whats",
        "fone",
        "foneCliente",
        "tel",
        "Tel.",
        "tel_2",
        "cel",
        "cel1",
        "nrCel",
        "FAX",
        "fax_resp",
      ],
    },
  ]) {
    for (const nome of nomes) {
      it(`anuncia ${tipo} em "${nome}", e o aviso aponta os valores que são outra coisa`, async () => {
        assert.deepEqual(await desmentidos(nome, ["31", "42"]), [tipo]);
      });
    }
  }

  for (const nome of [
    "contato",
    "hotel",
    "hôtel",
    "telha",
    "cancelado",
    "célula",
    "interfone",
    "fonema",
    "mailing",
    "faxina",
    "documento",
  ]) {
    it(`não anuncia nada em "${nome}"`, async () => {
      assert.deepEqual(await desmentidos(nome, ["31", "42"]), []);
    });
  }

  it("não é condição para uma coluna ser listada", async () => {
    for (const nome of ["qualquer", "", "telefone"]) {
      const { achados } = await analisarColuna([CPF, OUTRO_CPF], nome);
      assert.deepEqual(
        achados.map(({ tipo, veredito }) => ({ tipo, veredito })),
        [{ tipo: "cpf", veredito: "coluna" }],
      );
    }
  });
});

// ---------------------------------------------------------------------------
// O AVISO
// ---------------------------------------------------------------------------

describe("o aviso do nome desmentido", () => {
  for (const { nome, valor } of [
    { nome: "CPF", valor: CPF },
    { nome: "CNPJ", valor: CNPJ },
    { nome: "e-mail", valor: EMAIL },
    { nome: "telefone", valor: TELEFONE },
    { nome: "celular", valor: "98765-4321" },
  ]) {
    it(`não sai se a coluna "${nome}" tem o que anuncia`, async () => {
      assert.deepEqual(await desmentidos(nome, [valor]), []);
    });
  }

  it("não sai se só há um valor do tipo no meio dos outros", async () => {
    assert.deepEqual(await desmentidos("CPF", ["pendente", "isento", pontuarCpf(CPF)]), []);
  });

  it("não sai se o CPF está mascarado, mas sai no nome que anuncia CNPJ", async () => {
    assert.deepEqual(await desmentidos("CPF", [MASCARADO]), []);
    assert.deepEqual(await desmentidos("CNPJ", [MASCARADO]), ["cnpj"]);
  });

  it("não sai no nome de CPF e CNPJ se há um dos dois", async () => {
    for (const valor of [CPF, CNPJ, MASCARADO]) {
      assert.deepEqual(await desmentidos("CPF/CNPJ", [valor]), []);
    }
  });

  it("sai para cada tipo do nome que não está na coluna", async () => {
    assert.deepEqual(await desmentidos("CPF/CNPJ", ["31", "42"]), ["cpf", "cnpj"]);
    assert.deepEqual(await desmentidos("telefone ou e-mail", [EMAIL]), ["telefone"]);
    assert.deepEqual(await desmentidos("CPF ou telefone", [TELEFONE]), ["cpf"]);
  });

  it("sai se a coluna é de outro tipo", async () => {
    assert.deepEqual(await desmentidos("telefone", [CPF, OUTRO_CPF]), ["telefone"]);
    assert.deepEqual(await desmentidos("CPF", [CNPJ]), ["cpf"]);
  });

  it("sai se os poucos números que conferem são coincidência", async () => {
    const codigos = [CPF, comVerificadorErrado(OUTRO_CPF), comVerificadorErrado(TERCEIRO_CPF)];
    assert.deepEqual(await desmentidos("CPF", codigos), ["cpf"]);
  });

  for (const nome of ["DDD_TEL", "DDD+Fone", "dddTelefone"]) {
    it(`não sai para o telefone em "${nome}", e o nome ainda ajuda a reconhecê-lo`, async () => {
      assert.deepEqual(await desmentidos(nome, ["81", "11"]), []);
      const { achados } = await analisarColuna(["3333-4444"], nome);
      assert.deepEqual(
        achados.map(({ tipo, veredito }) => ({ tipo, veredito })),
        [{ tipo: "telefone", veredito: "coluna" }],
      );
    });
  }

  it("sai para o outro tipo de um nome com o DDD", async () => {
    assert.deepEqual(await desmentidos("CPF, DDD e telefone", ["81", "11"]), ["cpf"]);
  });

  it("não sai numa coluna vazia, também com espaços", async () => {
    assert.deepEqual(await desmentidos("telefone", ["", ""]), []);
    assert.deepEqual(await desmentidos("telefone", [" ", "  "]), []);
  });

  it("vem depois dos avisos do leitor, com a posição da aba e a da coluna", async () => {
    const primeira = montarFolha(`<row r="1">${celulaDeTexto("A1", "idade")}</row>`);
    const segunda = montarFolha(
      `<row r="1">${celulaDeTexto("A1", "idade")}${celulaDeTexto("B1", "soma")}${celulaDeTexto("C1", "CPF")}</row>` +
        '<row r="2"><c r="A2"><v>31</v></c><c r="B2"><f>1+1</f></c><c r="C2"><v>7</v></c></row>',
    );
    const { tabelas } = await analisarUm(
      new Blob([
        montarZip(
          partesComAbas([
            { nome: "Resumo", conteudo: primeira },
            { nome: "Clientes", conteudo: segunda },
          ]),
        ),
      ]),
    );
    assert.deepEqual(tabelas.at(-1)?.avisos, [
      { codigo: "formula-sem-resultado", aba: 2, quantidade: 1 },
      { codigo: "nome-contradito", aba: 2, coluna: 3, tipo: "cpf" },
    ]);
  });
});

// ---------------------------------------------------------------------------
// O NOME OMITIDO
// ---------------------------------------------------------------------------

describe("o nome que não sai no resultado", () => {
  it("ainda ajuda a reconhecer o telefone e aponta a contradição, se traz um dado", async () => {
    const [comTelefone, comIdade] = await Promise.all(
      ["3333-4444", "31"].map((valor) =>
        analisarCsv(`ordem;telefone de ${EMAIL}\n1;${valor}\n2;${valor}\n`),
      ),
    );
    const omitido = { nome: null, nomeOmitido: "contem-dado" };
    for (const tabela of [comTelefone, comIdade]) {
      const { nome, nomeOmitido } = tabela?.colunas[1] ?? {};
      assert.deepEqual({ nome, nomeOmitido }, omitido);
    }
    assert.deepEqual(
      comTelefone?.colunas[1]?.achados.map(({ tipo, celulas }) => ({ tipo, celulas })),
      [{ tipo: "telefone", celulas: 2 }],
    );
    assert.deepEqual(comTelefone.avisos, []);
    assert.deepEqual(comIdade?.avisos, [
      { codigo: "nome-contradito", aba: 1, coluna: 2, tipo: "telefone" },
    ]);
  });

  it("ainda aponta a contradição, se o cabeçalho é incerto", async () => {
    const { cabecalho, colunas, avisos } = await analisarCsv(
      "cidade;;telefone\nRecife;x;sem\nOlinda;y;não tem\n",
    );
    assert.equal(cabecalho, "incerto");
    assert.equal(colunas[2]?.nome, null);
    assert.deepEqual(avisos, [{ codigo: "nome-contradito", aba: 1, coluna: 3, tipo: "telefone" }]);
  });
});
