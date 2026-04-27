import { useState, useRef, useCallback, useEffect } from 'react'
import SearchView from './components/SearchView'
import LibraryView from './components/LibraryView'
import FavoritesView from './components/FavoritesView'
import SettingsView from './components/SettingsView'
import type { SampleResult } from '../../main/sources/base'

type Tab = 'search' | 'library' | 'favorites' | 'settings'

const PREVIEW_LIMIT_SEC = 15

export default function App(): JSX.Element {
  const [tab, setTab] = useState<Tab>('search')
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [libraryIds, setLibraryIds] = useState<Set<string>>(new Set())
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    window.api.getLibrary().then((entries) => {
      setLibraryIds(new Set(entries.map((e) => e.id)))
    })
  }, [])

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.src = ''
      audioRef.current = null
    }
    setPlayingId(null)
  }, [])

  const playAudio = useCallback(async (sample: SampleResult) => {
    stopAudio()

    let url = sample.previewUrl
    if (sample.needsProxy) {
      url = await window.api.getPreviewUrl(sample)
    }

    const audio = new Audio(url)

    audio.addEventListener('timeupdate', () => {
      if (audio.currentTime >= PREVIEW_LIMIT_SEC) {
        audio.pause()
        setPlayingId(null)
      }
    })
    audio.onended = () => setPlayingId(null)
    audio.onerror = () => setPlayingId(null)

    audio.play().catch(() => setPlayingId(null))
    audioRef.current = audio
    setPlayingId(sample.id)
  }, [stopAudio])

  const handleSave = useCallback(async (sample: SampleResult) => {
    await window.api.saveToLibrary(sample)
    setLibraryIds((prev) => new Set([...prev, sample.id]))
  }, [])

  return (
    <div className="flex flex-col h-screen bg-[#111]">
      {/* Titlebar drag region */}
      <div
        className="h-8 bg-[#0d0d0d] flex-shrink-0"
        style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      />

      {/* Tab bar */}
      <nav className="flex items-center gap-1 px-3 py-1.5 bg-[#0d0d0d] border-b border-[#222] flex-shrink-0">
        {(['search', 'library', 'favorites', 'settings'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
              tab === t
                ? 'bg-[#2a2a2a] text-white'
                : 'text-[#888] hover:text-white hover:bg-[#1e1e1e]'
            }`}
          >
            {t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
        {playingId && (
          <button
            onClick={stopAudio}
            className="ml-auto flex items-center gap-1.5 text-[11px] text-[#888] hover:text-white px-2 py-1 rounded hover:bg-[#1e1e1e]"
          >
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            Stop
          </button>
        )}
      </nav>

      {/* Content — SearchView stays mounted to preserve state */}
      <main className="flex-1 overflow-hidden relative">
        <div className={`absolute inset-0 ${tab === 'search' ? '' : 'hidden'}`}>
          <SearchView
            playingId={playingId}
            onPlay={playAudio}
            onStop={stopAudio}
            onSave={handleSave}
            libraryIds={libraryIds}
          />
        </div>
        {tab === 'library' && (
          <LibraryView playingId={playingId} onPlay={playAudio} onStop={stopAudio} />
        )}
        {tab === 'favorites' && (
          <FavoritesView
            playingId={playingId}
            onPlay={playAudio}
            onStop={stopAudio}
            onSave={handleSave}
            libraryIds={libraryIds}
          />
        )}
        {tab === 'settings' && <SettingsView />}
      </main>
    </div>
  )
}
