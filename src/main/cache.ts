import fs from 'fs'
import path from 'path'
import { app } from 'electron'
import https from 'https'
import http from 'http'

const MAX_CACHE_BYTES = 500 * 1024 * 1024 // 500 MB
const MAX_FILE_BYTES = 50 * 1024 * 1024   // 50 MB per file
const SAFE_FORMAT = /^[a-z0-9]+$/i
const PRIVATE_IP = /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|127\.|0\.)/
const METADATA_HOSTS = new Set(['169.254.169.254', 'metadata.google.internal'])

export function getCacheDir(): string {
  const dir = path.join(app.getPath('userData'), 'cache')
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function getLibraryDir(): string {
  const dir = path.join(app.getPath('home'), 'Music', 'Sampler')
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  return dir
}

export function getCachePath(sampleId: string, format = 'mp3'): string {
  const safeId = sampleId.replace(/[^a-z0-9_-]/gi, '_')
  const safeFormat = SAFE_FORMAT.test(format) ? format.toLowerCase() : 'mp3'
  const p = path.join(getCacheDir(), `${safeId}.${safeFormat}`)
  if (!p.startsWith(getCacheDir() + path.sep)) throw new Error('Cache path traversal detected')
  return p
}

export async function downloadToCache(
  url: string,
  sampleId: string,
  format = 'mp3',
  headers?: Record<string, string>
): Promise<string> {
  const dest = getCachePath(sampleId, format)
  if (fs.existsSync(dest)) {
    const now = new Date()
    fs.utimesSync(dest, now, now)
    return dest
  }

  await downloadFile(url, dest, headers)
  evictCacheIfNeeded()
  return dest
}

export function copyToLibrary(cachePath: string, sampleId: string, title: string, format = 'mp3'): string {
  const libDir = getLibraryDir()
  const safeFormat = SAFE_FORMAT.test(format) ? format.toLowerCase() : 'mp3'
  const safeName = title.replace(/[^a-z0-9 _-]/gi, '').trim().replace(/\s+/g, '_') || sampleId
  const dest = path.join(libDir, `${safeName}.${safeFormat}`)
  if (!path.resolve(dest).startsWith(path.resolve(libDir) + path.sep)) {
    throw new Error('Library path traversal detected')
  }
  fs.copyFileSync(cachePath, dest)
  return dest
}

function validateHttpUrl(url: string): void {
  let u: URL
  try { u = new URL(url) } catch { throw new Error(`Invalid URL: ${url}`) }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error(`Blocked URL scheme: ${u.protocol}`)
  const host = u.hostname.toLowerCase()
  if (host === 'localhost' || host === '::1') throw new Error(`Blocked host: ${host}`)
  if (PRIVATE_IP.test(host) || METADATA_HOSTS.has(host)) throw new Error(`Blocked host: ${host}`)
}

function evictCacheIfNeeded(): void {
  const dir = getCacheDir()
  const files = fs.readdirSync(dir).map((name) => {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    return { path: full, size: stat.size, mtime: stat.mtimeMs }
  })

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0)
  if (totalBytes <= MAX_CACHE_BYTES) return

  files.sort((a, b) => a.mtime - b.mtime)
  let running = totalBytes
  for (const file of files) {
    if (running <= MAX_CACHE_BYTES * 0.8) break
    try {
      fs.unlinkSync(file.path)
      running -= file.size
    } catch {
      // skip locked files
    }
  }
}

function downloadFile(url: string, dest: string, headers?: Record<string, string>): Promise<void> {
  return new Promise((resolve, reject) => {
    const follow = (u: string, depth: number, reqHeaders: Record<string, string>): void => {
      if (depth > 5) { reject(new Error('Too many redirects')); return }
      try { validateHttpUrl(u) } catch (e) { reject(e); return }

      const proto = u.startsWith('https') ? https : http
      proto.get(u, { headers: { 'User-Agent': 'SamplerDesktop/1.0', ...reqHeaders } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          const nextUrl = res.headers.location
          // Strip auth/cookie headers on cross-domain redirects
          let nextHeaders = { ...reqHeaders }
          try {
            const currentHost = new URL(u).hostname
            const nextHost = new URL(nextUrl.startsWith('http') ? nextUrl : `https://${new URL(u).host}${nextUrl}`).hostname
            if (currentHost !== nextHost) {
              delete nextHeaders['Authorization']
              delete nextHeaders['Cookie']
            }
          } catch { /* keep headers if URL parsing fails */ }
          follow(nextUrl, depth + 1, nextHeaders)
          return
        }
        if (res.statusCode !== 200) {
          reject(new Error(`Download failed: ${res.statusCode} for ${u}`))
          return
        }
        let received = 0
        const tmp = dest + '.tmp'
        const file = fs.createWriteStream(tmp)
        res.on('data', (chunk: Buffer) => {
          received += chunk.length
          if (received > MAX_FILE_BYTES) {
            res.unpipe(file)
            file.close()
            try { fs.unlinkSync(tmp) } catch {}
            res.destroy()
            reject(new Error('Download too large'))
          }
        })
        res.pipe(file)
        file.on('finish', () => {
          file.close()
          fs.renameSync(tmp, dest)
          resolve()
        })
        file.on('error', (err) => {
          try { fs.unlinkSync(tmp) } catch {}
          reject(err)
        })
      }).on('error', reject)
    }

    follow(url, 0, headers ?? {})
  })
}
