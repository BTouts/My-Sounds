import { SampleResult, SampleSource, SearchQuery } from './base'

const AUDIO_EXTENSIONS = /\.(mp3|wav|ogg|flac|aiff|aac|m4a)$/i

export class ArchiveSource implements SampleSource {
  name = 'archive' as const
  label = 'Internet Archive'

  async search(query: SearchQuery): Promise<SampleResult[]> {
    const params = new URLSearchParams({
      q: `${query.text} AND mediatype:audio`,
      fl: 'identifier,title,creator,subject',
      rows: '15',
      page: String(query.page ?? 1),
      output: 'json',
      'sort[]': 'downloads desc'
    })

    const res = await fetch(`https://archive.org/advancedsearch.php?${params}`)
    if (!res.ok) throw new Error(`Archive.org error: ${res.status}`)
    const data = await res.json() as ArchiveSearchResponse

    const results: SampleResult[] = []

    // Fetch file listings in parallel (cap at 8 to avoid hammering)
    const docs = data.response.docs.slice(0, 8)
    const settled = await Promise.allSettled(
      docs.map((doc) => this.fetchBestAudioFile(doc))
    )

    for (const r of settled) {
      if (r.status === 'fulfilled' && r.value) results.push(r.value)
    }

    return results
  }

  private async fetchBestAudioFile(doc: ArchiveDoc): Promise<SampleResult | null> {
    const fileRes = await fetch(`https://archive.org/metadata/${doc.identifier}/files`)
    if (!fileRes.ok) return null
    const fileData = await fileRes.json() as { result?: ArchiveFile[] }
    const files = fileData.result ?? []

    // Prefer original sources; match by file extension
    const audioFile =
      files.find((f) => f.source === 'original' && AUDIO_EXTENSIONS.test(f.name)) ??
      files.find((f) => AUDIO_EXTENSIONS.test(f.name))

    if (!audioFile) return null

    // For preview, prefer an mp3 derivative if available, else the found file
    const previewFile =
      files.find((f) => f.name.endsWith('.mp3') && AUDIO_EXTENSIONS.test(f.name)) ??
      audioFile

    const ext = (audioFile.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? 'mp3').toLowerCase()

    const tags: string[] = []
    if (doc.subject) {
      const subjects = Array.isArray(doc.subject) ? doc.subject : [doc.subject]
      tags.push(...subjects.slice(0, 6))
    }

    return {
      id: `archive-${doc.identifier}`,
      title: doc.title ?? doc.identifier,
      source: 'archive' as const,
      duration: audioFile.length ? parseFloat(audioFile.length) : 0,
      fileSize: audioFile.size ? parseInt(audioFile.size) : undefined,
      format: ext,
      tags,
      previewUrl: `https://archive.org/download/${doc.identifier}/${encodeURIComponent(previewFile.name)}`,
      downloadUrl: `https://archive.org/download/${doc.identifier}/${encodeURIComponent(audioFile.name)}`,
      pageUrl: `https://archive.org/details/${doc.identifier}`,
      license: 'Public Domain / Creative Commons',
      author: Array.isArray(doc.creator) ? doc.creator[0] : doc.creator
    }
  }

  async getDownloadUrl(sample: SampleResult): Promise<string> {
    return sample.downloadUrl ?? sample.previewUrl
  }
}

interface ArchiveSearchResponse {
  response: { docs: ArchiveDoc[] }
}

interface ArchiveDoc {
  identifier: string
  title?: string
  creator?: string | string[]
  subject?: string | string[]
}

interface ArchiveFile {
  name: string
  source?: string
  format?: string
  size?: string
  length?: string
}
