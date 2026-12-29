# Architecture

The screens are a React app. Capacitor packs them into an Android app and gives them access to files, sharing and the back gesture. All files are inside the app, so nothing is loaded from the internet.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/lib/engine.ts` | Rules for daily targets. Pure functions, covered by `tests/engine.test.ts`. |
| `src/lib/storage.ts`, `useStore.ts` | Goals, activity and weights: checking, loading and saving. |
| `src/lib/books.ts`, `useBooks.ts` | The PDF list, and copying PDFs into the app. |
| `src/lib/pdf.ts` | Opens a stored PDF with PDF.js. |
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
| Goals, activity, weights, daily plans | `localStorage`, key `health-tracker:v1` |
| Unreadable text | `health-tracker:v1:unreadable` and numbered copies ending in `:1`, `:2`, etc. |
| PDF list: title, size, last page, small cover | `localStorage`, key `health-tracker:books:v1` |
| PDF files | The app's private folder, `books/<id>.pdf` |

Android removes all of it with the app. Cloud backup is off, so health data does not leave the phone unless the owner moves a backup file.

## Decisions worth knowing

- **Past days never change.** Each day's targets are stored when the day starts.
- **Large PDFs.** A file is copied in 3 MB pieces, and the reader then loads only the parts that a page needs. Memory use does not grow with the size of the file.
- **Interrupted imports.** A PDF joins the list only after it has been copied and opened. Leftover copies are deleted at the next start.
- **No internet permission.** `AndroidManifest.xml` removes it on purpose. A feature that needs it changes the app's main promise, so discuss it first.
- **Backups go to Downloads.** Android's file picker always lists that folder, unlike Documents on some phones.
- **Page size limit.** The reader draws at most 16 million pixels per page, since some phones fail above that.
