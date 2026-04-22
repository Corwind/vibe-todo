import { useState, useEffect, useRef } from 'react'
import { Settings, Download, Upload } from 'lucide-react'
import { Button } from '../common/Button'
import { ThemePicker } from './ThemePicker'
import { exportToJson, importFromJson } from '../../lib/exportImport'

export function SettingsMenu() {
  const [open, setOpen] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importing, setImporting] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [open])

  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [open])

  const handleImportClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    try {
      const result = await importFromJson(file)
      if (!result.success && result.error) {
        alert(result.error)
      }
    } finally {
      setImporting(false)
      e.target.value = ''
      setOpen(false)
    }
  }

  const handleExport = async () => {
    setExporting(true)
    try {
      await exportToJson()
    } finally {
      setExporting(false)
      setOpen(false)
    }
  }

  return (
    <div ref={menuRef} className="relative">
      <Button variant="ghost" onClick={() => setOpen(!open)} title="Settings">
        <Settings size={16} />
      </Button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-56 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] shadow-lg">
          <div className="px-3 py-2">
            <p className="text-xs font-medium text-[var(--color-text-muted)] mb-2">Theme</p>
            <ThemePicker />
          </div>
          <div className="border-t border-[var(--color-border)]" />
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Download size={14} />
            {exporting ? 'Exporting…' : 'Export as JSON'}
          </button>
          <button
            type="button"
            onClick={handleImportClick}
            disabled={importing}
            className="flex w-full items-center gap-2 px-3 py-2 text-sm text-[var(--color-text)] hover:bg-[var(--color-bg-tertiary)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Upload size={14} />
            {importing ? 'Importing…' : 'Import from JSON'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      )}
    </div>
  )
}
