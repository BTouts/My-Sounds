import { ipcMain, shell, nativeImage } from 'electron'
import fs from 'fs'
import path from 'path'
import Store from 'electron-store'
import { FreesoundSource } from '../sources/freesound'
import { CcMixterSource } from '../sources/ccmixter'
import { ArchiveSource } from '../sources/archive'
import { LocSource } from '../sources/loc'
import { BbcSource } from '../sources/bbc'
import { LoopermanSource } from '../sources/looperman'
import type { SampleSource, SearchQuery, SampleResult } from '../sources/base'
import {
  saveToLibrary, getLibrary, deleteFromLibrary,
  addFavorite, removeFavorite, getFavorites, isFavorite
} from '../db'
import {
  downloadToCache, copyToLibrary, getLibraryDir, getCachePath, getCacheDir
} from '../cache'

interface Settings {
  freesoundKey: string
  enabledSources: string[]
  cacheSizeMb: number
}

const FREESOUND_KEY_SENTINEL = '••••••••'
const AUDIO_FORMATS = new Set(['mp3', 'wav', 'ogg', 'flac', 'aiff', 'm4a', 'aac', 'opus'])
const KNOWN_SOURCES = new Set(['freesound', 'looperman', 'archive', 'loc', 'bbc', 'pixabay'])

const store = new Store<Settings>({
  defaults: {
    freesoundKey: '',
    enabledSources: ['freesound', 'looperman', 'archive', 'loc', 'bbc', 'pixabay'],
    cacheSizeMb: 500
  }
})

// Keep a single LoopermanSource instance so the cookie jar persists across requests
const loopermanSource = new LoopermanSource()

function assertSafeUrl(url: unknown): string {
  if (typeof url !== 'string') throw new Error('URL must be a string')
  const u = new URL(url) // throws on invalid URL
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error(`Unsafe URL scheme: ${u.protocol}`)
  return url
}

function validateSample(raw: unknown): SampleResult {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid sample')
  const s = raw as Record<string, unknown>
  if (typeof s.id !== 'string' || !/^[a-z0-9_-]+$/i.test(s.id)) throw new Error('Invalid sample id')
  const format = typeof s.format === 'string' ? s.format.toLowerCase().replace(/[^a-z0-9]/g, '') : 'mp3'
  if (!AUDIO_FORMATS.has(format)) throw new Error(`Unsupported format: ${format}`)
  if (typeof s.source === 'string' && !KNOWN_SOURCES.has(s.source)) throw new Error(`Unknown source: ${s.source}`)
  if (s.previewUrl) assertSafeUrl(s.previewUrl)
  if (s.downloadUrl) assertSafeUrl(s.downloadUrl)
  return { ...(s as SampleResult), format }
}

function isInAllowedDir(filePath: string): boolean {
  const resolved = path.resolve(filePath)
  return (
    resolved.startsWith(path.resolve(getCacheDir()) + path.sep) ||
    resolved.startsWith(path.resolve(getLibraryDir()) + path.sep)
  )
}

function getSources(): SampleSource[] {
  const enabled = store.get('enabledSources')
  const all: SampleSource[] = [
    new FreesoundSource(store.get('freesoundKey')),
    new CcMixterSource(),
    new ArchiveSource(),
    new LocSource(),
    new BbcSource(),
    loopermanSource
  ]
  return all.filter((s) => enabled.includes(s.name))
}

export function registerHandlers(): void {
  ipcMain.handle('search', async (_e, query: SearchQuery) => {
    const sources = getSources()
    const settled = await Promise.allSettled(sources.map((s) => s.search(query)))
    const results: SampleResult[] = []
    for (const r of settled) {
      if (r.status === 'fulfilled') results.push(...r.value)
      else {
        // Strip any query strings from error messages to avoid leaking API keys in logs
        const msg = String((r as PromiseRejectedResult).reason?.message ?? '').replace(/\?[^\s]*/g, '?[redacted]')
        console.error('[search error]', msg)
      }
    }
    return results.map((r) => ({ ...r, isFavorite: isFavorite(r.id) }))
  })

  // For needsProxy sources: download via main (which has cookies/SSL bypass) → return localfile:// path
  ipcMain.handle('get-preview-url', async (_e, raw: unknown) => {
    const sample = validateSample(raw)
    const cached = getCachePath(sample.id, sample.format ?? 'mp3')
    if (fs.existsSync(cached)) return `localfile://${cached}`

    if (sample.source === 'looperman') {
      const buf = await loopermanSource.fetchBuffer(sample.previewUrl)
      fs.writeFileSync(cached, buf)
      return `localfile://${cached}`
    }

    await downloadToCache(sample.previewUrl, sample.id, sample.format ?? 'mp3')
    return `localfile://${cached}`
  })

  ipcMain.handle('download-to-cache', async (_e, raw: unknown) => {
    const sample = validateSample(raw)
    if (sample.source === 'looperman') {
      const dest = getCachePath(sample.id, sample.format ?? 'mp3')
      if (!fs.existsSync(dest)) {
        const buf = await loopermanSource.fetchBuffer(sample.downloadUrl ?? sample.previewUrl)
        fs.writeFileSync(dest, buf)
      }
      return dest
    }
    const sources = getSources()
    const source = sources.find((s) => s.name === sample.source)
    const url = source ? await source.getDownloadUrl(sample) : (sample.downloadUrl ?? sample.previewUrl)
    const dlHeaders = sample.source === 'freesound' && store.get('freesoundKey')
      ? (source as FreesoundSource).getAuthHeaders()
      : undefined
    return downloadToCache(url, sample.id, sample.format ?? 'mp3', dlHeaders)
  })

  ipcMain.handle('save-to-library', async (_e, raw: unknown) => {
    const sample = validateSample(raw)
    const format = sample.format ?? 'mp3'
    let cachePath: string

    if (sample.source === 'looperman') {
      cachePath = getCachePath(sample.id, format)
      if (!fs.existsSync(cachePath)) {
        const buf = await loopermanSource.fetchBuffer(sample.downloadUrl ?? sample.previewUrl)
        fs.writeFileSync(cachePath, buf)
      }
    } else {
      const sources = getSources()
      const source = sources.find((s) => s.name === sample.source)
      const url = source ? await source.getDownloadUrl(sample) : (sample.downloadUrl ?? sample.previewUrl)
      const dlHeaders = sample.source === 'freesound' && store.get('freesoundKey')
        ? (source as FreesoundSource).getAuthHeaders()
        : undefined
      cachePath = await downloadToCache(url, sample.id, format, dlHeaders)
    }

    const libPath = copyToLibrary(cachePath, sample.id, sample.title, format)
    saveToLibrary(sample, libPath)
    return libPath
  })

  ipcMain.handle('get-library', () => getLibrary())
  ipcMain.handle('delete-from-library', (_e, id: string) => deleteFromLibrary(id))
  ipcMain.handle('add-favorite', (_e, raw: unknown) => addFavorite(validateSample(raw)))
  ipcMain.handle('remove-favorite', (_e, id: string) => removeFavorite(id))
  ipcMain.handle('get-favorites', () => getFavorites())

  ipcMain.handle('get-settings', () => {
    const s = store.store
    return { ...s, freesoundKey: s.freesoundKey ? FREESOUND_KEY_SENTINEL : '' }
  })

  ipcMain.handle('save-settings', (_e, settings: Partial<Settings>) => {
    const safe = { ...settings }
    // Don't overwrite the real key with the masked sentinel or an empty value
    if (!safe.freesoundKey || safe.freesoundKey === FREESOUND_KEY_SENTINEL) {
      delete safe.freesoundKey
    }
    store.set(safe)
    return { ...store.store, freesoundKey: store.store.freesoundKey ? FREESOUND_KEY_SENTINEL : '' }
  })

  ipcMain.handle('open-library-folder', () => shell.openPath(getLibraryDir()))

  ipcMain.handle('open-external', (_e, url: string) => {
    try {
      const u = new URL(url)
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return
      return shell.openExternal(u.toString())
    } catch { /* ignore invalid URLs */ }
  })

  ipcMain.handle('is-in-library', (_e, id: string) => {
    const lib = getLibrary()
    return lib.some((e) => e.id === id)
  })

  // Native drag-out to FL Studio / any DAW
  // Must use ipcMain.on (synchronous) — startDrag requires being called in dragstart handler
  ipcMain.on('start-drag', (event, filePath: string) => {
    if (typeof filePath !== 'string') return
    const resolved = path.resolve(filePath)
    if (!isInAllowedDir(resolved)) return
    if (!fs.existsSync(resolved)) return
    event.sender.startDrag({
      file: resolved,
      icon: nativeImage.createEmpty()
    })
  })
}
