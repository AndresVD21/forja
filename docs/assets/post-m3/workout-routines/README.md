# Compact workouts, set types and routines

| File | Purpose |
|---|---|
| [workout-routines-light.svg](workout-routines-light.svg) | Light reference for workout entry, set type, routine editing, the exercise picker and the opt-in catalogue sharing |
| [workout-routines-dark.svg](workout-routines-dark.svg) | The same states using the dark theme |

![Compact workouts and routines in light theme](workout-routines-light.svg)

![Compact workouts and routines in dark theme](workout-routines-dark.svg)

Each frame represents a separate 390 px screen or sheet state. The workout frame shows
partially logged sets after the user entered weights and selected actual failure on set 3.
The **Confirm** column appears only in workouts started from a routine. Manual logging
continues to use the existing save flow. The sharing frame shows the preview after opt-in
during creation. A duplicate match leads to the existing-exercise choice described in 0014.
Use the existing
[M3 palette](../../m3-pages/README.md) and the set type semantic colors shown here.
Leave room for 44 px targets and 16 px inputs. Implement real confirmation controls and
selectable set numbers. Text markers and accessible names carry the same meaning in
both themes. Full Spanish labels may wrap. The boards are static references drawn for
Forja. The repo decisions define handling for saving, conflicts and empty states.

| English reference | Spanish reference |
|---|---|
| Set type | Tipo de serie |
| Warm-up (W) | Calentamiento (C) |
| Normal | Normal |
| To failure (F) | Al fallo (F) |
| Mark working sets to failure | Marcar series de trabajo al fallo |
| Routines | Rutinas |
| Create routine | Crear rutina |
| Edit routine | Editar rutina |
| Start routine | Iniciar rutina |
| Target reps | Repeticiones objetivo |
| Confirm set | Confirmar serie |
| Planned to failure | Objetivo al fallo |
| Add exercises | Agregar ejercicios |
| How to | Cómo se hace |
| Share with catalogue | Compartir con el catálogo |
| Save privately | Guardar en privado |
| Check the exercise details you’ll share. | Revisa los datos del ejercicio que vas a compartir. |
| Catalogue users can see these details. | Los usuarios del catálogo podrán ver estos datos. |
| Save and share | Guardar y compartir |
| Possible duplicate | Posible duplicado |
| Use existing exercise | Usar ejercicio existente |

See decisions [0012](../../../decisions/0012-compact-workout-layout.md),
[0013](../../../decisions/0013-workout-set-types.md) and
[0014](../../../decisions/0014-routines-and-catalogue-suggestions.md).
