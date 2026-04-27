import { useState, useEffect } from 'react'
import type { LibraryEntry } from '../../../main/db'
import type { SampleResult } from '../../../main/sources/base'

function formatDuration(s: number): string {
  if (!s) return ''
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

interface Props {
  playingId: string | null
  onPlay: (sample: SampleResult) => void
  onStop: () => void
}

export default function LibraryView({ playingId, onPlay, onStop }: Props): JSX.Element {
  const [entries, setEntries] = useState<LibraryEntry[]>([])
  const [filter, setFilter] = useState('')

  useEffect(() => {
    window.api.getLibrary().then(setEntries)
  }, [])

  const handleDelete = async (id: string) => {
    await window.api.deleteFromLibrary(id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  const toSample = (entry: LibraryEntry): SampleResult => {
    // Encode the path so special characters don't break the localfile:// URL
    const encodedPath = entry.local_path.split('/').map(encodeURIComponent).join('/')
    return {
      id: entry.id,
      title: entry.title,
      source: entry.source as SampleResult['source'],
      duration: entry.duration,
      format: entry.format,
      tags: JSON.parse(entry.tags || '[]'),
      previewUrl: `localfile://${encodedPath}`,
      downloadUrl: `localfile://${encodedPath}`,
      pageUrl: entry.page_url,
      license: entry.license,
      author: entry.author
    }
  }

  const filtered = entries.filter(
    (e) =>
      e.title.toLowerCase().includes(filter.toLowerCase()) ||
      e.source.toLowerCase().includes(filter.toLowerCase())
  )

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-[#1e1e1e] flex gap-2 items-center flex-shrink-0">
        <input
          type="text"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filter library…"
          className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded px-3 py-1.5 text-sm text-white placeholder-[#555] outline-none focus:border-[#444]"
        />
        <button
          onClick={() => window.api.openLibraryFolder()}
          className="px-3 py-1.5 bg-[#1a1a1a] hover:bg-[#2a2a2a] border border-[#2a2a2a] rounded text-sm text-[#888] hover:text-white transition-colors"
        >
          Open Folder
        </button>
        <span className="text-[11px] text-[#444]">{filtered.length} saved</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="p-8 text-center text-[#444] text-sm">
            {entries.length === 0 ? 'No saved samples yet' : 'No matches'}
          </div>
        )}
        {filtered.map((entry) => {
          const sample = toSample(entry)
          const isPlaying = playingId === entry.id
          return (
            <div
              key={entry.id}
              className="flex items-center gap-2 px-3 py-2 border-b border-[#1e1e1e] hover:bg-[#1a1a1a] group"
            >
              <button
                onClick={() => isPlaying ? onStop() : onPlay(sample)}
                className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] flex-shrink-0 text-[#aaa] hover:text-white"
              >
                {isPlaying ? (
                  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
                    <rect x="3" y="3" width="4" height="10" /><rect x="9" y="3" width="4" height="10" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
                    <polygon points="4,2 14,8 4,14" />
                  </svg>
                )}
              </button>
              <div className="flex-1 min-w-0">
                <div className="text-sm text-white truncate">{entry.title}</div>
                <div className="text-[10px] text-[#555]">{entry.source} · {entry.format}</div>
              </div>
              <span className="text-[11px] text-[#555] flex-shrink-0">{formatDuration(entry.duration)}</span>
              <button
                onClick={() => handleDelete(entry.id)}
                className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] text-[#555] hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
              >
                <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 stroke-current fill-none" strokeWidth="1.5">
                  <path d="M6 2h4l1 2H5zm-3 3h10l-1 9H4zm4 2v5m2-5v5" />
                </svg>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
