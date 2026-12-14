import { clear, del, entries, get, set } from 'idb-keyval'
import type { FileRef } from '@/types'
import { uid } from '@/utils/format'

const MB = 1024 * 1024
export const LIMITS = { image: 10 * MB, video: 40 * MB, document: 10 * MB }
const DOC_TYPES = ['application/pdf', 'text/plain', 'text/csv', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']

export function validateFile(file: { type: string; size: number; name: string }, accept: 'image' | 'media' | 'any'): string | null {
  const kind = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : DOC_TYPES.includes(file.type) ? 'document' : null
  if (!kind || file.type === 'image/svg+xml') return `${file.name}: this file type is not supported`
  if (accept === 'image' && kind !== 'image') return `${file.name}: choose an image`
  if (accept === 'media' && kind === 'document') return `${file.name}: choose a photo or video`
  if (file.size > LIMITS[kind]) return `${file.name}: file is larger than ${LIMITS[kind] / MB} MB`
  return null
}

/** Downscale large photos before storing them. Falls back to the original if the browser cannot. */
async function compress(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 400 * 1024 || typeof createImageBitmap === 'undefined') return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82))
    bitmap.close()
    return blob && blob.size < file.size ? blob : file
  } catch (error) {
    console.warn('BuildOne: image compression skipped.', error)
    return file
  }
}

interface Stored { blob: Blob; name: string; mime: string }

export async function saveFile(file: File): Promise<FileRef> {
  const blob = await compress(file)
  const id = uid('file')
  const mime = blob.type || file.type
  await set(id, { blob, name: file.name, mime } satisfies Stored)
  return { id, name: file.name, mime, size: blob.size }
}
export const getFile = (id: string) => get<Stored>(id)
export const deleteFile = (id: string) => del(id)
export const clearFiles = () => clear()

export async function exportFiles(): Promise<{ id: string; name: string; mime: string; data: string }[]> {
  const out = []
  for (const [key, value] of await entries<string, Stored>()) {
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(String(r.result))
      r.onerror = () => reject(r.error)
      r.readAsDataURL(value.blob)
    })
    out.push({ id: key, name: value.name, mime: value.mime, data })
  }
  return out
}
export async function importFiles(files: { id: string; name: string; mime: string; data: string }[]) {
  for (const f of files) {
    const blob = await (await fetch(f.data)).blob()
    await set(f.id, { blob, name: f.name, mime: f.mime } satisfies Stored)
  }
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}
export async function downloadFile(ref: FileRef) {
  const stored = await getFile(ref.id)
  if (!stored) throw new Error('This file is no longer stored on this device')
  downloadBlob(stored.blob, ref.name)
}
