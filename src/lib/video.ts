/** A YouTube video, as the part of its short address after "youtu.be/", such as "abcdefghijk" or "abcdefghijk?t=30". */
const VIDEO = /^[\w-]{11}(?:\?t=\d{1,5})?$/

export const isVideo = (v: unknown): v is string => typeof v === 'string' && VIDEO.test(v)

/** The video that an address leads to. Null for anything but a YouTube video: a PDF can link to any place. */
export function videoId(address: string): string | null {
  let url: URL
  try {
    url = new URL(address)
  } catch {
    return null
  }
  if (!/^https?:$/.test(url.protocol)) return null
  const host = url.hostname.replace(/^(?:www|m)\./, '')
  const path = url.pathname.split('/')
  let id: string | null = null
  if (host === 'youtu.be') id = path[1]
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = path[1] === 'watch' ? url.searchParams.get('v') : /^(?:shorts|embed|live|v)$/.test(path[1]) ? path[2] : null
  const at = /^(\d{1,5})s?$/.exec(url.searchParams.get('t') ?? url.searchParams.get('start') ?? '')
  const video = `${id}${at && Number(at[1]) > 0 ? `?t=${at[1]}` : ''}`
  return isVideo(video) ? video : null
}

/** Where to watch an exercise: the video that the PDF names for it, or a search. */
export const videoUrl = (name: string, video?: string) =>
  video ? `https://youtu.be/${video}` : `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} exercise how to`)}`
