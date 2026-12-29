import { appendDictationText } from '#shared/speech/dictation/dictation-transcript-spacing'

// Chinese and Japanese share one entry: a kanji-only Japanese phrase must stay with its neighbours.
const NON_LATIN_SCRIPTS = [
  /\p{Script=Hangul}/gu,
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu,
  /\p{Script=Cyrillic}/gu,
  /\p{Script=Greek}/gu,
  /\p{Script=Arabic}/gu,
  /\p{Script=Hebrew}/gu,
  /\p{Script=Devanagari}/gu,
  /\p{Script=Thai}/gu
]

/** The phrase's script, or null when it has no letters. Latin only without any other: "PR을 merge" is Korean. */
function phraseScript(text: string): RegExp | 'latin' | null {
  let script: RegExp | null = null
  let most = 0
  for (const candidate of NON_LATIN_SCRIPTS) {
    const count = text.match(candidate)?.length ?? 0
    if (count > most) {
      script = candidate
      most = count
    }
  }
  return script ?? (/\p{Script=Latin}/u.test(text) ? 'latin' : null)
}

export type PhraseRun = { audio: Float32Array[]; texts: string[] }

/**
 * Splits phrases where the language changes, told by script, because a model decoding two languages at once can
 * drop one of them whole. Without a text for every phrase they stay together.
 */
export function splitPhrasesByLanguage({ audio, texts }: PhraseRun): PhraseRun[] {
  if (texts.length !== audio.length) {
    return [{ audio, texts }]
  }
  const runs: PhraseRun[] = []
  let current: ReturnType<typeof phraseScript> = null
  texts.forEach((text, index) => {
    const script = phraseScript(text)
    const run = runs.at(-1)
    if (run && (script === null || current === null || script === current)) {
      run.audio.push(audio[index])
      run.texts.push(text)
    } else {
      runs.push({ audio: [audio[index]], texts: [text] })
    }
    current = script ?? current
  })
  return runs
}

export async function decodePhraseRuns(
  phrases: PhraseRun,
  decode: (audio: Float32Array[]) => Promise<string>
): Promise<string> {
  let text = ''
  for (const run of splitPhrasesByLanguage(phrases)) {
    const reuse = run.audio.length === 1 && run.texts.length === 1
    text = appendDictationText(text, reuse ? run.texts[0] : (await decode(run.audio)).trim())
  }
  return text
}
