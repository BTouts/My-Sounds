import { useState, useCallback, useEffect, useRef } from 'react'
import SampleRow from './SampleRow'
import type { SampleResult } from '../../../main/sources/base'

const ALL_SOURCES = ['freesound', 'looperman', 'archive', 'loc', 'bbc', 'pixabay'] as const
const SOURCE_FULL_LABELS: Record<string, string> = {
  freesound: 'Freesound',
  looperman: 'Looperman',
  archive: 'Internet Archive',
  loc: 'Library of Congress',
  bbc: 'BBC SFX',
  pixabay: 'ccMixter'
}

const DISCOVERY_TERMS = [
  'drums', 'ambient', 'piano', 'rain', 'vinyl crackle', 'bass',
  'synth', 'guitar', 'crowd', 'nature', 'percussion', 'wind', 'fire', 'space'
]

interface Props {
  playingId: string | null
  onPlay: (sample: SampleResult) => void
  onStop: () => void
  onSave: (sample: SampleResult) => Promise<void>
  libraryIds: Set<string>
}

export default function SearchView({ playingId, onPlay, onStop, onSave, libraryIds }: Props): JSX.Element {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<(SampleResult & { isFavorite?: boolean })[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enabledSources, setEnabledSources] = useState<string[]>([...ALL_SOURCES])
  const [isDiscovery, setIsDiscovery] = useState(false)
  const discoveryTerm = useRef(DISCOVERY_TERMS[Math.floor(Math.random() * DISCOVERY_TERMS.length)])

  const runSearch = useCallback(async (q: string, discovery = false) => {
    setLoading(true)
    setError(null)
    setIsDiscovery(discovery)
    try {
      const res = await window.api.search({ text: q })
      setResults(res)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    runSearch(discoveryTerm.current, true)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = () => {
    if (!query.trim()) return
    onStop()
    runSearch(query, false)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch()
  }

  const handleFavoriteToggle = async (sample: SampleResult & { isFavorite?: boolean }) => {
    if (sample.isFavorite) {
      await window.api.removeFavorite(sample.id)
    } else {
      await window.api.addFavorite(sample)
    }
    setResults((prev) =>
      prev.map((r) => r.id === sample.id ? { ...r, isFavorite: !r.isFavorite } : r)
    )
  }

  const toggleSource = (src: string) => {
    setEnabledSources((prev) =>
      prev.includes(src) ? prev.filter((s) => s !== src) : [...prev, src]
    )
  }

  const filteredResults = results.filter((r) => enabledSources.includes(r.source))

  return (
    <div className="flex flex-col h-full">
      {/* Search bar */}
      <div className="p-3 border-b border-[#1e1e1e] flex gap-2 flex-shrink-0">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Search samples… (Enter to search)"
          className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded px-3 py-1.5 text-sm text-white placeholder-[#555] outline-none focus:border-[#444]"
        />
        <button
          onClick={handleSearch}
          disabled={loading}
          className="px-4 py-1.5 bg-[#2a2a2a] hover:bg-[#333] rounded text-sm text-white disabled:opacity-50 transition-colors"
        >
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>

      {/* Source toggles */}
      <div className="flex gap-1.5 px-3 py-2 border-b border-[#1e1e1e] flex-wrap flex-shrink-0">
        {ALL_SOURCES.map((src) => (
          <button
            key={src}
            onClick={() => toggleSource(src)}
            className={`text-[11px] px-2 py-0.5 rounded transition-colors ${
              enabledSources.includes(src)
                ? 'bg-[#2a2a2a] text-white'
                : 'bg-transparent text-[#444] hover:text-[#888]'
            }`}
          >
            {SOURCE_FULL_LABELS[src]}
          </button>
        ))}
        <span className="ml-auto text-[11px] text-[#444]">
          {isDiscovery && !loading && (
            <span className="text-[#555] mr-2">✦ Discover</span>
          )}
          {filteredResults.length} results
        </span>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto">
        {error && <div className="p-4 text-red-400 text-sm">{error}</div>}
        {!loading && filteredResults.length === 0 && !error && (
          <div className="p-8 text-center text-[#444] text-sm">No results</div>
        )}
        {filteredResults.map((sample) => (
          <SampleRow
            key={sample.id}
            sample={sample}
            playingId={playingId}
            onPlay={onPlay}
            onStop={onStop}
            onFavoriteToggle={handleFavoriteToggle}
            onSave={onSave}
            inLibrary={libraryIds.has(sample.id)}
          />
        ))}
      </div>
    </div>
  )
}
