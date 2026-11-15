import { getApiKeys, withApiKeyFallback } from './api-keys.js';
import { parseAudioInput, normalizeSubtitles } from './subtitles.js';

interface Word {
  word: string; punctuated_word?: string; start: number; end: number;
  language?: string; speaker?: number;
}

function timingError(message: string): Error {
  return Object.assign(new Error(message), { code: 'SUBTITLE_TIMING_INVALID' });
}

function timestamp(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  return [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
    .map(value => String(value).padStart(2, '0')).join(':') + '.' + String(ms % 1000).padStart(3, '0');
}

// Choose word boundaries across the entire continuous run so a short final tail
// can be balanced with its predecessor. No word timings are stretched or invented.
function segmentRun(words: Word[]): Word[][] {
  const costs = Array(words.length + 1).fill(Infinity);
  const next = Array(words.length).fill(-1);
  costs[words.length] = 0;
  for (let i = words.length - 1; i >= 0; i--) {
    let end = words[i].end;
    let characters = 0;
    for (let j = i; j < words.length; j++) {
      end = Math.max(end, words[j].end);
      const duration = end - words[i].start;
      characters += (words[j].punctuated_word || words[j].word).length + 1;
      if (j > i && (duration > 5.001 || characters > 160)) break;
      if (Math.round(end * 1000) <= Math.round(words[i].start * 1000)) continue;
      const shortPenalty = Math.max(0, 3 - duration) * 3;
      const punctuationBonus = duration >= 3 && /[.!?]$/.test(words[j].punctuated_word || '') ? 0.25 : 0;
      const cost = 1 + Math.pow((duration - 4) / 2, 2) + shortPenalty - punctuationBonus + costs[j + 1];
      if (cost < costs[i]) { costs[i] = cost; next[i] = j + 1; }
    }
  }
  const segments: Word[][] = [];
  for (let i = 0; i < words.length;) {
    if (next[i] <= i) throw timingError('Deepgram returned speech with no usable word duration.');
    segments.push(words.slice(i, next[i]));
    i = next[i];
  }
  return segments;
}

// Word boundaries are kept, including overlaps between speakers. Only one provider
// is called; a Deepgram selection never silently falls back to Gemini.
export function deepgramToSubtitles(payload: any) {
  const channels = payload?.results?.channels;
  if (!Array.isArray(channels) || !channels.length) throw new Error('Deepgram returned no audio channels.');
  const subtitles: any[] = [];
  let unknownLanguage = false;
  let groupedPointWords = false;
  channels.forEach((channel: any) => {
    const alternative = channel?.alternatives?.[0];
    if (!alternative || !Array.isArray(alternative.words)) throw timingError('Deepgram returned invalid word timestamps.');
    if (!alternative.words.length && alternative.transcript?.trim()) {
      throw timingError('Deepgram returned speech without word timestamps. Please retry.');
    }
    const singleLanguage = alternative.languages?.length === 1 ? alternative.languages[0] : channel.detected_language;
    const words: Word[] = [];
    for (const word of alternative.words as Word[]) {
      if (!word || typeof word.word !== 'string' || !word.word.trim() || !Number.isFinite(word.start) ||
          !Number.isFinite(word.end) || word.start < 0 || word.end < word.start) {
        throw timingError('Deepgram returned an invalid word range.');
      }
      if (Math.round(word.end * 1000) === Math.round(word.start * 1000)) groupedPointWords = true;
      words.push({ ...word, language: word.language || singleLanguage });
    }
    const kind = (word: Word) => !word.language ? 'unknown' : /^en(?:-|$)/i.test(word.language) ? 'english' : 'foreign';
    const runs: Word[][] = [];
    for (const word of words.sort((a, b) => a.start - b.start)) {
      if (kind(word) === 'unknown') unknownLanguage = true;
      const current = runs.at(-1);
      const previous = current?.at(-1);
      if (!previous || previous.speaker !== word.speaker || kind(previous) !== kind(word) ||
          word.start - Math.max(...current!.map(w => w.end)) > 0.8) runs.push([word]);
      else current!.push(word);
    }
    for (const run of runs) for (const segment of segmentRun(run)) {
      const currentKind = kind(segment[0]);
      subtitles.push({
        start_time: timestamp(segment[0].start),
        end_time: timestamp(Math.max(...segment.map(w => w.end))),
        type: 'Spoken words',
        text: currentKind === 'english' ? segment.map(w => w.punctuated_word || w.word).join(' ')
          : currentKind === 'foreign' ? '[speaking in another language]' : '[indistinct chatter]'
      });
    }
  });
  subtitles.sort((a, b) => a.start_time.localeCompare(b.start_time));
  return { subtitles: normalizeSubtitles(subtitles), unknownLanguage, groupedPointWords };
}

export async function transcribeDeepgram(audioData: unknown, audioMimeType?: string, autoFallback = true) {
  const keys = getApiKeys('deepgram');
  if (!keys.length) throw Object.assign(new Error('Add DEEPGRAM_API_KEY in Vercel Environment Variables to use Deepgram subtitles.'), { status: 503 });
  const audio = parseAudioInput(audioData, audioMimeType);
  const model = process.env.DEEPGRAM_MODEL?.trim() || 'nova-3';
  const query = new URLSearchParams({ model, language: 'multi', punctuate: 'true',
    diarize: 'true', utterances: 'true', filler_words: 'true', profanity_filter: 'true' });
  const payload = await withApiKeyFallback(keys, async key => {
    const response = await fetch('https://api.deepgram.com/v1/listen?' + query, {
      method: 'POST', headers: { Authorization: 'Token ' + key, 'Content-Type': audio.mimeType },
      body: Buffer.from(audio.data, 'base64'), signal: AbortSignal.timeout(120000)
    });
    if (!response.ok) {
      // Do not echo provider bodies that might contain credentials or audio content.
      throw Object.assign(new Error('Deepgram transcription failed (HTTP ' + response.status +
        '). Check your key, credits, model and audio format.'), { status: response.status });
    }
    return response.json();
  }, autoFallback);
  const result = deepgramToSubtitles(payload);
  return { subtitles: result.subtitles, _provider: 'deepgram', _modelUsed: model,
    _warnings: [
      ...(result.unknownLanguage ? ['Some speech lacked language tags and was labeled [indistinct chatter]. Review those ranges.'] : []),
      ...(result.groupedPointWords ? ['Some words had zero-duration timestamps and were kept within timed phrases. Review subtitle timing.'] : [])
    ] };
}
