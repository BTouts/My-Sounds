import https from 'https'
import { SampleResult, SampleSource, SearchQuery } from './base'

// ccMixter sends 50+ Set-Cookie headers that overflow Node's default 16KB header limit.
// Using https.request with a raised maxHeaderSize keeps proper TLS cert validation.
const MAX_BODY_BYTES = 5 * 1024 * 1024

function fetchCcMixterRaw(path: string): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'ccmixter.org',
        path,
        method: 'GET',
        headers: { 'User-Agent': 'SamplerDesktop/1.0' },
        maxHeaderSize: 65536
      },
      (res) => {
        const chunks: Buffer[] = []
        let totalBytes = 0
        res.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length
          if (totalBytes > MAX_BODY_BYTES) {
            res.destroy(new Error('ccMixter response too large'))
            return
          }
          chunks.push(chunk)
        })
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8')
          try {
            resolve(JSON.parse(body))
          } catch {
            reject(new Error(`ccMixter parse error: ${body.slice(0, 120)}`))
          }
        })
        res.on('error', reject)
      }
    )
    req.setTimeout(10000, () => { req.destroy(); reject(new Error('ccMixter timeout')) })
    req.on('error', reject)
    req.end()
  })
}

export class CcMixterSource implements SampleSource {
  name = 'pixabay' as const
  label = 'ccMixter'

  async search(query: SearchQuery): Promise<SampleResult[]> {
    const offset = ((query.page ?? 1) - 1) * 20
    const path = `/api/query?f=json&search=${encodeURIComponent(query.text)}&limit=20&offset=${offset}`
    const data = await fetchCcMixterRaw(path) as CcMixterEntry[]
    if (!Array.isArray(data)) return []

    const results: SampleResult[] = []
    for (const entry of data) {
      const audioFiles = (entry.files ?? []).filter(
        (f) => /\.(mp3|wav|ogg)$/i.test(f.download_url ?? '')
      )
      if (!audioFiles.length) continue

      const tags = (entry.upload_tags ?? '')
        .split(',')
        .map((t) => t.trim())
        .filter((t) => t && !['audio', 'mp3', 'stereo', '44k', 'CBR', 'remix', 'ccplus'].includes(t) && !t.startsWith('bpm_'))
        .slice(0, 8)

      results.push({
        id: `pixabay-${entry.upload_id}`,
        title: entry.upload_name ?? `Track ${entry.upload_id}`,
        source: 'pixabay' as const,
        duration: 0,
        format: 'mp3',
        tags,
        previewUrl: audioFiles[0].download_url,
        downloadUrl: audioFiles[0].download_url,
        pageUrl: `https://ccmixter.org/files/${entry.user_name}/${entry.upload_id}`,
        license: entry.license_name ?? 'Creative Commons',
        author: entry.user_name,
        needsProxy: true
      })
    }
    return results
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    return sample.downloadUrl ?? sample.previewUrl
  }
}

interface CcMixterEntry {
  upload_id: number
  upload_name?: string
  upload_tags?: string
  user_name?: string
  license_name?: string
  files?: { download_url?: string }[]
}
