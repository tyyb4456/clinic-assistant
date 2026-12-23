import { useId, useRef, useState, type DragEvent } from 'react'
import { UploadIcon } from './icons'
import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_MB, checkFile } from './uploadRules'

interface Props {
  onFile: (file: File) => void
  disabled?: boolean
  /** Shorter text, for the Replace dialog. */
  compact?: boolean
}

/**
 * Drop one file or pick it with the button. A counter tracks dragenter/dragleave, because
 * those also fire when the pointer crosses child elements (which would make it flicker).
 */
export function UploadDropzone({ onFile, disabled = false, compact = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const depth = useRef(0)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const hintId = useId()

  function take(files: FileList | null) {
    if (disabled || !files?.length) return
    if (files.length > 1) {
      setError('Drop one file at a time.')
      return
    }
    const problem = checkFile(files[0])
    setError(problem)
    if (!problem) onFile(files[0])
  }

  function onDragEnter(e: DragEvent) {
    e.preventDefault()
    if (disabled) return
    depth.current += 1
    setDragging(true)
  }

  function onDragLeave(e: DragEvent) {
    e.preventDefault()
    depth.current = Math.max(0, depth.current - 1)
    if (depth.current === 0) setDragging(false)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    depth.current = 0
    setDragging(false)
    take(e.dataTransfer.files)
  }

  return (
    <div>
      <div
        onDragEnter={onDragEnter}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = disabled ? 'none' : 'copy'
        }}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed text-center transition-colors ${
          compact ? 'px-4 py-6' : 'px-6 py-10'
        } ${
          dragging
            ? 'border-chat-header bg-emerald-50'
            : 'border-gray-300 bg-clay-surface'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <span
          className={`flex size-10 items-center justify-center rounded-full ${dragging ? 'bg-clay-mint text-clay-deep' : 'bg-gray-100 text-gray-600'}`}
        >
          <UploadIcon />
        </span>
        <div className="text-sm text-gray-700">
          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            aria-describedby={hintId}
            className="min-h-11 font-semibold text-chat-header underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-chat-header disabled:cursor-not-allowed"
          >
            Choose a file
          </button>{' '}
          or drag it here
        </div>
        <p id={hintId} className="text-xs text-gray-500">
          {compact ? `PDF, Word or text, up to ${MAX_UPLOAD_MB} MB` : `PDF, Word (.docx) or text, up to ${MAX_UPLOAD_MB} MB. Fee lists, doctor timings, test preparation, policies.`}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS.join(',')}
          className="sr-only"
          tabIndex={-1}
          disabled={disabled}
          onChange={(e) => {
            take(e.target.files)
            e.target.value = '' // picking the same file again still fires onChange
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
