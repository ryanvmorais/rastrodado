/**
 * @file Hook PostToolUse (Edit|Write): formata com o Prettier o arquivo que acabou de mudar.
 *
 * O pre-commit e o CI só conferem a formatação; formatar na hora da edição evita a volta. O
 * resultado do Prettier é ignorado de propósito: um tipo de arquivo que ele não conhece, um erro
 * de sintaxe no meio de uma mudança ou um `node_modules` ausente não são motivo para interromper o
 * assistente. O arquivo de fora do projeto segue as regras do lugar dele.
 */

// @ts-check

import { lerEvento, relativoAoProjeto, rodar } from "./ferramentas.mjs";

const evento = await lerEvento();
const caminho = String(evento.tool_input?.file_path ?? "");

if (relativoAoProjeto(caminho) !== null) rodar("prettier", ["--write", caminho]);
