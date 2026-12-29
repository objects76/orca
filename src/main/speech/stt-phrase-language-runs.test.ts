import { expect, it } from 'vitest'
import { decodePhraseRuns } from './stt-phrase-language-runs'

// Decoding Korean and English phrases together makes the model drop a whole sentence.
it('never decodes phrases of two languages together', async () => {
  const phrase = (id: number) => new Float32Array([id])
  const decoded: number[][] = []
  const text = await decodePhraseRuns(
    {
      audio: [1, 2, 3, 4, 5].map(phrase),
      texts: ['나무가 비쌌다.', 'PR을 merge 해주세요.', '2026', 'There are beaches.', '끝입니다.']
    },
    async (audio) => {
      decoded.push(audio.map(([id]) => id))
      return ' 나무가 비쌌다. PR을 merge 해주세요. 2026 '
    }
  )
  expect(decoded).toEqual([[1, 2, 3]])
  expect(text).toBe('나무가 비쌌다. PR을 merge 해주세요. 2026 There are beaches. 끝입니다.')
})
