import { expect, it } from 'vitest'
import { decodePhraseRuns } from './stt-phrase-language-runs'

const phrases = (texts: string[], undecoded = 0) => ({
  audio: Array.from({ length: texts.length + undecoded }, (_, id) => new Float32Array([id])),
  texts
})

async function run(input: ReturnType<typeof phrases>, reply: string) {
  const decoded: number[][] = []
  const text = await decodePhraseRuns(input, async (audio) => {
    decoded.push(audio.map(([id]) => id))
    return reply
  })
  return { decoded, text }
}

// Decoding two languages together makes the model drop a whole sentence.
it('keeps every sentence when the language changes between phrases', async () => {
  const beaches = 'There are many beaches here.'
  expect(
    await run(phrases(['나무가 무척 많이 비쌌다.', 'PR을 merge 해주세요.', beaches]), '한국어')
  ).toEqual({
    decoded: [[0, 1]],
    text: `한국어 ${beaches}`
  })
  // The undecoded last phrase joins only its neighbour.
  expect((await run(phrases(['나무가 무척 많이 비쌌다.', beaches], 1), 'x')).decoded).toEqual([
    [1, 2]
  ])
})

it('decodes a short borrowed term with its sentence unless the model drops it', async () => {
  const term = phrases(['이 브랜치를.', 'Pull request.', '로 올려주세요.'])
  const kept = '이 브랜치를 pull request로 올려주세요.'
  expect((await run(term, kept)).text).toBe(kept)
  expect((await run(term, '이 브랜치를 올려주세요.')).text).toBe(
    '이 브랜치를. Pull request. 로 올려주세요.'
  )
})
