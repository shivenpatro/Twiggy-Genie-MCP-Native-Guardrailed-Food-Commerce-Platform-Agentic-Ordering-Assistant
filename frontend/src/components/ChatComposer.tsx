"use client";

import { useRef, useState, useEffect } from "react";
import { Mic, MicOff, ArrowRight, Volume2, VolumeX } from "lucide-react";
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
    <div className="border-t border-[#16211A] bg-[#F4EFE6] px-4 py-3 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-stretch border border-[#16211A] bg-[#FFFDF9] transition focus-within:shadow-[3px_3px_0px_#1D4331]">
          <div className="flex items-center border-r border-[#D5CBB9] bg-[#FAF7F2] px-1.5">
            <button
              type="button"
              onClick={() => onChangeLang(voiceLang === "en-IN" ? "hi-IN" : "en-IN")}
              title="Switch dictation language"
              className="px-2 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#16211A] hover:text-[#B8472A]"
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
                    : `Dictate order (${voiceLang})`
                  : "Voice input requires Chrome/Edge"
              }
              className={`p-2 transition ${
                listening
                  ? "bg-[#B8472A] text-[#FFFDF9] animate-pulse-line"
                  : sttSupported
                    ? "text-[#16211A] hover:bg-[#EFE9DC]"
                    : "cursor-not-allowed text-[#B8AFA0]"
              }`}
            >
              {listening ? <MicOff className="h-3.5 w-3.5 stroke-[1.75]" /> : <Mic className="h-3.5 w-3.5 stroke-[1.75]" />}
            </button>
            <button
              type="button"
              onClick={onToggleTts}
              disabled={!ttsSupported}
              title={ttsEnabled ? "Mute read-aloud" : "Read replies aloud"}
              className={`p-2 transition ${
                ttsEnabled
                  ? "bg-[#1D4331] text-[#F4EFE6]"
                  : "text-[#5A6258] hover:bg-[#EFE9DC] hover:text-[#16211A]"
              }`}
            >
              {ttsEnabled ? <Volume2 className="h-3.5 w-3.5 stroke-[1.75]" /> : <VolumeX className="h-3.5 w-3.5 stroke-[1.75]" />}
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
                ? 'Type or dictate: "kuch spicy veg ₹300 ke andar, 30 min mein, peanut mat daalna"...'
                : 'State your order — e.g. "spicy veg under ₹300 in 30 mins, no peanuts" or "make it two"...'
            }
            className="max-h-28 flex-1 resize-none bg-transparent px-4 py-3 text-[13.5px] text-[#16211A] placeholder-[#8A8374] focus:outline-none"
          />

          <button
            type="button"
            onClick={submit}
            disabled={disabled || !text.trim()}
            aria-label="Send message"
            className="inline-flex items-center gap-1.5 bg-[#1D4331] px-5 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#F4EFE6] transition hover:bg-[#16211A] disabled:opacity-40"
          >
            Send
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
