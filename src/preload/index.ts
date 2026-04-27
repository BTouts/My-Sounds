import { contextBridge, ipcRenderer } from 'electron'
import type { SampleResult, SearchQuery } from '../main/sources/base'

contextBridge.exposeInMainWorld('api', {
  search: (query: SearchQuery) => ipcRenderer.invoke('search', query),
  getPreviewUrl: (sample: SampleResult) => ipcRenderer.invoke('get-preview-url', sample),
  downloadToCache: (sample: SampleResult) => ipcRenderer.invoke('download-to-cache', sample),
  saveToLibrary: (sample: SampleResult) => ipcRenderer.invoke('save-to-library', sample),
  getLibrary: () => ipcRenderer.invoke('get-library'),
  deleteFromLibrary: (id: string) => ipcRenderer.invoke('delete-from-library', id),
  addFavorite: (sample: SampleResult) => ipcRenderer.invoke('add-favorite', sample),
  removeFavorite: (id: string) => ipcRenderer.invoke('remove-favorite', id),
  getFavorites: () => ipcRenderer.invoke('get-favorites'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (s: object) => ipcRenderer.invoke('save-settings', s),
  openLibraryFolder: () => ipcRenderer.invoke('open-library-folder'),
  openExternal: (url: string) => ipcRenderer.invoke('open-external', url),
  isInLibrary: (id: string) => ipcRenderer.invoke('is-in-library', id),
  startDrag: (filePath: string) => ipcRenderer.send('start-drag', filePath)
})
