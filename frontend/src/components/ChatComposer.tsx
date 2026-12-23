"use client";

import { useRef, useState, useEffect } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX } from "lucide-react";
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
    <div className="border-t border-white/10 bg-[#0B0D12]/90 px-4 py-3 backdrop-blur-md">
      <div className="mx-auto flex max-w-4xl items-end gap-2">
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#131722] p-1">
          <button
            type="button"
            onClick={() => onChangeLang(voiceLang === "en-IN" ? "hi-IN" : "en-IN")}
            title="Switch voice language (English / Hindi-Hinglish)"
            className="rounded-lg px-2 py-1 font-mono text-[10px] font-semibold text-zinc-300 transition hover:bg-white/10 hover:text-white"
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
                  ? "Stop voice capture"
                  : `Speak order (${voiceLang})`
                : "Voice input requires a Web Speech API browser (Chrome/Edge)"
            }
            className={`rounded-lg p-1.5 transition ${
              listening
                ? "animate-pulse bg-rose-500 text-white"
                : sttSupported
                  ? "text-zinc-300 hover:bg-white/10 hover:text-orange-300"
                  : "cursor-not-allowed text-zinc-600"
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onToggleTts}
            disabled={!ttsSupported}
            title={
              ttsSupported
                ? ttsEnabled
                  ? "Disable read-aloud replies"
                  : "Read Genie replies aloud"
                : "Text-to-speech unsupported in this browser"
            }
            className={`rounded-lg p-1.5 transition ${
              ttsEnabled
                ? "bg-orange-500/20 text-orange-300"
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
              : 'Ask Genie: "something spicy under ₹300 in 30 mins, no peanuts" or "make it two"...'
          }
          className="max-h-32 flex-1 resize-none rounded-xl border border-white/10 bg-[#131722] px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:border-orange-500 focus:outline-none"
        />

        <button
          type="button"
          onClick={submit}
          disabled={disabled || !text.trim()}
          aria-label="Send message"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/25 transition hover:brightness-110 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
