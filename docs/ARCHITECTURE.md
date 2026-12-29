# Architecture

The screens are a React app. Capacitor packs them into an Android app and gives them access to files, sharing and the back gesture. All files are inside the app, so nothing is loaded from the internet.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/engine.ts` | Rules for daily targets. Pure functions, covered by `tests/engine.test.ts`. |
| `src/lib/findProgram.ts` | Finds training days, exercises, sets and reps in the text of a PDF. Pure functions, covered by `tests/findProgram.test.ts`. |
| `src/lib/program.ts` | Starts, changes and stops a training plan. Covered by `tests/program.test.ts`. |
| `src/lib/video.ts` | Recognises YouTube addresses, and makes the one behind the video button. |
| `src/lib/storage.ts`, `useStore.ts` | Goals, activity and weights: checking, loading and saving. |
| `src/lib/books.ts`, `useBooks.ts` | The PDF list, and copying PDFs into the app. |
| `src/lib/pdf.ts` | Opens a stored PDF with PDF.js, and reads its text with the place of each word. |
| `src/lib/backup.ts`, `recovery.ts` | Saves backups and keeps unreadable text available for export. |
| `src/lib/back.ts` | Decides what Android's back gesture closes. |
| `src/components/` | One file per screen or shared control. `Reader.tsx` is the PDF reader. |
| `scripts/copy-pdfjs.mjs` | Copies PDF.js fonts and image decoders into the app before each build. |
| `scripts/test-phone.mjs` | Tests the app on a phone the way a person uses it. |
| `scripts/check-main.mjs` | Keeps personal AI context, PDFs and backups out of `main`. |
| `android/` | The Android project: permissions, icon, launch screen and signing. |

## Data on the phone

| Data | Place |
| --- | --- |
| Goals, activity, weights, daily plans, the training plan in use | `localStorage`, key `health-tracker:v1` |
| Unreadable text | `health-tracker:v1:unreadable` and numbered copies ending in `:1`, `:2`, etc. |
| PDF list: title, size, last page, small cover | `localStorage`, key `health-tracker:books:v1` |
| PDF files | The app's private folder, `books/<id>.pdf` |

Android removes all of it with the app. Cloud backup is off, so health data does not leave the phone unless the owner moves a backup file.

## From a PDF to daily targets

1. `searchPdf` reads the text of every page with its position. Nothing is guessed from pictures, so a scan has nothing to read.
2. `findProgram` puts the words back into lines and columns. It looks for a table with "Sets" and "Reps" above its columns, and for lines such as "Push-ups 3 x 10". Headings and the column beside the exercises give the names of the training days and weeks. When the weeks start again, the PDF has several versions, and the owner picks one.
3. A link belongs to the text that it covers. When the name of an exercise links to a YouTube video, only the video's id and start time are kept. Every other address is ignored, because a PDF can link to any place.
4. A row without a number is not guessed. The sheet lists it as "Not included", and the owner checks the plan before it is used.
5. `startProgram` stores the plan in `program`. An exercise that the owner or the app already has keeps its history. The others come and go with the plan.
6. `buildPlan` in `engine.ts` asks for the next training day on each active day. The plan of a day remembers in `training` which training day it was, so later changes do not touch it.

To teach it another layout, add a made-up page to `tests/findProgram.test.ts` first. Never copy one from a real program.

## Decisions worth knowing

- **Past days never change.** Each day's targets are stored when the day starts.
- **Large PDFs.** A file is copied in 3 MB pieces, and the reader then loads only the parts that a page needs. Memory use does not grow with the size of the file.
- **Interrupted imports.** A PDF joins the list only after it has been copied and opened. Leftover copies are deleted at the next start.
- **The PDF in use can be gone.** The plan is stored with the owner's data, so a backup on a new phone works without the PDF. Removing the PDF in the app stops the plan.
- **No internet permission.** `AndroidManifest.xml` removes it on purpose. A feature that needs it changes the app's main promise, so discuss it first.
- **Backups go to Downloads.** Android's file picker always lists that folder, unlike Documents on some phones.
- **Page size limit.** The reader draws at most 16 million pixels per page, since some phones fail above that.
