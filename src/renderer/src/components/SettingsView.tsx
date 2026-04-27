import { useState, useEffect } from 'react'

const SOURCE_INFO: Record<string, { label: string; needsKey: boolean; keyName?: string; placeholder?: string; description: string }> = {
  freesound: {
    label: 'Freesound',
    needsKey: true,
    keyName: 'freesoundKey',
    placeholder: 'Paste your Freesound API key',
    description: 'freesound.org → API → Apply for key'
  },
  pixabay: {
    label: 'ccMixter',
    needsKey: false,
    description: 'No key required · Creative Commons licensed stems & remixes'
  },
  looperman: { label: 'Looperman', needsKey: false, description: 'No key required' },
  archive: { label: 'Internet Archive', needsKey: false, description: 'No key required' },
  loc: { label: 'Library of Congress', needsKey: false, description: 'No key required' },
  bbc: { label: 'BBC Sound Effects', needsKey: false, description: 'No key required · Personal use only' }
}

export default function SettingsView(): JSX.Element {
  const [settings, setSettings] = useState<Record<string, unknown>>({})
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    window.api.getSettings().then(setSettings)
  }, [])

  const update = (key: string, value: unknown): void => {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }

  const handleSave = async (): Promise<void> => {
    await window.api.saveSettings(settings)
    setSaved(true)
    setTimeout(() => setSaved(false), 1500)
  }

  const enabledSources = (settings.enabledSources as string[]) ?? []

  const toggleSource = (src: string): void => {
    const next = enabledSources.includes(src)
      ? enabledSources.filter((s) => s !== src)
      : [...enabledSources, src]
    update('enabledSources', next)
  }

  return (
    <div className="flex flex-col h-full overflow-y-auto">
      <div className="p-6 max-w-xl space-y-8">

        {/* API Keys */}
        <section>
          <h2 className="text-xs font-semibold text-[#666] uppercase tracking-wider mb-4">API Keys</h2>
          <div className="space-y-4">
            {['freesound', 'pixabay'].map((src) => {
              const info = SOURCE_INFO[src]
              return (
                <div key={src}>
                  <label className="block text-sm text-white mb-1">{info.label}</label>
                  <p className="text-[11px] text-[#555] mb-2">{info.description}</p>
                  <input
                    type="password"
                    value={(settings[info.keyName!] as string) ?? ''}
                    onChange={(e) => update(info.keyName!, e.target.value)}
                    placeholder={info.placeholder}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded px-3 py-1.5 text-sm text-white placeholder-[#444] outline-none focus:border-[#444]"
                  />
                </div>
              )
            })}
          </div>
        </section>

        {/* Sources */}
        <section>
          <h2 className="text-xs font-semibold text-[#666] uppercase tracking-wider mb-4">Sources</h2>
          <div className="space-y-2">
            {Object.entries(SOURCE_INFO).map(([src, info]) => (
              <label key={src} className="flex items-center gap-3 cursor-pointer group">
                <div
                  onClick={() => toggleSource(src)}
                  className={`w-8 h-4 rounded-full transition-colors relative cursor-pointer ${
                    enabledSources.includes(src) ? 'bg-[#4a4a4a]' : 'bg-[#222]'
                  }`}
                >
                  <div
                    className={`absolute top-0.5 w-3 h-3 bg-white rounded-full transition-transform ${
                      enabledSources.includes(src) ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </div>
                <div>
                  <span className="text-sm text-white">{info.label}</span>
                  {!info.needsKey && (
                    <span className="ml-2 text-[10px] text-[#555]">no key needed</span>
                  )}
                </div>
              </label>
            ))}
          </div>
        </section>

        {/* Cache */}
        <section>
          <h2 className="text-xs font-semibold text-[#666] uppercase tracking-wider mb-4">Cache</h2>
          <label className="block text-sm text-white mb-2">
            Max cache size: {settings.cacheSizeMb ?? 500} MB
          </label>
          <input
            type="range"
            min={100}
            max={2000}
            step={100}
            value={(settings.cacheSizeMb as number) ?? 500}
            onChange={(e) => update('cacheSizeMb', parseInt(e.target.value))}
            className="w-full accent-white"
          />
          <p className="text-[11px] text-[#555] mt-1">
            Temp files for drag-and-drop. Oldest files are removed automatically when the limit is hit.
          </p>
        </section>

        {/* Library */}
        <section>
          <h2 className="text-xs font-semibold text-[#666] uppercase tracking-wider mb-3">Library Folder</h2>
          <p className="text-[11px] text-[#555] mb-3">
            Saved samples go to ~/Music/Sampler/ — add this folder to FL Studio's browser under Options → File Settings.
          </p>
          <button
            onClick={() => window.api.openLibraryFolder()}
            className="px-3 py-1.5 bg-[#1a1a1a] hover:bg-[#2a2a2a] border border-[#2a2a2a] rounded text-sm text-[#888] hover:text-white transition-colors"
          >
            Open in Finder
          </button>
        </section>

        {/* Save */}
        <button
          onClick={handleSave}
          className="px-6 py-2 bg-white text-black rounded text-sm font-medium hover:bg-[#ddd] transition-colors"
        >
          {saved ? 'Saved ✓' : 'Save Settings'}
        </button>
      </div>
    </div>
  )
}
