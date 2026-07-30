import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'

interface CalculateFileHashOptions {
  signal?: AbortSignal
  onProgress?: (bytesRead: number) => void
}

export async function calculateFileHash(
  filePath: string,
  options: CalculateFileHashOptions = {}
) {
  options.signal?.throwIfAborted()
  const hash = createHash('sha256')
  const stream = createReadStream(filePath, {
    signal: options.signal
  })
  let bytesRead = 0

  try {
    for await (const chunk of stream) {
      options.signal?.throwIfAborted()
      hash.update(chunk)
      bytesRead += chunk.length
      options.onProgress?.(bytesRead)
    }

    options.signal?.throwIfAborted()
    return hash.digest('hex')
  } finally {
    // Covers normal completion, stream error, premature close and AbortSignal.
    // destroy() starts closing the descriptor, but Windows may still reject a
    // delete until the asynchronous close event has fired. Do not resolve the
    // hash Promise before the descriptor is actually released.
    stream.destroy()
    if (!stream.closed) {
      await new Promise<void>((resolve) => {
        const handleClose = () => {
          stream.off('close', handleClose)
          resolve()
        }
        stream.once('close', handleClose)
        if (stream.closed) handleClose()
      })
    }
  }
}
