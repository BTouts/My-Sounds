import { useState, useEffect } from 'react'
import type { FavoriteEntry } from '../../../main/db'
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
  onSave: (sample: SampleResult) => Promise<void>
  libraryIds: Set<string>
}

export default function FavoritesView({ playingId, onPlay, onStop, onSave, libraryIds }: Props): JSX.Element {
  const [entries, setEntries] = useState<FavoriteEntry[]>([])

  useEffect(() => {
    window.api.getFavorites().then(setEntries)
  }, [])

  const handleRemove = async (id: string) => {
    await window.api.removeFavorite(id)
    setEntries((prev) => prev.filter((e) => e.id !== id))
  }

  const toSample = (entry: FavoriteEntry): SampleResult => ({
    id: entry.id,
    title: entry.title,
    source: entry.source as SampleResult['source'],
    duration: entry.duration,
    format: entry.format,
    tags: JSON.parse(entry.tags || '[]'),
    previewUrl: entry.preview_url,
    downloadUrl: entry.download_url ?? undefined,
    pageUrl: entry.page_url,
    license: entry.license,
    author: entry.author,
    needsProxy: entry.source === 'looperman' || entry.source === 'pixabay'
  })

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-[#1e1e1e] flex-shrink-0">
        <span className="text-[11px] text-[#444]">{entries.length} favorites</span>
      </div>
      <div className="flex-1 overflow-y-auto">
        {entries.length === 0 && (
          <div className="p-8 text-center text-[#444] text-sm">
            Star samples in search to save them here — no files downloaded
          </div>
        )}
        {entries.map((entry) => {
          const sample = toSample(entry)
          const isPlaying = playingId === entry.id
          const inLibrary = libraryIds.has(entry.id)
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
                <div className="text-[10px] text-[#555]">{entry.source}</div>
              </div>
              <span className="text-[11px] text-[#555] flex-shrink-0">{formatDuration(entry.duration)}</span>

              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  onClick={() => !inLibrary && onSave(sample)}
                  disabled={inLibrary}
                  className={`w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] ${inLibrary ? 'text-green-500 cursor-default' : 'text-[#555] hover:text-white'}`}
                  title={inLibrary ? 'Already in library' : 'Save to library'}
                >
                  {inLibrary ? (
                    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="2">
                      <polyline points="2,8 6,12 14,4" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
                      <path d="M8 10.5 L4 6.5 h2.5 V2 h3 v4.5 H12 Z" />
                      <rect x="2" y="12" width="12" height="2" rx="1" />
                    </svg>
                  )}
                </button>
                <button
                  onClick={() => handleRemove(entry.id)}
                  className="w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] text-yellow-400 hover:text-[#888]"
                  title="Remove from favorites"
                >
                  <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
                    <polygon points="8,1 10,6 15,6 11,9.5 12.5,14.5 8,11.5 3.5,14.5 5,9.5 1,6 6,6" />
                  </svg>
                </button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
