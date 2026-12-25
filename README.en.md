# 🔎 Rastrodado

**English** · [Português (Brasil)](README.md)

![JavaScript](https://img.shields.io/badge/JavaScript-ES2022-F7DF1E?logo=javascript&logoColor=black)
[![CI](https://img.shields.io/github/actions/workflow/status/ryanvmorais/rastrodado/ci.yml?label=CI&logo=githubactions&logoColor=white)](https://github.com/ryanvmorais/rastrodado/actions/workflows/ci.yml)
![license](https://img.shields.io/badge/license-Apache%202.0-blue?logo=apache&logoColor=white)

**Rastrodado is a project for finding out which columns of a spreadsheet hold Brazilian personal data, and how many people it belongs to, without the spreadsheet leaving your computer.**

A spreadsheet of customers, students or suppliers passes through many hands. When someone asks what was in it, the answer usually comes from reading it by eye, column by column: the CPF (the Brazilian individual taxpayer number) written in the middle of a notes field goes unnoticed, and nobody can say how many people the data belonged to. Sending the file to a service that does the counting exposes the same data all over again.

It is meant for people who look after these spreadsheets and do not write code, and for the data protection officer (DPO) who needs to know what was in a file. It is also for people who write code and want the same answer in a script: there is a single engine, in JavaScript, for the browser and for Node.

> **Status:** under construction. The page already analyzes one spreadsheet at a time and shows how many people the data belongs to and which columns it is in. Canceling the analysis, copying the summary, opening the sample spreadsheet and analyzing several files together do not work in it yet. There is no command line either. What exists is that page, the foundation (the guarantees below, with tests) and three parts of the engine: the check-digit validation of CPF and CNPJ (the Brazilian company number), the reading of CSV and XLSX spreadsheets and the recognition of CPFs, CNPJs, email addresses and phone numbers in the columns, with a count of people. Progress is tracked in the [specs roadmap](specs/README.md#roadmap) (in Portuguese).

## What it does

Could this number be a CPF or a CNPJ? That is the first question the engine answers. The [digitos.js](public/js/motor/digitos.js) module validates the two check digits, including those of the CNPJ with letters, and rejects a sequence of one repeated character, such as `00000000000`. Correct check digits do not prove that the document exists, only that it is not a random sequence.

Before that, the spreadsheet has to be opened. The [ler-planilha.js](public/js/motor/planilha/ler-planilha.js) module reads CSV, TSV and TXT with separated columns, XLSX and XLSM, and recognizes the format by the content, not by the extension. It finds the encoding, the separator and the header row, and says when the header is uncertain. In an XLSX, it reads every sheet, including hidden rows, columns and sheets.

What it does not read, it tells you:

- **Rejected, with the reason:** old XLS, XLSB, ODS, password-protected files and HTML saved with a spreadsheet extension.
- **Warned about, with the sheet:** comments, text boxes, images and charts. Only cells are read.
- **Incomplete reading:** if the file is damaged or goes over one of the reader's limits, you get what was read, marked as incomplete.

Once the spreadsheet is open, [analisar-planilhas.js](public/js/motor/analise/analisar-planilhas.js) tells you which columns have CPFs, CNPJs, email addresses or phone numbers, and how many people the data belongs to. It judges the whole column, not the single value: a column is of a given type when more than half of its filled cells are, whatever its name says. A stray piece of data, in the middle of the notes or in a title above the table, is reported separately, with the row numbers. The few codes without punctuation that happen to pass the check are counted as coincidences instead. A document that lost its leading zeros, because the spreadsheet stored it as a number, is recognized in a column that is already of its type or is named after it, such as "CNPJ", if most of its values pass the check once the zeros are back. A masked CPF, such as `***.258.369-**`, is reported as a type of its own and does not count as a person. A Brazilian phone number is recognized with its area code, with or without punctuation; without the area code, only in a column whose name also says phone; and, in the middle of a text, only when punctuated as a phone number, as in `(11) 3333-4444` or `11 3333-4444`. A column whose name promises data it does not have, such as a "CPF" column with nothing but codes, raises a warning. People are the different CPFs in the whole file: one that shows up again in another row, column or sheet, with or without punctuation, counts once. With no complete CPF at all, the different email addresses are counted instead and, with no email address either, the phone numbers; the result always says which of the three was used. Next to the total comes the number of rows that have someone's data and were left out of it, such as one with only a masked CPF. With none of the three, it says there is no way to count people, instead of saying zero. The result has positions and counts, never the value of a cell, and it leaves out the name of a column that contains any of this data.

It looks for these four kinds of data only, and every result lists what was looked for. Names, addresses, dates of birth, Brazilian ID documents other than the CPF (RG, PIS, CNH and voter registration), payment cards and sensitive data, such as health data, are not looked for: a spreadsheet where nothing was found may still have personal data.

Several files can be analyzed together. Each one gets its own result, and the total for the whole set counts anyone who appears in more than one file once. If a file was rejected or only partly read, the totals of people and of different values that may be missing something are marked as partial: they are a minimum, not the total.

The engine runs the same way in the browser and in Node, with no libraries and no build step: the file in the repository is the one that runs, and anyone can read it.

### What you can rely on

The project starts with the guarantees, because a spreadsheet with people's data leaves no room for carelessness. Each one is a lint rule over the code in `public/` or a test, checked before every commit and in CI.

- **Nothing leaves the computer.** The linter rejects network connections (`fetch`, `XMLHttpRequest`, `WebSocket`, `WebTransport`, `EventSource`, `RTCPeerConnection`, `navigator.sendBeacon`), any `import` from another address and moving to another page from code (`location`, `open`).
- **Nothing is stored.** The linter rejects `localStorage`, `sessionStorage`, IndexedDB, Cache Storage and cookies, and it also rejects the console, where the contents of the spreadsheet could show up.
- **Text stays text, not markup.** The linter rejects building HTML from text (`innerHTML`, `insertAdjacentHTML`, `document.write` and the like) and running code built from text (`eval`, `new Function`).
- **No real spreadsheet in the repository.** The test rejects any spreadsheet outside `test/planilhas/` and any valid CPF or CNPJ that is not one of the project's [fictitious numbers](test/ajudas/ficticios.js).

The linter catches direct use of these functions. It does not see disguised use, such as a name built from text, nor a request made by a page element (`img.src`).

## Development

Requirements: Node 26 or newer and pnpm 12.

```bash
# Clone the repository
git clone https://github.com/ryanvmorais/rastrodado.git
cd rastrodado

# Install the development tools (also turns on the clone's pre-commit hook)
pnpm install

# Open the page at http://127.0.0.1:8000, on this computer only
pnpm servir
```

The quality gate is the same in the hook and in CI:

```bash
# Check the formatting
pnpm format:check

# Lint, with the privacy guards
pnpm lint

# Type-check the JSDoc
pnpm typecheck

# Tests
pnpm test
```

To fix the formatting, run `pnpm format`.

Found a bug? Open an issue. If it depends on a spreadsheet, make a small, invented one that reproduces it, and **never attach the real spreadsheet**: the issue is public.

The code, the commits and the technical documentation are in Portuguese; this file is the English version of [README.md](README.md). Contributions are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), which also explains how to turn the hook off. The stack is described in [docs/stack.md](docs/stack.md), the specs are in [specs/](specs/README.md), and the guide for Claude Code users is [CLAUDE.md](CLAUDE.md). To report a vulnerability, see [SECURITY.md](SECURITY.md), never a public issue.

## License

[Apache-2.0](LICENSE). The page includes three pieces by other authors, each with its license next to it: the CSS from [Oat](public/css/OAT-LICENSE.txt) (MIT) and the [Literata](public/fontes/literata-OFL.txt) and [Source Sans 3](public/fontes/source-sans-3-OFL.txt) fonts (SIL OFL 1.1).
