import Database from 'better-sqlite3'
import path from 'path'
import { app } from 'electron'
import type { SampleResult } from '../sources/base'

let db: Database.Database

export function getDb(): Database.Database {
  if (!db) {
    const dbPath = path.join(app.getPath('userData'), 'sampler.db')
    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    migrate(db)
  }
  return db
}

function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS library (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      duration REAL,
      format TEXT,
      tags TEXT,
      local_path TEXT NOT NULL,
      page_url TEXT,
      license TEXT,
      author TEXT,
      bpm INTEGER,
      saved_at INTEGER DEFAULT (unixepoch())
    );

    CREATE TABLE IF NOT EXISTS favorites (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      duration REAL,
      format TEXT,
      tags TEXT,
      preview_url TEXT NOT NULL,
      download_url TEXT,
      page_url TEXT,
      license TEXT,
      author TEXT,
      bpm INTEGER,
      added_at INTEGER DEFAULT (unixepoch())
    );
  `)
}

export function saveToLibrary(sample: SampleResult, localPath: string): void {
  const db = getDb()
  db.prepare(`
    INSERT OR REPLACE INTO library
      (id, title, source, duration, format, tags, local_path, page_url, license, author, bpm)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    sample.id, sample.title, sample.source,
    sample.duration, sample.format,
    JSON.stringify(sample.tags),
    localPath, sample.pageUrl, sample.license,
    sample.author ?? null, sample.bpm ?? null
  )
}

export function getLibrary(): LibraryEntry[] {
  const db = getDb()
  return db.prepare('SELECT * FROM library ORDER BY saved_at DESC').all() as LibraryEntry[]
}

export function deleteFromLibrary(id: string): void {
  getDb().prepare('DELETE FROM library WHERE id = ?').run(id)
}

export function addFavorite(sample: SampleResult): void {
  const db = getDb()
  db.prepare(`
    INSERT OR REPLACE INTO favorites
      (id, title, source, duration, format, tags, preview_url, download_url, page_url, license, author, bpm)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    sample.id, sample.title, sample.source,
    sample.duration, sample.format,
    JSON.stringify(sample.tags),
    sample.previewUrl, sample.downloadUrl ?? null,
    sample.pageUrl, sample.license,
    sample.author ?? null, sample.bpm ?? null
  )
}

export function removeFavorite(id: string): void {
  getDb().prepare('DELETE FROM favorites WHERE id = ?').run(id)
}

export function getFavorites(): FavoriteEntry[] {
  const db = getDb()
  return db.prepare('SELECT * FROM favorites ORDER BY added_at DESC').all() as FavoriteEntry[]
}

export function isFavorite(id: string): boolean {
  const db = getDb()
  const row = db.prepare('SELECT 1 FROM favorites WHERE id = ?').get(id)
  return !!row
}

export interface LibraryEntry {
  id: string
  title: string
  source: string
  duration: number
  format: string
  tags: string
  local_path: string
  page_url: string
  license: string
  author: string
  bpm: number | null
  saved_at: number
}

export interface FavoriteEntry {
  id: string
  title: string
  source: string
  duration: number
  format: string
  tags: string
  preview_url: string
  download_url: string | null
  page_url: string
  license: string
  author: string
  bpm: number | null
  added_at: number
}
