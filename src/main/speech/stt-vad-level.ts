// Silero scores speech recorded far below normal level as silence; full-scale peaks near this are what it expects.
const TARGET_PEAK = 0.3
// Bounds how far room tone and distant voices are raised before anyone speaks.
const MAX_GAIN = 10
const BLOCK_SECONDS = 0.02
// Slow, so a pause after normal speech doesn't raise the voices behind it.
const PEAK_HALF_LIFE_SECONDS = 30

/** Raises quiet audio for the detector alone; the recognizer still gets the samples as recorded. */
export class VadLevel {
  private peak = 0
  private readonly blockSamples: number
  private readonly decay: number

  constructor(sampleRate: number) {
    this.blockSamples = Math.max(1, Math.round(BLOCK_SECONDS * sampleRate))
    this.decay = 0.5 ** (BLOCK_SECONDS / PEAK_HALF_LIFE_SECONDS)
  }

  raise(samples: Float32Array): Float32Array {
    const raised = new Float32Array(samples.length)
    for (let start = 0; start < samples.length; start += this.blockSamples) {
      const end = Math.min(samples.length, start + this.blockSamples)
      let blockPeak = 0
      for (let i = start; i < end; i += 1) {
        blockPeak = Math.max(blockPeak, Math.abs(samples[i]))
      }
      this.peak = Math.max(blockPeak, this.peak * this.decay)
      const gain = Math.max(1, Math.min(MAX_GAIN, TARGET_PEAK / this.peak))
      for (let i = start; i < end; i += 1) {
        raised[i] = samples[i] * gain
      }
    }
    return raised
  }
}
