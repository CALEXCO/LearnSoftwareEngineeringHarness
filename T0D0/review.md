# Learn SE Harness · Revisión técnica y pedagógica

28 de diciembre de 2026 · Revisión del código local y ejecución de la suite gratuita.

Learn SE Harness tiene una base sólida para el aprendizaje individual. Combinar pruebas automáticas, explicación del alumno y evaluación de sus propios tests es uno de sus mayores aciertos. Para utilizarlo con muchos alumnos o enseñar ingeniería del software en proyectos reales, priorizaría el aislamiento, la fiabilidad de la evaluación y la continuidad del aprendizaje.

## 1. Limitaciones más importantes

| Limitación | Prioridad | Consecuencia |
|---|---|---|
| Ejecución sin aislamiento | Crítica | El código puede afectar al ordenador del alumno. |
| Confidencialidad de los tests ocultos | Alta | El código del alumno comparte entorno con el evaluador. |
| Fiabilidad de la evaluación | Alta | Algunos resultados pueden interpretarse como aciertos por error. |
| Dependencia de la IA | Alta | Coste, latencia y resultados variables. |
| Adaptación pedagógica | Alta | El profesor conoce parcialmente la evolución del alumno. |
| Tamaño de los proyectos | Alta | El flujo favorece ejercicios pequeños y autocontenidos. |
| Persistencia local | Alta | Cambiar de ordenador o recuperar cursos resulta difícil. |
| Cobertura de ingeniería del software | Media | Faltan prácticas profesionales habituales. |
| Experiencia de usuario | Media | Hay pasos manuales y poca visibilidad del aprendizaje acumulado. |
| Distribución y compatibilidad | Media | La instalación manual y las herramientas por lenguaje exigen configuración. |

Las prioridades son una valoración de la revisión. Los riesgos deducidos del código se distinguen de los resultados observados en las pruebas de la sección 11.

## 2. Seguridad y aislamiento

La extensión ejecuta código del alumno y de la IA en el ordenador del usuario, incluso durante la creación de ejercicios. El [evaluador](../src/core/evaluator.ts) copia los archivos a una carpeta temporal. Los [procesos](../src/core/process.ts) conservan los permisos del usuario y heredan variables de entorno.

Hay límites de tiempo y salida. Falta restringir el acceso al sistema de archivos, Internet y credenciales, el consumo de memoria y CPU y la creación de procesos secundarios. La terminación de procesos secundarios también depende del sistema operativo.

**Recomendación.** Ejecutar compilaciones y pruebas en entornos efímeros aislados, mediante contenedores restringidos o máquinas virtuales ligeras. Limitar recursos, montar solo los archivos imprescindibles, utilizar un entorno sin secretos y controlar el acceso a la red.

## 3. Fiabilidad de la evaluación

### Confidencialidad de las pruebas

La solución y los tests ocultos comparten carpeta temporal. Los errores de compilación y ejecución pueden incluir fragmentos de pruebas. El [informe](../src/core/report.ts) muestra diagnósticos al alumno y el [profesor](../src/core/teacher.ts) recibe parte de ese informe. Conviene separar los materiales privados y filtrar los diagnósticos antes de entregarlos a cualquiera de los dos.

### Resultados por salida estándar

El [evaluador](../src/core/evaluator.ts) interpreta marcas de texto en el mismo canal donde escribe el programa del alumno. Esto puede producir resultados ambiguos. Conviene separar el canal de resultados, comprobar que se ejecutaron los casos previstos y distinguir una ejecución incompleta de un fallo de la solución.

### El verde representa un logro histórico

[Progress.start](../src/core/progress.ts) solo cambia ejercicios pendientes. Si el alumno modifica una solución completada, sigue verde aunque deje de funcionar. Se podría conservar el logro y mostrar por separado si la versión actual está verificada.

### Cambios después de la revisión

La [extensión](../src/extension.ts) compara el código guardado con el revisado antes de juzgar la explicación. [readCode](../src/core/teacher.ts) excluye el README, obligatorio en el proyecto final. El alumno puede modificarlo sin invalidar la revisión. Conviene vincular la aprobación a una versión concreta de todos los archivos evaluados y comprobarla de nuevo al recibir el veredicto.

### Falsos positivos en las pruebas del alumno

En [project.ts](../src/core/project.ts#L169), cualquier resultado distinto de pass frente a una versión defectuosa cuenta como defecto detectado. Esto puede incluir errores de compilación o tiempos agotados. El evaluador debería distinguir un fallo de aserción esperado, un error de infraestructura y una ejecución inconclusa.

## 4. Limitaciones pedagógicas

El sistema conserva ejercicios completados, número de revisiones, problemas recientes, revisión anterior y respuestas de la entrevista. Con esos datos adapta ejercicios posteriores, pero falta un historial explícito de competencias. Completar diez ejercicios de Go puede ocultar dificultades persistentes en un concepto concreto.

Un modelo sin notas podría mostrar lo siguiente.

| Competencia | Estado | Evidencia |
|---|---|---|
| Variables | Dominada | Resuelve ejercicios sin ayuda |
| Condicionales | Dominada | Explicaciones correctas |
| Recursividad | En aprendizaje | Confunde el caso base |
| Concurrencia | Necesita refuerzo | Errores repetidos |
| Diseño de pruebas | Pendiente | Sin evidencia suficiente |

### Retención y autonomía

Faltan repasos espaciados, recuperación de conocimientos anteriores, transferencia a problemas nuevos y refuerzo de conceptos olvidados. Sería útil volver a comprobar la autonomía días o semanas después de completar un ejercicio.

### Comprensión profunda

Una explicación aceptada aporta evidencia limitada. El profesor podría pedir al alumno que prediga la salida, modifique una condición, encuentre un defecto nuevo, justifique una decisión de diseño, resuelva una variante sin ayuda o compare dos implementaciones.

### Continuidad de la tutoría

El flujo se centra en revisar, dar pistas y juzgar una explicación. Una conversación continuada permitiría explorar dudas, recuperar explicaciones anteriores y conectar conceptos entre ejercicios.

## 5. Calidad de la generación con IA

La validación antes de entregar contenido es un punto fuerte. Cada comprobación tiene un alcance concreto.

| Comprobación actual | Qué queda sin demostrar |
|---|---|
| La solución de referencia pasa dos veces | Corrección para todas las entradas |
| Tres soluciones incorrectas fallan | Detección de todos los errores relevantes |
| El código inicial compila | Calidad del diseño pedagógico |
| Una IA revisa el enunciado | Ausencia de ambigüedades |
| El alumno explica la solución | Capacidad para reproducirla autónomamente |

La generación y la revisión pueden compartir errores conceptuales, especialmente si se utiliza el mismo modelo. Incorporaría pruebas basadas en propiedades, casos límite, más pruebas de mutación, revisiones independientes con otro modelo y un catálogo reutilizable de ejercicios validados.

## 6. Tamaño y alcance del proyecto final

| Concepto | Límite actual |
|---|---:|
| Preguntas de entrevista | 5 |
| Ejercicios generados por tanda | 2 |
| Tamaño acumulado para leer la solución | 100.000 bytes |
| Compilación | 120 segundos |
| Ejecución de pruebas ocultas | 5 segundos |
| Ejecución de pruebas del alumno | 10 segundos |
| Versiones incorrectas del proyecto | Hasta 8 |
| Problemas recientes conservados por ejercicio | 6 |

La [extensión](../src/extension.ts) llama a [readCode](../src/core/teacher.ts) antes de evaluar. El límite de 100.000 bytes puede impedir incluso una evaluación local sin IA. Separaría la ejecución de pruebas de la preparación del contexto para el profesor.

Los límites favorecen ejercicios introductorios. Resultan restrictivos para aplicaciones web completas, arquitectura por capas, microservicios, bases de datos, sistemas distribuidos, dependencias externas, múltiples módulos y pruebas de integración o de extremo a extremo.

## 7. Cobertura de ingeniería del software

El producto ya practica implementación, resolución de problemas, depuración, pruebas unitarias, requisitos, revisión de código, documentación y adaptación a un cambio.

| Área | Cobertura estimada |
|---|---|
| Programación y pruebas unitarias | Buena |
| Requisitos y revisión de código | Parcial |
| Desarrollo asistido por IA y refactorización | Parcial |
| Arquitectura y patrones de diseño | Limitada |
| Git y gestión de versiones | Sin flujo específico |
| Integración continua | Sin flujo específico |
| Trabajo en equipo | Sin flujo específico |
| Mantenimiento de sistemas existentes | Sin flujo específico |
| Observabilidad | Sin flujo específico |
| Despliegue real | Sin flujo específico |

**Propuesta de curso con un repositorio evolutivo**

1. Entender un repositorio desconocido.
2. Resolver una incidencia.
3. Añadir pruebas.
4. Refactorizar una parte.
5. Implementar una funcionalidad.
6. Revisar una propuesta de otro desarrollador.
7. Resolver una regresión.
8. Adaptar la arquitectura a un requisito nuevo.
9. Preparar una versión para producción.

Mantener el mismo proyecto durante el curso permitiría experimentar las consecuencias de decisiones anteriores.

## 8. Persistencia y portabilidad

La carpeta del curso contiene los ejercicios y un identificador. El progreso, los tests ocultos y otros datos viven en el almacenamiento global de VS Code. El [almacén](../src/core/store.ts) permite mover la carpeta en el mismo equipo.

- Copiar el curso a otro ordenador o guardarlo en Git no conserva toda la experiencia.
- Perder el almacenamiento de la extensión puede dejar cursos inutilizables.
- Dos copias con el mismo identificador pueden compartir progreso.
- Falta exportación completa y recuperación de cursos.
- La sustitución de archivos es atómica, pero dos ventanas pueden perder cambios al leer, modificar y guardar simultáneamente.
- Faltan distribución de cursos a una clase y seguimiento de varios alumnos.

Diseñaría una copia de seguridad que mantenga los materiales privados fuera de la carpeta visible y diferencie restaurar un curso de crear una copia independiente.

## 9. Coste y dependencia de la IA

Claude CLI, Codex CLI y GitHub Copilot permiten elegir proveedor. Crear un ejercicio puede requerir varias llamadas por correcciones y regeneraciones. La evaluación local es gratuita, pero completar formalmente el ejercicio requiere consultar a la IA.

Mejoras propuestas:

- Presupuesto máximo por curso y estimación previa.
- Historial de consumo por ejercicio.
- Selección de modelo por tarea.
- Reutilización de ejercicios validados.
- Compatibilidad con modelos locales.
- Continuidad del aprendizaje cuando el proveedor esté caído, dejando la aprobación pendiente del profesor.

## 10. Lenguajes, herramientas y distribución

La separación por carpetas en [languages](../languages/) permite ampliar lenguajes sin introducir lógica específica en el núcleo. El contrato favorece programas que se compilan y ejecutan como una unidad independiente.

Cuesta más representar aplicaciones con servicios externos, interfaces gráficas, aplicaciones móviles, interacción continua, procesos de larga duración, dependencias complejas e infraestructura que requiere despliegue. Kubernetes, Helm y Podman permiten comprobar archivos y configuraciones, pero no verifican un despliegue real.

El [README](../README.md) describe la instalación manual mediante VSIX, los requisitos de cada lenguaje y las cuentas de IA. Un diagnóstico inicial de herramientas y versiones reduciría la fricción.

## 11. Estado de las pruebas

Resultado observado con npm test en el entorno local durante la revisión.

| Resultado | Cantidad |
|---|---:|
| Total | 104 |
| Correctas | 101 |
| Fallidas | 1 |
| Omitidas | 2 |

**C en Mac ARM64.** La [prueba de errores de memoria](../src/test/evaluator.test.ts#L238) detecta heap-buffer-overflow, pero recibe la función trim y una dirección del binario sin el archivo trim.c esperado. El fallo se reprodujo al ejecutar la prueba individualmente. Queda por determinar si el origen está en la configuración de símbolos, el procesamiento del diagnóstico o la expectativa de la prueba.

**Elixir.** Se omitieron dos pruebas porque Elixir no estaba instalado.

**Cobertura pendiente.** Conviene ampliar las pruebas sistemáticas de integración con VS Code, interacción con paneles, recuperación tras interrupciones, varias ventanas, compatibilidad entre sistemas operativos y calidad pedagógica con modelos reales. No se ejecutaron las pruebas de pago con IA. La revisión no modificó el código de la extensión.

## 12. Hoja de ruta propuesta

### Fase 1. Fiabilidad

| Prioridad | Mejora |
|---|---|
| P0 | Aislar la ejecución del código |
| P0 | Proteger los tests y las soluciones ocultas |
| P0 | Separar y validar el canal de resultados |
| P0 | Corregir los falsos positivos del proyecto final |
| P1 | Exportar, importar y recuperar cursos |
| P1 | Resolver los problemas de compatibilidad de las pruebas |

### Fase 2. Inteligencia pedagógica

Modelo de competencias, memoria longitudinal, repaso espaciado, refuerzo adaptativo, conversaciones continuadas, evaluación de la autonomía y visualización del aprendizaje.

### Fase 3. Ingeniería del software real

Repositorios evolutivos, mantenimiento, Git, ramas, pull requests, refactorización con pruebas de regresión, diseño, arquitectura, bases de datos, servicios, CI/CD, despliegues, agentes y OpenSpec.

### Fase 4. Plataforma educativa

Cursos compartidos, exportación de itinerarios, gestión de alumnos, biblioteca de ejercicios validados, control de consumo, modelos locales e integración con otros entornos de desarrollo.

## Valoración general

| Dimensión | Valoración |
|---|---|
| Idea de producto | Muy buena |
| Arquitectura del núcleo | Buena |
| Extensibilidad de lenguajes | Muy buena |
| Validación de contenido generado | Buena |
| Experiencia de aprendizaje individual | Buena |
| Adaptación pedagógica | Intermedia |
| Fiabilidad de la evaluación | Mejorable |
| Ingeniería del software avanzada | Limitada |
| Portabilidad | Limitada |
| Seguridad de ejecución | Insuficiente |
| Preparación para uso institucional | Insuficiente |

Los tres objetivos prioritarios son aislar la ejecución, construir una memoria pedagógica y permitir que un mismo proyecto evolucione durante todo un curso. Este último acercaría la experiencia al trabajo profesional.

## Anexo · VS Code, IDE propio y Pi

Esta recomendación posterior a la revisión supone que Pi es el agente de programación. La integración propuesta aún no se ha probado.

Mantendría VS Code como interfaz principal. El [núcleo](../src/core/) ya está separado de VS Code. Extraería de [learn.ts](../src/learn.ts), [extension.ts](../src/extension.ts) y [direct.ts](../src/direct.ts) la coordinación de cursos, revisiones y progreso que todavía depende de los paneles. VS Code seguiría a cargo de abrir archivos, guardar cambios pendientes y mostrar resultados.

Probaría una interfaz de terminal mínima para consultar el plan, evaluar una entrega y responder al profesor. Después conectaría Pi a esas operaciones públicas en un ejercicio de delegación. El agente del alumno solo debería acceder a materiales visibles. Los tests, las referencias, las reglas privadas y la decisión de completar el ejercicio quedarían bajo control del evaluador y el profesor. La IA creadora y revisora seguiría sin herramientas.

La prueba de éxito sería empezar un ejercicio en VS Code, continuar en terminal y volver al editor con el mismo progreso, sin duplicar la lógica ni exponer datos privados. Antes de construir un IDE propio, identificaría una necesidad pedagógica concreta que ambas interfaces impidan satisfacer y la probaría con un prototipo pequeño.
