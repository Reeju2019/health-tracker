import { getDocument, GlobalWorkerOptions, PDFDataRangeTransport, type PDFDocumentProxy, Util } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker&url'
import { readPart } from './books.ts'
import { findProgram, type Found, type Piece } from './findProgram.ts'

GlobalWorkerOptions.workerSrc = workerUrl
const asset = (path: string) => new URL(`pdfjs/${path}/`, document.baseURI).href

export interface OpenPdf {
  doc: PDFDocumentProxy
  close: () => void
}

/** Open a stored PDF. Only the parts of the file that a page needs are read. */
export async function openPdf(id: string, size: number): Promise<OpenPdf> {
  let fail: (e: unknown) => void = () => {}
  const failed = new Promise<never>((_, reject) => (fail = reject))
  const range = new PDFDataRangeTransport(size, null)
  range.requestDataRange = (begin, end) => {
    readPart(id, begin, end - begin).then((bytes) => range.onDataRange(begin, bytes), fail)
  }
  const task = getDocument({
    range,
    rangeChunkSize: 512 * 1024,
    disableAutoFetch: true,
    disableStream: true,
    cMapUrl: asset('cmaps'),
    iccUrl: asset('iccs'),
    standardFontDataUrl: asset('standard_fonts'),
    wasmUrl: asset('wasm'),
  })
  const close = () => void task.destroy().catch(() => {})
  try {
    return { doc: await Promise.race([task.promise, failed]), close }
  } catch (e) {
    close()
    throw e
  } finally {
    failed.catch(() => {})
  }
}

export async function drawCover(doc: PDFDocumentProxy): Promise<string> {
  const page = await doc.getPage(1)
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: 132 / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(Math.min(viewport.height, 264))
  await page.render({ canvas, viewport }).promise
  return canvas.toDataURL('image/jpeg', 0.7)
}

async function readPage(doc: PDFDocumentProxy, number: number): Promise<Piece[]> {
  const page = await doc.getPage(number)
  const viewport = page.getViewport({ scale: 1 })
  // Links are optional, so the text is still read when they cannot be.
  const [{ items }, notes] = await Promise.all([page.getTextContent(), page.getAnnotations().catch(() => [])])
  page.cleanup()
  const links = notes.flatMap(({ subtype, url, rect }) => {
    if (subtype !== 'Link' || !url) return []
    const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]) as number[]
    const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]) as number[]
    return [{ url, left: Math.min(x1, x2), right: Math.max(x1, x2), top: Math.min(y1, y2), bottom: Math.max(y1, y2) }]
  })
  return items.flatMap((i) => {
    if (!('str' in i) || !i.str.trim()) return []
    const [a, b, c, d, x, y] = Util.transform(viewport.transform, i.transform) as number[]
    const size = Math.hypot(c, d)
    // The text stands on y, so its middle is a little above.
    const midX = x + i.width / 2
    const midY = y - size * 0.3
    const link = links.find((l) => midX >= l.left && midX <= l.right && midY >= l.top && midY <= l.bottom)?.url
    return [{ text: i.str, x, y, width: i.width, size, turned: Math.abs(b) > Math.abs(a), link }]
  })
}

/** Look through a stored PDF for a training plan. Pages are read one by one, so that large files work too. */
export async function searchPdf(id: string, size: number, onProgress: (part: number) => void): Promise<Found> {
  const { doc, close } = await openPdf(id, size)
  try {
    const pages: Piece[][] = []
    for (let n = 1; n <= doc.numPages; n++) {
      // A damaged page should not hide the others.
      pages.push(await readPage(doc, n).catch(() => []))
      onProgress(n / doc.numPages)
    }
    return findProgram(pages)
  } finally {
    close()
  }
}
