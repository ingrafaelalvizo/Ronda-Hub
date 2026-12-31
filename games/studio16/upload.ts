const PART = 192 * 1024

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, ms)
    signal.addEventListener('abort', cancel, { once: true })
  })
}

/** One audio resource per take. Retry the same range on loss of the acknowledgement. */
export async function uploadWav(path: string, data: ArrayBuffer, signal: AbortSignal): Promise<Response> {
  const total = data.byteLength
  let start = 0,
    tries = 0,
    rewinds = 0
  while (start < total) {
    signal.throwIfAborted()
    const next = Math.min(start + PART, total)
    const headers: Record<string, string> = { 'Content-Type': 'audio/wav' }
    if (total > PART) headers['Content-Range'] = 'bytes ' + start + '-' + (next - 1) + '/' + total
    let response: Response
    try {
      response = await fetch(path, {
        method: 'PUT',
        headers,
        body: data.slice(start, next),
        signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      })
    } catch (error) {
      signal.throwIfAborted()
      if (tries >= 5) throw Error('Connection lost. Download a local copy of the take.')
      await sleep(350 * 2 ** tries++, signal)
      continue
    }
    if (response.status >= 500 && tries < 5) {
      await sleep(350 * 2 ** tries++, signal)
      continue
    }
    if (total <= PART) return response
    if (!response.ok && response.status !== 409) return response
    const ack = await response.clone().json()
    if (response.ok && ack.complete && ack.next === total) return response
    if (
      !Number.isSafeInteger(ack.next) ||
      ack.next < 0 ||
      ack.next >= total ||
      (response.ok && ack.next < next) ||
      (response.status === 409 && ++rewinds > 3)
    )
      throw Error('Upload unconfirmed. Keep your local copy.')
    start = ack.next
    tries = 0
  }
  throw Error('Take is empty.')
}
