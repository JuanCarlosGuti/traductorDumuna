# Data format

The importer (`npm run import:corpus`) reads the files below from the data folder (`data/` by default, or `CORPUS_DATA_DIR`) and rebuilds `corpus.db` (SQLite, git-ignored). All CSV files are UTF-8 **with BOM** and are read with `csv-parse` (`bom: true`). Column names, sheet names and values are in Spanish because the source material is Spanish–Damana and the files are shared with Spanish-speaking native speakers; the importer maps the CSV headers to English column names when reading (`CSV_COLUMNS` in `backend/src/importer/importer.service.ts`) and stores `aprobado`/`revisar` as `approved`/`review`.

## Files

| File | Columns | Required |
| --- | --- | --- |
| `corpus_oraciones.csv` | `id, damana, espanol, estado, fuente` — sentence pairs. `estado` is `aprobado` (approved) or `revisar` (needs review). | yes |
| `corpus_frases_v2.csv` | `fuente, damana, espanol, notas` — everyday phrases. | yes |
| `corpus_vocabulario_v3.csv` | `espanol, damana, categoria, notas, fuente` — dictionary entries. | yes |
| `corpus_conjugaciones.csv` | `damana, espanol, lema, fuente, notas` — conjugated verb forms. | yes |
| `reglas_damana.xlsx` | Sheet `reglas` (type, form, what it does, base example, example with the rule, translation, notes) and sheet `nombres propios` (proper names). | no (a warning is logged) |
| `formato_elicitacion*.xlsx` | Sheet `elicitacion`: `id, ambito, palabra_es, palabra_dm, ejemplo_es, ejemplo_dm, variante, notas`. Batches filled in by native speakers; each row yields a dictionary entry and an everyday sentence, and unfilled rows become "pending" items. | no |
| `pruebas_traduccion.csv` | `espanol, damana_esperado, ambito` — test set for `npm run evaluate`. | no |
| `curso_frases_sencillas.json` | The course «Frases sencillas» shown in the Curso tab (see below). | no |

## Course file

`curso_frases_sencillas.json` (UTF-8, a BOM is tolerated):

```json
{
  "lecciones": [
    {
      "id": "donde",
      "seccion": "Frases sencillas",
      "titulo": "Dónde: -mba y -rga",
      "estado": "hipotesis",
      "explicacion": "Plain-Spanish explanation for the learner.",
      "patron": "lugar + -mba = en el lugar",
      "variantes": [["-mba", "-nba"]],
      "ejemplos": [
        { "damana": "nʉnka shkua gontka", "espanol": "el agua es una", "marca": "nʉnka" }
      ]
    }
  ]
}
```

- `id`: a-z, 0-9 and hyphens, unique. `estado`: `frases` (fixed expressions), `regla` (a rule recorded in the app, to be confirmed) or `hipotesis` (seen in what the speakers wrote, to be confirmed).
- `marca` (optional): what the exercises practise. `-mba` is a suffix, `ransh-` a prefix, `nʉnka` a whole word. If it does not appear in its sentence it is dropped.
- `seccion` (optional): the section the lesson is listed under in the Curso tab (for example «Frases sencillas», «Comentar en la reunión», «Predicar»), in the order the lessons appear.
- `variantes` (optional): groups of marks that are written differently for the same thing; the exercises never offer one as the wrong answer for another of its group.
- Every example must be a sentence that already exists in the corpus (sentences, phrases or conjugations; accents, capitals and punctuation do not matter, `ʉ` and `ñ` do). Examples that are not found are skipped and listed by `npm run import:corpus`. A malformed file stops the import.

## Orthography rules

- `ʉ` (U+0289) is a full letter of the Damana alphabet. Search, tokenization and sorting treat it as a letter; `ʉ` and `u` are never equivalent.
- `ñ` is also a full letter in both languages; `ñ` and `n` are never equivalent.
- Normalization (`backend/src/common/text/normalizer.ts`): lowercase, NFD, recompose `n` + U+0303 into `ñ`, then strip combining marks. Accents are removed (`á` → `a`); `ʉ` and `ñ` are preserved.
- Damana text is tokenized on anything that is not a Unicode letter, `ʉ` or an inner apostrophe.
- The importer rewrites `ü`/`Ü` to `ʉ`/`Ʉ` in Damana columns (some Word sources use `ü` as a stand-in). In elicitation sheets `u+` is also accepted for `ʉ`, and Spanish words that really contain `ü` are protected. A plain `u` is never converted. Source files are not modified.
- Sentences with `estado = revisar` take part in the translator's retrieval with half the score.
