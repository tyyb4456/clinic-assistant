/**
 * Minimal server-sent events reader for a fetch() response body.
 *
 * The chat answers a POST, so the browser's EventSource can't be used. This reads the
 * `event:` and `data:` fields of the SSE format (LF, CRLF or CR line endings, multi-line
 * data, comments) and yields one event per blank line. `id:` and `retry:` are ignored:
 * we never reconnect, because reconnecting would send the patient's question again.
 */
export interface SseEvent {
  event: string
  data: string
}

// A lone \r at the very end may be the first half of \r\n, so it waits for more input
const LINE_END = /\r\n|\r(?!$)|\n/g

export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<SseEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let event = ''
  let data: string[] = []

  function* takeLines(): Generator<SseEvent> {
    LINE_END.lastIndex = 0
    let start = 0
    let match: RegExpExecArray | null
    while ((match = LINE_END.exec(buffer))) {
      const line = buffer.slice(start, match.index)
      start = match.index + match[0].length
      if (line === '') {
        if (data.length) yield { event: event || 'message', data: data.join('\n') }
        event = ''
        data = []
      } else if (!line.startsWith(':')) {
        const colon = line.indexOf(':')
        const field = colon === -1 ? line : line.slice(0, colon)
        const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
        if (field === 'event') event = value
        else if (field === 'data') data.push(value)
      }
    }
    buffer = buffer.slice(start)
  }

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      yield* takeLines()
    }
    // A stream that ends without its final blank line still delivers the last event
    buffer += decoder.decode() + '\n\n'
    yield* takeLines()
  } finally {
    reader.releaseLock()
  }
}
