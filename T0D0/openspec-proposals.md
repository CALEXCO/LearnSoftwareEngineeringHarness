# Propuestas de OpenSpec

Salen de [review.md](review.md). Hay 8 para proponer y 5 para explorar antes.

- Lánzalas de una en una y en este orden.
- Los textos están en inglés por la regla de `CLAUDE.md`.
- Los fallos de las propuestas 1, 2, 4, 5 y 6 están contrastados con el código. El de la 3 viene de la revisión: no se ha vuelto a ejecutar el test.

## Proponer

### Fiabilidad

- [ ] **1. Aprobación ligada a la versión revisada**

```
/openspec-propose bind-approval-to-reviewed-version: The green must apply to the exact files that were evaluated. Today readCode skips the final project's README, so it can change after the review. The code is also compared only before judging the explanation, not after the verdict. Cover all evaluated files, including the README, and check them again before marking the exercise completed.
```

- [ ] **2. Falsos positivos en los tests del alumno**

```
/openspec-propose fix-student-test-false-positives: In evaluateProject, any result other than "pass" against a faulty version counts as a caught mistake, including compile errors and timeouts. Distinguish an assertion failure, a compile error, a timeout and an infrastructure error. Decide when a timeout is a legitimate catch, because a planted mistake may cause an infinite loop. Show inconclusive runs without revealing the planted mistake.
```

- [ ] **3. Test de C en Mac ARM64**

```
/openspec-propose fix-c-memory-test-macos-arm64: On ARM64 Macs, the C memory error test detects heap-buffer-overflow but reports a binary address instead of trim.c. Find out whether the cause is the symbols, the processing of the diagnostic or the expectation of the test, and fix it there.
```

- [ ] **4. Evaluar proyectos grandes sin IA**

```
/openspec-propose decouple-evaluation-from-teacher-context: The extension calls readCode before evaluating, so a solution over 100,000 bytes cannot even run its tests locally. Run the tests regardless of size, and apply the limit only when asking the teacher, with a clear message.
```

- [ ] **5. Canal de resultados separado**

```
/openspec-propose separate-test-result-channel: Test results (@@case, @@pass, @@fail, @@end) share stdout with the student's program, which can imitate them. Move them to a separate channel in every language, check that all expected cases ran, and distinguish an incomplete run from a wrong solution. No language-specific logic in src/. State what this cannot prevent while the student's code and the tests share a process.
```

- [ ] **6. Que los diagnósticos no filtren tests ocultos**

```
/openspec-propose filter-hidden-test-diagnostics: Compile and runtime errors can quote hidden tests, and they reach both the student's report and the teacher. Filter them before either receives them, keeping what helps the student fix their own code. Cover every language with tests. Reading the hidden files at runtime is out of scope: it belongs to the isolation change.
```

### Portabilidad e instalación

- [ ] **7. Copia de seguridad de cursos**

```
/openspec-propose course-backup-and-restore: Export and import a complete course to recover it or move it to another computer. The backup includes progress and hidden materials, which must not be readable in the course folder or easy to read in the file. Distinguish restoring a course from making an independent copy with a new id. Never overwrite the student's work. Also prevent two windows from losing each other's changes in the store.
```

- [ ] **8. Diagnóstico de herramientas**

```
/openspec-propose environment-check: Add a command that checks the selected AI provider and the tools of each language, using the check in language.json. Show what is missing and how to install it. It must not spend AI quota.
```

## Explorar antes de proponer

Les falta una decisión de producto o de arquitectura.

- [ ] **9. Aislamiento de la ejecución.** Es P0: explórala ya, en paralelo con las propuestas pequeñas. Exigir Docker, por ejemplo, cambiaría la instalación para todos los alumnos.

```
/openspec-explore isolate-code-execution: How to run student and AI code without access to personal files, secrets or the network, and with memory, CPU and process limits, on macOS, Linux and Windows. Compare containers with operating system sandboxes. Decide what happens if isolation is not available.
```

- [ ] **10. Modelo de competencias**

```
/openspec-explore competency-model: Track competencies with evidence and no grades, across exercises and courses. It must support spaced review, adaptive reinforcement and a progress view later.
```

- [ ] **11. Curso con un repositorio evolutivo**

```
/openspec-explore evolving-repository-course: A course on one repository that evolves: understand it, fix an issue, add tests, refactor, add a feature, review a pull request, fix a regression and prepare a release. Define the smallest useful first version, including Git.
```

- [ ] **12. Consumo de IA y trabajo sin conexión**

```
/openspec-explore ai-budget-and-offline: Usage history and a maximum budget per course, a model per task, and a "waiting for the teacher" state when the provider is down. Check what usage data Claude, Codex and Copilot provide.
```

- [ ] **13. Núcleo independiente de la interfaz**

```
/openspec-explore ui-independent-core: Move the coordination in learn.ts, extension.ts and direct.ts out of the VS Code layer, and test it with a minimal terminal interface. Decide whether it is worth doing before connecting Pi.
```

## Fuera por ahora

Gestión de clases, biblioteca de ejercicios validados, modelos locales y otros IDE. Dependen de lo anterior.
