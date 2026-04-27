export interface SampleResult {
  id: string
  title: string
  source: SourceName
  duration: number       // seconds
  fileSize?: number      // bytes
  format?: string        // mp3, wav, ogg, etc.
  tags: string[]
  previewUrl: string     // streaming URL
  downloadUrl?: string   // direct download URL (may require fetch in main)
  pageUrl: string        // link back to source page
  license: string
  author?: string
  bpm?: number
  sampleRate?: number
  needsProxy?: boolean   // true when renderer cannot fetch previewUrl directly (cookies, SSL)
}

export type SourceName =
  | 'freesound'
  | 'looperman'
  | 'archive'
  | 'loc'
  | 'bbc'
  | 'pixabay'

export interface SearchQuery {
  text: string
  minDuration?: number
  maxDuration?: number
  tags?: string[]
  page?: number
}

export interface SampleSource {
  name: SourceName
  label: string
  search(query: SearchQuery): Promise<SampleResult[]>
  getDownloadUrl(sample: SampleResult): Promise<string>
}
