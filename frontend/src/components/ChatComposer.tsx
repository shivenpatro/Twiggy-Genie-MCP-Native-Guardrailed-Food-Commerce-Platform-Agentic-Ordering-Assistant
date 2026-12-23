"use client";

import { useRef, useState, useEffect } from "react";
import { Mic, MicOff, ArrowUp, Volume2, VolumeX } from "lucide-react";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  type VoiceLang,
} from "@/lib/voice";

interface ChatComposerProps {
  disabled: boolean;
  ttsEnabled: boolean;
  voiceLang: VoiceLang;
  onToggleTts: () => void;
  onChangeLang: (lang: VoiceLang) => void;
  onSend: (text: string) => void;
}

export function ChatComposer({
  disabled,
  ttsEnabled,
  voiceLang,
  onToggleTts,
  onChangeLang,
  onSend,
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [ttsSupported, setTtsSupported] = useState(false);
  const recRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);

  useEffect(() => {
    setSttSupported(isSpeechRecognitionSupported());
    setTtsSupported(isSpeechSynthesisSupported());
  }, []);

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    onSend(trimmed);
    setText("");
  };

  const toggleMic = () => {
    if (!sttSupported) return;
    if (listening && recRef.current) {
      recRef.current.stop();
      setListening(false);
      return;
    }
    const rec = createSpeechRecognizer(
      voiceLang,
      (transcript, isFinal) => {
        setText(transcript);
        if (isFinal && transcript) {
          setListening(false);
          onSend(transcript);
          setText("");
        }
      },
      () => setListening(false),
      () => setListening(false)
    );
    if (!rec) return;
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div className="border-t border-white/[0.07] surface-glass px-4 py-3">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-end gap-2 rounded-2xl border border-white/[0.1] bg-[#131319] p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.4)] transition focus-within:border-[#FF5A1F]/50 focus-within:ring-2 focus-within:ring-[#FF5A1F]/15">
          {/* Voice Controls Pill */}
          <div className="flex items-center gap-0.5 rounded-xl bg-white/[0.04] p-1">
            <button
              type="button"
              onClick={() => onChangeLang(voiceLang === "en-IN" ? "hi-IN" : "en-IN")}
              title="Switch voice language (English / Hindi-Hinglish)"
              className="rounded-lg px-2 py-1 font-mono text-[10px] font-bold text-zinc-300 transition hover:bg-white/10 hover:text-white"
            >
              {voiceLang === "en-IN" ? "EN" : "HI"}
            </button>
            <button
              type="button"
              onClick={toggleMic}
              disabled={!sttSupported || disabled}
              title={
                sttSupported
                  ? listening
                    ? "Stop listening"
                    : `Speak your order (${voiceLang})`
                  : "Voice input requires Chrome/Edge Web Speech API"
              }
              className={`rounded-lg p-1.5 transition ${
                listening
                  ? "animate-pulse bg-rose-500 text-white"
                  : sttSupported
                    ? "text-zinc-300 hover:bg-white/10 hover:text-[#FF5A1F]"
                    : "cursor-not-allowed text-zinc-600"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onToggleTts}
              disabled={!ttsSupported}
              title={ttsEnabled ? "Mute Genie voice" : "Read replies aloud"}
              className={`rounded-lg p-1.5 transition ${
                ttsEnabled
                  ? "bg-[#FF5A1F]/20 text-orange-300"
                  : "text-zinc-400 hover:bg-white/10 hover:text-white"
              }`}
            >
              {ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>

          <textarea
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder={
              voiceLang === "hi-IN"
                ? 'Bol ya likho: "kuch spicy veg ₹300 ke andar, 30 min mein, peanut mat daalna"...'
                : 'Craving anything? Try "spicy veg under ₹300 in 30 mins, no peanuts" or "make it two"...'
            }
            className="max-h-32 flex-1 resize-none bg-transparent px-2.5 py-2 text-[13.5px] text-white placeholder-zinc-500 focus:outline-none"
          />

          <button
            type="button"
            onClick={submit}
            disabled={disabled || !text.trim()}
            aria-label="Send message"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5A1F] to-amber-500 text-white transition hover:brightness-110 disabled:opacity-35 brand-glow disabled:shadow-none"
          >
            <ArrowUp className="h-4 w-4 stroke-[2.5]" />
          </button>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-zinc-600">
          Every order requires a server-signed SHA-256 preview token &amp; explicit user confirmation.
        </p>
      </div>
    </div>
  );
}
