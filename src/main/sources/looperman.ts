import { SampleResult, SampleSource, SearchQuery } from './base'

// In-memory cookie jar for looperman.com — their session cookie is required
// for both HTML scraping AND mp3 downloads.
let cookieJar = ''

function isLoopermanHost(url: string): boolean {
  try {
    const { hostname } = new URL(url)
    return hostname === 'looperman.com' || hostname.endsWith('.looperman.com')
  } catch {
    return false
  }
}

async function loopermanFetch(url: string): Promise<string> {
  if (!isLoopermanHost(url)) throw new Error(`loopermanFetch: blocked off-domain URL ${url}`)

  const headers: Record<string, string> = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  }
  if (cookieJar) headers['Cookie'] = cookieJar

  const res = await fetch(url, { headers, redirect: 'manual' })

  // Capture any Set-Cookie headers
  const setCookie = res.headers.getSetCookie?.() ?? []
  if (setCookie.length) {
    const cookies = setCookie.map((c) => c.split(';')[0])
    const existing = new Map(cookieJar.split('; ').filter(Boolean).map((c) => c.split('=')))
    cookies.forEach((c) => {
      const [k, v] = c.split('=')
      if (k) existing.set(k.trim(), v ?? '')
    })
    cookieJar = [...existing.entries()].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  // Follow 301/302 manually so we keep cookies, but stay on looperman.com
  if ((res.status === 301 || res.status === 302) && res.headers.get('location')) {
    const loc = res.headers.get('location')!
    const next = loc.startsWith('http') ? loc : `https://www.looperman.com${loc}`
    if (!isLoopermanHost(next)) throw new Error(`loopermanFetch: redirect blocked to ${next}`)
    return loopermanFetch(next)
  }

  return res.text()
}

export class LoopermanSource implements SampleSource {
  name = 'looperman' as const
  label = 'Looperman'

  async search(query: SearchQuery): Promise<SampleResult[]> {
    const page = query.page ?? 1
    const url = `https://www.looperman.com/loops?search=${encodeURIComponent(query.text)}&page=${page}`
    const html = await loopermanFetch(url)
    return this.parseResults(html)
  }

  private parseResults(html: string): SampleResult[] {
    const results: SampleResult[] = []
    const blocks = html.split('class="player-wrapper"')
    blocks.shift()

    for (const block of blocks) {
      if (results.length >= 20) break

      const mp3Match = block.match(/data-mp3="([^"]+)"/)
      if (!mp3Match) continue
      const mp3Url = mp3Match[1]

      // Only accept audio from looperman.com domains
      if (!isLoopermanHost(mp3Url)) continue

      const detailMatch = block.match(/href="https:\/\/www\.looperman\.com\/loops\/detail\/(\d+)\/([^"]+)"/)
      if (!detailMatch) continue
      const id = detailMatch[1]
      const slug = detailMatch[2]

      const titleMatch = block.match(/class="player-title[^"]*"[^>]*>([^<]+)</)
      const title = titleMatch ? titleMatch[1].trim() : slug.replace(/-/g, ' ')

      const bpmMatch = slug.match(/[^\d](\d{2,3})bpm/)
      const bpm = bpmMatch ? parseInt(bpmMatch[1]) : undefined

      const authorMatch = block.match(/class="[^"]*getuser[^"]*"[^>]*>[\s\S]*?<a href="[^"]*">([^<]+)</)
      const author = authorMatch ? authorMatch[1].trim() : undefined

      const catMatch = block.match(/Category\s*:\s*([^"<]+)/)
      const keyMatch = block.match(/key of ([A-G][b#]?(?:m|maj|min)?)/)
      const tags: string[] = []
      if (catMatch) tags.push(catMatch[1].trim().replace(/&amp;/g, '&'))
      if (keyMatch) tags.push(`Key: ${keyMatch[1]}`)
      if (bpm) tags.push(`${bpm} BPM`)

      results.push({
        id: `looperman-${id}`,
        title,
        source: 'looperman' as const,
        duration: 0,
        format: 'mp3',
        tags,
        previewUrl: mp3Url,
        downloadUrl: mp3Url,
        pageUrl: `https://www.looperman.com/loops/detail/${id}`,
        license: 'Free to use in music productions',
        author,
        bpm,
        needsProxy: true   // mp3 URLs require looperman session cookies
      })
    }

    return results
  }

  // Called from the downloader — reuses the same cookie jar, domain-restricted
  async fetchBuffer(url: string): Promise<Buffer> {
    if (!isLoopermanHost(url)) throw new Error(`fetchBuffer: blocked off-domain URL ${url}`)

    const headers: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': 'https://www.looperman.com/'
    }
    if (cookieJar) headers['Cookie'] = cookieJar

    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`Looperman mp3 ${res.status}: ${url}`)
    return Buffer.from(await res.arrayBuffer())
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    return sample.downloadUrl ?? sample.previewUrl
  }
}
