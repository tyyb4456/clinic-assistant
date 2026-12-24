import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

export const MAX_SECONDS = 60
const MIN_MS = 500 // shorter is a slip of the finger, not a question
const TRANSCRIBE_TIMEOUT_MS = 60_000
const BITS_PER_SECOND = 32_000 // plenty for speech, and quick to upload on a weak connection

/** WebM/Opus where the browser has it; MP4 for Safari. */
const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4']

export type VoiceState = 'idle' | 'starting' | 'recording' | 'transcribing'
export type VoiceError = 'blocked' | 'no_speech' | 'failed' | 'busy'

function pickFormat(): string | undefined {
  // No mediaDevices on a plain http:// page (other than localhost) or in some in-app browsers
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return undefined
  return FORMATS.find((format) => MediaRecorder.isTypeSupported(format))
}

/**
 * One voice note at a time: record, then transcribe. The text goes to `onText`; nothing is
 * ever sent to the chat from here. The recording lives only in memory until it is transcribed.
 */
export function useVoiceNote(
  transcribe: (audio: Blob, signal: AbortSignal) => Promise<string>,
  onText: (text: string) => void,
) {
  const [format] = useState(pickFormat)
  const [state, setState] = useState<VoiceState>('idle')
  const [seconds, setSeconds] = useState(0)
  const [error, setError] = useState<VoiceError | null>(null)
  const current = useRef<{ abort: AbortController; recorder?: MediaRecorder } | null>(null)

  /** Drop whatever is going on: the microphone is released and a late result is ignored. */
  const discard = useCallback(() => {
    const note = current.current
    current.current = null
    note?.abort.abort()
  }, [])

  useEffect(() => discard, [discard])

  const cancel = useCallback(() => {
    discard()
    setState('idle')
  }, [discard])

  const stop = useCallback(() => {
    const recorder = current.current?.recorder
    if (recorder?.state === 'recording') recorder.stop() // continues in its onstop
  }, [])

  const start = useCallback(async () => {
    if (!format || current.current) return
    const abort = new AbortController()
    const { signal } = abort
    const note: { abort: AbortController; recorder?: MediaRecorder } = { abort }
    current.current = note
    setError(null)
    setSeconds(0)
    setState('starting')

    const finish = (problem: VoiceError | null) => {
      if (signal.aborted) return
      current.current = null
      setState('idle')
      setError(problem)
    }

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      return finish('blocked') // refused, or there is no microphone
    }
    let timer: number | undefined
    const release = () => {
      window.clearInterval(timer)
      stream.getTracks().forEach((track) => track.stop())
    }
    if (signal.aborted) return release() // cancelled while the browser was asking
    signal.addEventListener('abort', release)

    try {
      const recorder = new MediaRecorder(stream, { mimeType: format, audioBitsPerSecond: BITS_PER_SECOND })
      note.recorder = recorder
      const chunks: Blob[] = []
      let startedAt = performance.now()

      recorder.onstart = () => {
        startedAt = performance.now()
      }
      recorder.ondataavailable = (event) => chunks.push(event.data)
      // Also runs when the microphone is unplugged: what was said so far is still used
      recorder.onstop = async () => {
        release()
        if (signal.aborted) return
        const audio = new Blob(chunks, { type: format })
        if (audio.size === 0 || performance.now() - startedAt < MIN_MS) return finish('no_speech')
        setState('transcribing')
        try {
          const text = await transcribe(audio, AbortSignal.any([signal, AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS)]))
          if (signal.aborted) return
          finish(text ? null : 'no_speech')
          if (text) onText(text)
        } catch (problem) {
          finish(problem instanceof ApiError && problem.status === 429 ? 'busy' : 'failed')
        }
      }

      recorder.start()
      setState('recording')
      timer = window.setInterval(() => {
        const elapsed = (performance.now() - startedAt) / 1000
        setSeconds(Math.min(Math.floor(elapsed), MAX_SECONDS))
        if (elapsed >= MAX_SECONDS) stop()
      }, 200)
    } catch {
      release()
      finish('failed')
    }
  }, [format, onText, stop, transcribe])

  return { supported: format !== undefined, state, seconds, error, start, stop, cancel }
}
