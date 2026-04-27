import { SampleResult, SampleSource, SearchQuery } from './base'

export class FreesoundSource implements SampleSource {
  name = 'freesound' as const
  label = 'Freesound'

  constructor(private apiKey: string) {}

  async search(query: SearchQuery): Promise<SampleResult[]> {
    if (!this.apiKey) return []

    const params = new URLSearchParams({
      query: query.text,
      fields: 'id,name,duration,filesize,type,tags,previews,license,username,samplerate,pack',
      page_size: '20',
      page: String(query.page ?? 1)
    })

    if (query.minDuration) params.set('filter', `duration:[${query.minDuration} TO *]`)
    if (query.maxDuration) {
      const existing = params.get('filter') ?? ''
      params.set('filter', existing ? `${existing} duration:[* TO ${query.maxDuration}]` : `duration:[* TO ${query.maxDuration}]`)
    }

    const res = await fetch(`https://freesound.org/apiv2/search/text/?${params}`, {
      headers: { 'Authorization': `Token ${this.apiKey}` }
    })
    if (!res.ok) throw new Error(`Freesound error: ${res.status}`)
    const data = await res.json() as FreesoundResponse

    return data.results.map((r) => ({
      id: `freesound-${r.id}`,
      title: r.name,
      source: 'freesound' as const,
      duration: r.duration,
      fileSize: r.filesize,
      format: r.type,
      tags: r.tags.slice(0, 8),
      previewUrl: r.previews['preview-hq-mp3'] ?? r.previews['preview-lq-mp3'],
      downloadUrl: `https://freesound.org/apiv2/sounds/${r.id}/download/`,
      pageUrl: `https://freesound.org/s/${r.id}/`,
      license: r.license,
      author: r.username,
      sampleRate: r.samplerate
    }))
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    const id = sample.id.replace('freesound-', '')
    const res = await fetch(`https://freesound.org/apiv2/sounds/${id}/?fields=download`, {
      headers: { 'Authorization': `Token ${this.apiKey}` }
    })
    if (!res.ok) throw new Error(`Freesound download url error: ${res.status}`)
    const data = await res.json() as { download: string }
    return data.download
  }

  getAuthHeaders(): Record<string, string> {
    return this.apiKey ? { 'Authorization': `Token ${this.apiKey}` } : {}
  }
}

interface FreesoundResponse {
  results: {
    id: number
    name: string
    duration: number
    filesize: number
    type: string
    tags: string[]
    previews: Record<string, string>
    license: string
    username: string
    samplerate: number
  }[]
}
