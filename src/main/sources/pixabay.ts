import { SampleResult, SampleSource, SearchQuery } from './base'

export class PixabaySource implements SampleSource {
  name = 'pixabay' as const
  label = 'Pixabay'

  constructor(private apiKey: string) {}

  async search(query: SearchQuery): Promise<SampleResult[]> {
    if (!this.apiKey) return []

    const params = new URLSearchParams({
      key: this.apiKey,
      q: query.text,
      per_page: '20',
      page: String(query.page ?? 1)
    })

    const res = await fetch(`https://pixabay.com/api/sounds/?${params}`)
    if (!res.ok) throw new Error(`Pixabay error: ${res.status}`)
    const data = await res.json() as PixabayResponse

    return data.hits.map((r) => ({
      id: `pixabay-${r.id}`,
      title: r.tags.split(',')[0]?.trim() ?? `Sound ${r.id}`,
      source: 'pixabay' as const,
      duration: r.duration,
      format: 'mp3',
      tags: r.tags.split(',').map((t) => t.trim()).slice(0, 8),
      previewUrl: r.audio,
      downloadUrl: r.audio,
      pageUrl: r.pageURL,
      license: 'Pixabay License (royalty-free)',
      author: r.user
    }))
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    return sample.downloadUrl ?? sample.previewUrl
  }
}

interface PixabayResponse {
  hits: {
    id: number
    tags: string
    duration: number
    audio: string
    pageURL: string
    user: string
  }[]
}
