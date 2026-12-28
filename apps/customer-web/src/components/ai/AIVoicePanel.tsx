import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Square, X, RotateCcw, Check, Volume2, VolumeX, Pause, Play } from 'lucide-react';
import { Button } from '@grocdash/ui';

export type VoiceState =
  | 'idle'
  | 'permission'
  | 'listening'
  | 'transcribing'
  | 'reviewing'
  | 'error'
  | 'unsupported';

const WAVE_CSS = `
@keyframes gd-wave-bar {
  0%, 100% { transform: scaleY(0.32); }
  50% { transform: scaleY(1); }
}
@media (prefers-reduced-motion: reduce) {
  .gd-wave-active { animation: none !important; }
}
`;

export function AIVoiceControls({
  voiceLang,
  onLangChange,
  onConfirmTranscript,
  lastAssistantText,
  busy = false,
  inputValue,
  onInputChange,
  onSubmit,
  inputPlaceholder,
  inputClassName,
}: {
  voiceLang: 'hinglish' | 'hi' | 'en';
  onLangChange: (lng: 'hinglish' | 'hi' | 'en') => void;
  onConfirmTranscript: (text: string) => void;
  lastAssistantText?: string;
  busy?: boolean;
  inputValue?: string;
  onInputChange?: (val: string) => void;
  onSubmit?: () => void;
  inputPlaceholder?: string;
  inputClassName?: string;
}) {
  const [state, setState] = useState<VoiceState>('idle');
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [ttsPaused, setTtsPaused] = useState(false);
  const recRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      try { recRef.current?.stop(); } catch { /* ignore */ }
      if (timerRef.current) clearInterval(timerRef.current);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (!ttsEnabled || !lastAssistantText || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(lastAssistantText);
    u.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
    setTtsPaused(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }, [lastAssistantText, ttsEnabled, voiceLang]);

  function stopTimer() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function startListening() {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setState('unsupported');
      setErrorMsg('Voice input is unavailable in this browser. Type your request below instead.');
      return;
    }
    setErrorMsg('');
    setTranscript('');
    setSeconds(0);
    setState('permission');
    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang === 'hi' ? 'hi-IN' : 'en-IN';
      rec.interimResults = true;
      rec.continuous = false;
      recRef.current = rec;

      rec.onstart = () => {
        setState('listening');
        timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
      };
      rec.onresult = (e: any) => {
        let live = '';
        for (let i = 0; i < e.results.length; i++) live += e.results[i][0]?.transcript || '';
        setTranscript(live.trim());
      };
      rec.onerror = (e: any) => {
        stopTimer();
        setState('error');
        setErrorMsg(
          e.error === 'not-allowed'
            ? 'Microphone permission denied. Allow mic access or type below.'
            : 'Could not hear clearly. Tap Retry or edit text.'
        );
      };
      rec.onend = () => {
        stopTimer();
        setState((prev) => (prev === 'error' ? 'error' : 'reviewing'));
      };
      rec.start();
    } catch {
      stopTimer();
      setState('error');
      setErrorMsg('Unable to start microphone right now.');
    }
  }

  function stopListening() {
    setState('transcribing');
    try { recRef.current?.stop(); } catch { setState('reviewing'); }
    stopTimer();
  }

  function cancelVoice() {
    try { recRef.current?.abort(); } catch { /* ignore */ }
    stopTimer();
    setTranscript('');
    setErrorMsg('');
    setState('idle');
  }

  function togglePauseTTS() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setTtsPaused(false);
    } else if (window.speechSynthesis.speaking) {
      window.speechSynthesis.pause();
      setTtsPaused(true);
    }
  }

  const mmss = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <div className="space-y-2">
      <style>{WAVE_CSS}</style>

      {/* Language selector + Voice Readback Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap text-[10px]">
        <div className="flex items-center gap-1">
          {(['hinglish', 'hi', 'en'] as const).map((lng) => (
            <button
              key={lng}
              type="button"
              onClick={() => onLangChange(lng)}
              className={`px-2 py-0.5 rounded-full font-bold cursor-pointer ${
                voiceLang === lng ? 'bg-[#123C2A] text-[#A8E64C]' : 'bg-[#F4F6F1] text-[#556058]'
              }`}
            >
              {lng === 'hi' ? 'हिंदी' : lng === 'en' ? 'EN' : 'Hinglish'}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {ttsEnabled && (
            <button
              type="button"
              onClick={togglePauseTTS}
              aria-label={ttsPaused ? 'Resume reply audio' : 'Pause reply audio'}
              className="h-6 w-6 rounded-full bg-[#F4F6F1] text-[#123C2A] flex items-center justify-center cursor-pointer"
            >
              {ttsPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (ttsEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
              setTtsEnabled((v) => !v);
            }}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F4F6F1] text-[#123C2A] font-bold cursor-pointer"
          >
            {ttsEnabled ? <><Volume2 className="w-3 h-3" /> Voice ON</> : <><VolumeX className="w-3 h-3" /> Voice OFF</>}
          </button>
        </div>
      </div>

      {/* Active Listening Panel with REAL Waveform & Timer */}
      {(state === 'permission' || state === 'listening' || state === 'transcribing') && (
        <div className="rounded-2xl bg-[#09251A] text-white p-3 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${state === 'listening' ? 'bg-red-500 animate-pulse' : 'bg-[#FFB84D]'}`} />
              <span className="font-bold">
                {state === 'permission' ? 'Requesting mic access…' : state === 'transcribing' ? 'Transcribing…' : `Listening (${mmss})`}
              </span>
            </div>
            <div className="flex items-center gap-1" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((bar) => (
                <span
                  key={bar}
                  className={state === 'listening' ? 'gd-wave-active w-1 h-4 rounded-full bg-[#A8E64C]' : 'w-1 h-2 rounded-full bg-white/30'}
                  style={state === 'listening' ? { animation: `gd-wave-bar 0.7s ease-in-out ${bar * 0.12}s infinite` } : undefined}
                />
              ))}
            </div>
          </div>
          {transcript && <p className="text-[11px] text-white/85 italic">"{transcript}"</p>}
          <div className="flex gap-2">
            <Button size="xs" variant="secondary" onClick={stopListening}><Square className="w-3 h-3" /> Stop & Review</Button>
            <Button size="xs" variant="ghost" className="!text-white/80" onClick={cancelVoice}><X className="w-3 h-3" /> Cancel</Button>
          </div>
        </div>
      )}

      {/* Editable Transcription Review (Never silently adds items!) */}
      {state === 'reviewing' && (
        <div className="rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/15 p-3 space-y-2 text-xs">
          <div className="font-extrabold text-[#123C2A]">Review & edit before searching:</div>
          <textarea
            rows={2}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Edit transcription here..."
            className="w-full p-2 rounded-xl border border-[#123C2A]/15 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-[#A8E64C]"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="xs"
              disabled={!transcript.trim()}
              onClick={() => {
                onConfirmTranscript(transcript.trim());
                cancelVoice();
              }}
            >
              <Check className="w-3.5 h-3.5" /> Confirm & Search
            </Button>
            <Button size="xs" variant="outline" onClick={startListening}><RotateCcw className="w-3 h-3" /> Retry</Button>
            <Button size="xs" variant="ghost" onClick={cancelVoice}>Cancel</Button>
          </div>
        </div>
      )}

      {/* Error / Unsupported State */}
      {(state === 'error' || state === 'unsupported') && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 flex items-center justify-between gap-2 text-[11px] text-red-700">
          <span className="inline-flex items-center gap-1.5"><MicOff className="w-3.5 h-3.5 shrink-0" /> {errorMsg}</span>
          <div className="flex gap-1.5 shrink-0">
            {state === 'error' && (
              <button type="button" onClick={startListening} className="font-bold underline cursor-pointer">Retry</button>
            )}
            <button type="button" onClick={cancelVoice} className="font-bold cursor-pointer"><X className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      )}

      {/* Professional Bottom Composer Row: Input + Speak Mic + Send */}
      {onInputChange && onSubmit && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          className="flex items-center gap-2"
        >
          <input
            value={inputValue || ''}
            onChange={(e) => onInputChange(e.target.value)}
            placeholder={inputPlaceholder || 'Ask AI or tap mic to speak...'}
            className={
              inputClassName ||
              'flex-1 min-w-0 h-10 px-3.5 rounded-2xl bg-[#F4F6F1] border border-[#123C2A]/10 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#A8E64C]'
            }
          />
          <button
            type="button"
            disabled={busy}
            onClick={state === 'listening' ? stopListening : startListening}
            aria-label={state === 'listening' ? 'Stop listening' : 'Speak to search'}
            title={state === 'listening' ? 'Stop listening' : 'Speak to search'}
            className={`h-10 w-10 rounded-2xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              state === 'listening'
                ? 'bg-red-500 border-red-500 text-white animate-pulse'
                : 'bg-[#F4F6F1] border-[#123C2A]/12 text-[#123C2A] hover:bg-[#A8E64C]/35'
            }`}
          >
            {state === 'listening' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <Button type="submit" size="sm" loading={busy} aria-label="Send" className="h-10 shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="m22 2-7 20-4-9-9-4Z" />
              <path d="M22 2 11 13" />
            </svg>
          </Button>
        </form>
      )}
    </div>
  );
}
