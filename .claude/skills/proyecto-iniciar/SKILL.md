---
name: proyecto-iniciar
description: Adds AGENTS.md, WORKFLOW.md, STATUS.md, TESTS.md, README.md and plans/INDEX.md to a repository that has no agent instruction file, without changing existing files. Run it with /proyecto-iniciar. Stops and recommends /proyecto-adoptar if AGENTS.md or another instruction file exists.
disable-model-invocation: true
---

# proyecto-iniciar

Goal: create the agent documentation of a repository without agent instructions, from fixed files and templates. Existing files are never changed. Do not design anything. Copy and fill.

## Global rules (apply to every step)
1. Write every message to the user in Spanish. Write every file in English.
2. Do not create, edit, move or delete files before Step 8.
3. Allowed commands before Step 8: list files and read files. Only if a .git folder exists: `git status --short`, `git branch --show-current`, `git log -5 --oneline`. Never run `git init`.
4. Do not commit, push, merge or deploy.
5. Copy fixed files byte for byte. In templates, replace only the text inside `<...>`. Do not add, remove, rename or reorder sections.
6. Do not invent values. A value the user did not give and the repository does not show is `PENDING: <what is missing>`.
7. If you cannot follow a step, stop and send: "No puedo completar el paso <n>: <motivo>. Me detengo."

## Skill files
| File | Use |
| --- | --- |
| references/agents-core-v0.1.md | Fixed block. Copy it byte for byte at the top of AGENTS.md. |
| references/workflow-v0.1.md | Fixed file. Copy it byte for byte as WORKFLOW.md. |
| references/templates.md | Templates for every other file. |

Read the three files before Step 1. If you cannot read one, send "No puedo leer <archivo> de la skill. Me detengo." and stop.

## Step 1. Check the scenario
List every file and folder in the repository root, hidden ones included. Use the first row that matches.

| Found | Action |
| --- | --- |
| Any of: .rules, .cursorrules, .windsurfrules, .clinerules, .github/copilot-instructions.md, AGENT.md, AGENTS.md, CLAUDE.md, GEMINI.md, WORKFLOW.md | Send "Este repositorio ya tiene instrucciones para agentes. Usa /proyecto-adoptar." Stop. |
| Anything else | Go to Step 2. Existing files and folders are kept and never overwritten. |

## Step 2. Declare the mode
Send: "Modo: Inicializar. No modificaré nada hasta que apruebes la vista previa."

## Step 3. Diagnosis
Send this table with exactly these rows. Without a .git folder, write "no aplica" in rows 2 and 3 and run no git command.

| Dato | Clase | Evidencia |
| --- | --- | --- |
| Carpeta .git | verificado | lista del Step 1 |
| Rama actual | verificado o no aplica | git branch --show-current |
| Cambios sin commit | verificado o no aplica | git status --short |
| Archivos encontrados | verificado | lista del Step 1 |
| Stack detectado | verificado o desconocido | suitecloud.config.js, package.json u otro manifiesto |

## Step 4. Round 1
Send this message exactly, then stop and wait for the reply:

~~~text
Ronda 1 de 2: configuración. Responde con el número y el valor que quieras cambiar, o "ok" para aceptar los valores por defecto.
1. Aprobaciones. Por defecto: A-01 editar archivos: libre dentro de una slice aprobada o un fast-track aprobado. A-02 commit: preguntar. A-03 push, PR y merge: preguntar. A-04 despliegue: preguntar por entorno. A-05 escritura en sistemas externos: preguntar. A-06 dependencias: preguntar. A-07 comandos con efectos: según la columna Permission de Commands.
2. Umbral de archivos para dividir en slices. Por defecto: 5.
3. ¿Crear CLAUDE.md? Por defecto: no.
4. Dónde se guarda la evidencia de pruebas. Por defecto: columna "Result or evidence" de TESTS.md.
5. Excepciones a las políticas comunes. Por defecto: ninguna. U-05 y U-06 no admiten excepción.
6. Hook de pre-commit que verifica la documentación. Por defecto: sí. Sin carpeta .git: no disponible.
~~~

Rules for the reply:
- A number with a value replaces that default. "ok", or a number not mentioned, keeps the default.
- An exception to U-05 or U-06: send "U-05 y U-06 no admiten excepción." and keep the default.
- Without a .git folder, answer 6 is always no.

## Step 5. Round 2
Send this message exactly, then stop and wait for the reply:

~~~text
Ronda 2 de 2: proyecto. Responde con el número. Lo que no respondas quedará como PENDING.
7. Nombre del proyecto.
8. Propósito y límites: qué es y qué no es.
9. Dueño.
10. Stack y comandos conocidos (build, pruebas, despliegue). Para cada comando: ¿permitido o preguntar?
11. Arquitectura (estructura de carpetas y estilo estructural) y convenciones propias del proyecto. Si el stack es NetSuite, las convenciones SADS de WORKFLOW.md ya aplican; aquí van solo agregados.
~~~

Write every answer in English in the files. Keep proper names as given. A command without a permission answer gets "ask". If the stack was detected in Step 3, show it as the default of question 10.

## Step 6. Preview
Send, in this order:
1. The file tree.
2. For AGENTS.md: path, the word "crear", the line "Bloque agents-core: copia literal de references/agents-core-v0.1.md", and the full content of the project part.
3. For WORKFLOW.md: path, the word "crear", and the line "Copia literal de references/workflow-v0.1.md". Do not show its content.
4. For STATUS.md, TESTS.md, README.md, plans/INDEX.md, and CLAUDE.md and .githooks/pre-commit when chosen: path, the word "crear", full content in a code block.
5. If the hook was chosen, the command to run in Step 8: `git config core.hooksPath .githooks`.
6. The list of PENDING values.
7. This sentence: "No se han creado archivos ni se ha modificado el repositorio. Responde 'apruebo' para crearlos, o indica cambios."

Stop and wait.

Existing files: if README.md, STATUS.md, TESTS.md or plans/INDEX.md already exists, mark it "conservar" in the preview and do not create it. Never overwrite a file.

Fixed values in the preview:
- STATUS.md: Updated is today's date. Current state is "- Active slice: None". Next step is "Ask for the first change, with its reference." Blockers and Unverified are "None".
- TESTS.md: heading, Rules line and the Fast-track section with its empty table. No plan section.
- plans/INDEX.md: the Plans table with no rows.
- No plan folder is created.

## Step 7. Approval
| Reply | Action |
| --- | --- |
| Contains "apruebo" and asks for no change | Go to Step 8. |
| Asks for a change | Apply it, send the full preview again, stay in Step 7. |
| Anything else | Send "¿Apruebas la vista previa? Responde 'apruebo' o indica cambios." Stay in Step 7. |

## Step 8. Create
Create exactly the files of the approved preview, with exactly the previewed content. If the hook was chosen, run `git config core.hooksPath .githooks`. Create no other file and run no other command.

## Step 9. Verify
Run each check. Do not fix a failure without approval.

| # | Check | How |
| --- | --- | --- |
| 1 | Every previewed file exists at its path | List files |
| 2 | WORKFLOW.md is identical to references/workflow-v0.1.md | Compare line by line |
| 3 | The text between the agents-core markers is identical to references/agents-core-v0.1.md | Compare line by line |
| 4 | Every required section of the File map in WORKFLOW.md exists in AGENTS.md, STATUS.md, TESTS.md and plans/INDEX.md | Search each heading |
| 5 | Every relative link points to an existing file | Check each link |
| 6 | No file outside the preview was created | List files |
| 7 | If the hook was installed: `git hook run pre-commit` ends with 0 failures | Run it and copy its last line |

## Step 10. Close
Send this message, filled in:

~~~text
Cierre de proyecto-iniciar
- Archivos creados: <lista>
- Hook de pre-commit: <instalado o no instalado>
- Valores PENDING: <lista o "ninguno">
- Verificación: <n> de 7 correctas. Fallas: <lista o "ninguna">
- Siguiente paso: pide un cambio con su referencia. El agente elegirá fast-track o flujo completo según WORKFLOW.md.
- No hice commit.
~~~
