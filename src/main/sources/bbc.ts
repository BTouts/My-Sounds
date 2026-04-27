import { SampleResult, SampleSource, SearchQuery } from './base'

const API_BASE = 'https://sound-effects-api.bbcrewind.co.uk'
const MEDIA_BASE = 'https://sound-effects-media.bbcrewind.co.uk'

export class BbcSource implements SampleSource {
  name = 'bbc' as const
  label = 'BBC Sound Effects'

  async search(query: SearchQuery): Promise<SampleResult[]> {
    const start = ((query.page ?? 1) - 1) * 20

    const res = await fetch(`${API_BASE}/api/sfx/search`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Origin: 'https://sound-effects.bbcrewind.co.uk'
      },
      body: JSON.stringify({ criteria: { query: query.text, limit: 20, start } })
    })
    if (!res.ok) throw new Error(`BBC error: ${res.status}`)
    const data = await res.json() as BbcResponse

    return (data.results ?? []).map((r) => ({
      id: `bbc-${r.id}`,
      title: r.description ?? r.id,
      source: 'bbc' as const,
      duration: r.duration ? r.duration / 1000 : 0,
      format: 'mp3',
      tags: [
        ...(r.tags ?? []),
        r.additionalMetadata?.originalCategory,
        r.additionalMetadata?.cdName
      ].filter((t): t is string => !!t),
      previewUrl: `${MEDIA_BASE}/mp3/${r.id}.mp3`,
      downloadUrl: `${MEDIA_BASE}/mp3/${r.id}.mp3`,
      pageUrl: `https://sound-effects.bbcrewind.co.uk/#${r.id}`,
      license: 'RemArc (personal/non-commercial use)',
      author: 'BBC'
    }))
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    return sample.downloadUrl ?? sample.previewUrl
  }
}

interface BbcResponse {
  total?: number
  results?: {
    id: string
    description?: string
    duration?: number
    tags?: string[]
    additionalMetadata?: {
      originalCategory?: string
      cdName?: string
    }
  }[]
}
