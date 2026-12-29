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

function scriptLetters(text: string, script: RegExp | 'latin'): number {
  return text.match(script === 'latin' ? /\p{Script=Latin}/gu : script)?.length ?? 0
}

/** The phrase's script, or null when it has no letters. Latin only without any other: "PR을 merge" is Korean. */
function phraseScript(text: string): RegExp | 'latin' | null {
  let script: RegExp | null = null
  let most = 0
  for (const candidate of NON_LATIN_SCRIPTS) {
    const count = scriptLetters(text, candidate)
    if (count > most) {
      script = candidate
      most = count
    }
  }
  return script ?? (/\p{Script=Latin}/u.test(text) ? 'latin' : null)
}

// Fewer words than this may be a borrowed term inside a sentence ("pull request"), which reads best decoded with it.
const MIN_LANGUAGE_CHANGE_WORDS = 4

function changesLanguage(text: string): boolean {
  const unspaced =
    text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0
  return Math.max(text.trim().split(/\s+/).length, unspaced / 2) >= MIN_LANGUAGE_CHANGE_WORDS
}

/** `texts` may be shorter than `audio`: the last phrases can be undecoded. */
export type PhraseRun = { audio: Float32Array[]; texts: string[] }

function splitPhrases(
  { audio, texts }: PhraseRun,
  scriptOf: (text: string) => ReturnType<typeof phraseScript>
): PhraseRun[] {
  const runs: PhraseRun[] = []
  let current: ReturnType<typeof phraseScript> = null
  audio.forEach((phrase, index) => {
    const text = texts.at(index)
    const script = text === undefined ? null : scriptOf(text)
    let run = runs.at(-1)
    if (!run || (script !== null && current !== null && script !== current)) {
      run = { audio: [], texts: [] }
      runs.push(run)
    }
    run.audio.push(phrase)
    if (text !== undefined) {
      run.texts.push(text)
    }
    current = script ?? current
  })
  return runs
}

const onlyPhraseText = ({ audio, texts }: PhraseRun): string | undefined =>
  audio.length === 1 ? texts[0] : undefined

/**
 * Decodes phrases together, except across a change of language (told by script): a model given two languages at
 * once can drop one of them whole.
 */
export async function decodePhraseRuns(
  phrases: PhraseRun,
  decode: (audio: Float32Array[]) => Promise<string>
): Promise<string> {
  let result = ''
  for (const run of splitPhrases(phrases, (text) =>
    changesLanguage(text) ? phraseScript(text) : null
  )) {
    let text = onlyPhraseText(run) ?? (await decode(run.audio)).trim()
    // A short phrase decoded with another language can be dropped too; then each language decodes alone.
    const byScript = splitPhrases(run, phraseScript)
    const heard = run.texts.join(' ')
    const dropped = run.texts
      .map(phraseScript)
      .some((script) => script && scriptLetters(text, script) < scriptLetters(heard, script) / 2)
    if (byScript.length > 1 && dropped) {
      text = ''
      for (const part of byScript) {
        const partText = onlyPhraseText(part) ?? (await decode(part.audio)).trim()
        text = appendDictationText(text, partText)
      }
    }
    result = appendDictationText(result, text)
  }
  return result
}
