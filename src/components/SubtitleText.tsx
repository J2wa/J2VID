import { useState } from 'react';
import { Copy, Check } from 'lucide-react';

export function SubtitleText({ text, subtitleId, spoken }: { text: string; subtitleId: number; spoken: boolean }) {
  const [result, setResult] = useState({ text: '', message: '' });
  const message = result.text === text ? result.message : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setResult({ text, message: 'Copied' });
    } catch {
      setResult({ text, message: 'Copy unavailable. Select the subtitle text and copy it manually.' });
    }
  };
  return <div className="space-y-1">
    <div className="flex items-start gap-3">
      <p className={`text-xs font-medium flex-1 min-w-0 break-words ${spoken ? 'text-zinc-100 font-sans' : 'text-amber-200/90 italic font-mono'}`}>{text}</p>
      <button type="button" onClick={() => void copy()} aria-label={`Copy text for subtitle ${subtitleId}`} title="Copy subtitle text" className="aces-nav-button inline-flex items-center gap-1 shrink-0 text-xs">
        {message === 'Copied' ? <Check size={14} aria-hidden="true"/> : <Copy size={14} aria-hidden="true"/>}
        {message === 'Copied' ? 'Copied' : 'Copy text'}
      </button>
    </div>
    <p role="status" aria-live="polite" className="text-xs">{message}</p>
  </div>;
}
