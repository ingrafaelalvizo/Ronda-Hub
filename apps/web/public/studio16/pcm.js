// Timestamp PCM on the rendering thread. A stopped input never sends audio.
class StudioCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.record = false
    this.port.onmessage = ({ data }) => {
      this.record = data
    }
  }
  process(inputs) {
    const input = inputs[0]?.[0]
    if (this.record && input) {
      const a = input.slice()
      this.port.postMessage({ at: currentTime, a }, [a.buffer])
    }
    return true
  }
}
registerProcessor('studio-pcm', StudioCapture)
