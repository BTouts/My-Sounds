import { SampleResult, SampleSource, SearchQuery } from './base'

export class LocSource implements SampleSource {
  name = 'loc' as const
  label = 'Library of Congress'

  async search(query: SearchQuery): Promise<SampleResult[]> {
    const params = new URLSearchParams({
      q: query.text,
      fo: 'json',
      c: '20',
      sp: String(query.page ?? 1)
    })

    const res = await fetch(`https://www.loc.gov/audio/?${params}`, {
      headers: { Accept: 'application/json' }
    })
    if (!res.ok) throw new Error(`LoC error: ${res.status}`)
    const data = await res.json() as LocResponse

    const results: SampleResult[] = []
    for (const item of data.results ?? []) {
      // Audio URL lives at resources[n].audio (not resources[n].url)
      const audioResource = item.resources?.find((r) => r.audio)
      if (!audioResource?.audio) continue

      results.push({
        id: `loc-${encodeURIComponent(item.url ?? item.title ?? Math.random().toString())}`,
        title: item.title ?? 'Untitled',
        source: 'loc' as const,
        duration: 0,
        tags: item.subject?.slice(0, 8) ?? [],
        previewUrl: audioResource.audio,
        downloadUrl: audioResource.audio,
        pageUrl: item.url ?? 'https://www.loc.gov/audio/',
        license: 'Public Domain',
        author: Array.isArray(item.contributor) ? item.contributor[0] : item.contributor
      })
    }
    return results
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    return sample.downloadUrl ?? sample.previewUrl
  }
}

interface LocResponse {
  results?: {
    url?: string
    title?: string
    subject?: string[]
    contributor?: string | string[]
    resources?: { audio?: string; url?: string }[]
  }[]
}
