"use client";

export type VoiceLang = "en-IN" | "hi-IN";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "speechSynthesis" in window;
}

export function createSpeechRecognizer(
  lang: VoiceLang,
  onTranscript: (text: string, isFinal: boolean) => void,
  onEnd: () => void,
  onError: (err: string) => void
): BrowserSpeechRecognition | null {
  if (!isSpeechRecognitionSupported()) return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = lang;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.continuous = false;

  rec.onresult = (ev) => {
    let text = "";
    let isFinal = false;
    for (let i = 0; i < ev.results.length; i++) {
      const r = ev.results[i];
      text += r[0]?.transcript || "";
      if (r.isFinal) isFinal = true;
    }
    onTranscript(text.trim(), isFinal);
  };
  rec.onerror = (ev) => onError(ev.error || "speech_error");
  rec.onend = onEnd;
  return rec;
}

export function speakText(rawText: string, lang: VoiceLang): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
    // Strip markdown syntax before speaking
    const clean = rawText
      .replace(/[#*_`~>-]+/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 320);
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = lang;
    utter.rate = 1.02;
    window.speechSynthesis.speak(utter);
  } catch {
    // Graceful silent failure
  }
}

export function stopSpeaking(): void {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}
