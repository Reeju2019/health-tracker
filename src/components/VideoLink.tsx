import type { Exercise } from '../lib/types.ts'
import { videoUrl } from '../lib/video.ts'

/** Shows how an exercise is done. The video opens in YouTube or the browser, because this app never goes online. */
export function VideoLink({ exercise, wide }: { exercise: Exercise; wide?: boolean }) {
  const { name, video } = exercise
  return (
    <a
      className={wide ? 'video secondary' : 'video'}
      href={videoUrl(name, video)}
      target="_blank"
      rel="noreferrer"
      aria-label={video ? `Watch the video for ${name} on YouTube` : `Search YouTube for ${name}`}
    >
      <svg width="40" height="28" viewBox="0 0 40 28" aria-hidden="true">
        <rect width="40" height="28" rx="8" />
        <path d="M16 8v12l10-6z" />
      </svg>
      {wide && (video ? 'Watch how to do it' : 'Find a video')}
    </a>
  )
}
