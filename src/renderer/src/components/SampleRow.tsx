import { useState } from 'react'
import type { SampleResult } from '../../../main/sources/base'

const SOURCE_COLORS: Record<string, string> = {
  freesound: 'bg-orange-500/20 text-orange-400',
  looperman: 'bg-blue-500/20 text-blue-400',
  archive: 'bg-purple-500/20 text-purple-400',
  loc: 'bg-green-500/20 text-green-400',
  bbc: 'bg-red-500/20 text-red-400',
  pixabay: 'bg-yellow-500/20 text-yellow-400'
}
const SOURCE_LABELS: Record<string, string> = {
  freesound: 'FS', looperman: 'LP', archive: 'IA',
  loc: 'LoC', bbc: 'BBC', pixabay: 'CC'
}

interface Props {
  sample: SampleResult & { isFavorite?: boolean }
  playingId: string | null
  onPlay: (sample: SampleResult) => void
  onStop: () => void
  onFavoriteToggle: (sample: SampleResult & { isFavorite?: boolean }) => void
  onSave: (sample: SampleResult) => Promise<void>
  inLibrary: boolean
}

function formatDuration(s: number): string {
  if (!s) return ''
  const m = Math.floor(s / 60)
  const sec = Math.floor(s % 60)
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export default function SampleRow({
  sample, playingId, onPlay, onStop, onFavoriteToggle, onSave, inLibrary
}: Props): JSX.Element {
  const [saving, setSaving] = useState(false)
  const [cachedPath, setCachedPath] = useState<string | null>(null)
  const [preparing, setPreparing] = useState(false)
  const isPlaying = playingId === sample.id

  const handleSave = async () => {
    if (inLibrary || saving) return
    setSaving(true)
    try { await onSave(sample) } finally { setSaving(false) }
  }

  // Pre-download to cache on mousedown so file is ready when drag starts
  const handleMouseDown = async () => {
    if (cachedPath) return
    setPreparing(true)
    try {
      const path = await window.api.downloadToCache(sample)
      setCachedPath(path)
    } catch { /* ignore */ }
    finally { setPreparing(false) }
  }

  const handleDragStart = (e: React.DragEvent) => {
    e.preventDefault()
    if (!cachedPath) return
    window.api.startDrag(cachedPath)
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 border-b border-[#1e1e1e] hover:bg-[#1a1a1a] transition-colors group">
      {/* Source badge */}
      <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex-shrink-0 ${SOURCE_COLORS[sample.source] ?? 'bg-gray-500/20 text-gray-400'}`}>
        {SOURCE_LABELS[sample.source] ?? sample.source}
      </span>

      {/* Play/stop */}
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

      {/* Title + tags */}
      <div className="flex-1 min-w-0">
        <div className="text-sm text-white truncate">{sample.title}</div>
        <div className="flex gap-1 mt-0.5 flex-wrap">
          {sample.tags.slice(0, 4).map((t) => (
            <span key={t} className="text-[10px] text-[#666] bg-[#1e1e1e] px-1 rounded">{t}</span>
          ))}
        </div>
      </div>

      {/* Duration */}
      {sample.duration > 0 && (
        <span className="text-[11px] text-[#555] flex-shrink-0 w-10 text-right">
          {formatDuration(sample.duration)}
        </span>
      )}

      {/* Actions */}
      <div className="flex gap-1 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
        {/* Drag to DAW */}
        <button
          draggable
          onMouseDown={handleMouseDown}
          onDragStart={handleDragStart}
          className={`w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] transition-colors cursor-grab active:cursor-grabbing ${
            preparing ? 'text-yellow-400' : cachedPath ? 'text-white' : 'text-[#666] hover:text-white'
          }`}
          title={cachedPath ? 'Drag into DAW' : 'Preparing…'}
        >
          {preparing ? (
            <svg viewBox="0 0 16 16" className="w-3 h-3 animate-spin stroke-current fill-none" strokeWidth="2">
              <circle cx="8" cy="8" r="5" strokeDasharray="14 10" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
              <circle cx="5" cy="4" r="1.2" /><circle cx="11" cy="4" r="1.2" />
              <circle cx="5" cy="8" r="1.2" /><circle cx="11" cy="8" r="1.2" />
              <circle cx="5" cy="12" r="1.2" /><circle cx="11" cy="12" r="1.2" />
            </svg>
          )}
        </button>

        {/* Favorite */}
        <button
          onClick={() => onFavoriteToggle(sample)}
          className={`w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] ${sample.isFavorite ? 'text-yellow-400' : 'text-[#666] hover:text-white'}`}
        >
          <svg viewBox="0 0 16 16" className={`w-3.5 h-3.5 ${sample.isFavorite ? 'fill-current' : 'stroke-current fill-none'}`} strokeWidth="1.5">
            <polygon points="8,1 10,6 15,6 11,9.5 12.5,14.5 8,11.5 3.5,14.5 5,9.5 1,6 6,6" />
          </svg>
        </button>

        {/* Save */}
        <button
          onClick={handleSave}
          disabled={inLibrary || saving}
          className={`w-6 h-6 flex items-center justify-center rounded hover:bg-[#2a2a2a] transition-colors ${
            inLibrary ? 'text-green-500 cursor-default' : 'text-[#666] hover:text-white disabled:opacity-40'
          }`}
          title={inLibrary ? 'Already in library' : 'Save to library'}
        >
          {saving ? (
            <svg viewBox="0 0 16 16" className="w-3 h-3 animate-spin stroke-current fill-none" strokeWidth="2">
              <circle cx="8" cy="8" r="5" strokeDasharray="14 10" />
            </svg>
          ) : inLibrary ? (
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
              <polyline points="2,8 6,12 14,4" stroke="currentColor" strokeWidth="2" fill="none" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 fill-current">
              <path d="M8 10.5 L4 6.5 h2.5 V2 h3 v4.5 H12 Z" />
              <rect x="2" y="12" width="12" height="2" rx="1" />
            </svg>
          )}
        </button>
      </div>
    </div>
  )
}

// Global window type augmentation
declare global {
  interface Window {
    api: {
      search: (q: import('../../../main/sources/base').SearchQuery) => Promise<(SampleResult & { isFavorite?: boolean })[]>
      getPreviewUrl: (s: SampleResult) => Promise<string>
      downloadToCache: (s: SampleResult) => Promise<string>
      saveToLibrary: (s: SampleResult) => Promise<string>
      getLibrary: () => Promise<import('../../../main/db').LibraryEntry[]>
      deleteFromLibrary: (id: string) => Promise<void>
      addFavorite: (s: SampleResult) => Promise<void>
      removeFavorite: (id: string) => Promise<void>
      getFavorites: () => Promise<import('../../../main/db').FavoriteEntry[]>
      getSettings: () => Promise<Record<string, unknown>>
      saveSettings: (s: object) => Promise<Record<string, unknown>>
      openLibraryFolder: () => Promise<void>
      openExternal: (url: string) => Promise<void>
      isInLibrary: (id: string) => Promise<boolean>
      startDrag: (filePath: string) => void
    }
  }
}
