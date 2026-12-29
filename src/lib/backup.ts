import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import type { Day } from './dates.ts'
import type { AppState } from './types.ts'

/** Save the data outside the app, so that it survives removing the app. Returns what to tell the owner. */
export async function saveBackup(state: AppState, today: Day): Promise<string> {
  const time = new Date().toTimeString().slice(0, 8).replace(/:/g, '')
  return saveFile(`health-tracker-backup-${today}-${time}.json`, JSON.stringify(state))
}

export async function saveOldData(text: string): Promise<string> {
  const path = `health-tracker-old-${Date.now()}.txt`
  if (Capacitor.isNativePlatform()) return saveFile(path, text)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  link.download = path
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  link.click()
  return ''
}

async function saveFile(path: string, data: string): Promise<string> {
  const file = { path, data, encoding: Encoding.UTF8 }
  if (Capacitor.getPlatform() === 'android') {
    try {
      // Android's file picker always lists Downloads, so the backup is easy to find again.
      await Filesystem.writeFile({ ...file, path: `Download/${file.path}`, directory: Directory.ExternalStorage })
      return `Saved in your phone's Downloads folder as ${file.path}.`
    } catch {
      // Some phones do not allow this. Let the owner choose a place instead.
    }
  }
  const { uri } = await Filesystem.writeFile({ ...file, directory: Directory.Cache })
  await Share.share({ files: [uri] })
  return ''
}
