"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/locale";

const pauseKey = "portfolio.music.paused";

function rememberPause(paused: boolean) {
  try {
    if (paused) sessionStorage.setItem(pauseKey, "1");
    else sessionStorage.removeItem(pauseKey);
  } catch {
    // Playback still works when the browser restricts storage.
  }
}

export function BackgroundMusic({ src, locale }: { src: string; locale: Locale }) {
  const audio = useRef<HTMLAudioElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [state, setState] = useState<"playing" | "loading" | "paused" | "error">("paused");
  const playing = state === "playing";
  const labels = locale === "id"
    ? { play: "Putar musik", pause: "Jeda musik", retry: "Gagal memuat lagu. Coba lagi" }
    : { play: "Play music", pause: "Pause music", retry: "Track unavailable. Try again" };
  const active = playing || state === "loading";
  const label = state === "error" ? labels.retry : active ? labels.pause : labels.play;

  useEffect(() => {
    const player = audio.current;
    if (!player) return;

    let shouldPlay = true;
    try {
      shouldPlay = sessionStorage.getItem(pauseKey) !== "1";
    } catch {
      // A browser can allow playback while restricting storage.
    }
    const gestures = new AbortController();
    const retryOnClick = (event: MouseEvent) => {
      if (!event.isTrusted) return;
      gestures.abort();
      // The cassette handles its own click, including keyboard activation.
      if (button.current && event.composedPath().includes(button.current)) return;
      if (player.paused) {
        void player.play().catch(() => {});
      }
    };
    if (shouldPlay) {
      void player.play().catch((error: DOMException) => {
        if (error.name === "NotAllowedError" && !gestures.signal.aborted) {
          document.addEventListener("click", retryOnClick, { capture: true, signal: gestures.signal });
        }
      });
    }
    return () => {
      gestures.abort();
      player.pause();
    };
  }, [src]);

  function toggleMusic() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) {
      rememberPause(true);
      player.pause();
      return;
    }
    if (player.error) player.load();
    void player.play().catch((error: DOMException) => {
      if (error.name !== "AbortError") setState("error");
    });
  }

  return (
    <aside className="music-player" aria-label={locale === "id" ? "Musik" : "Music"}>
      <audio ref={audio} src={src} hidden loop preload="none"
        onPlaying={() => { rememberPause(false); setState("playing"); }}
        onPause={() => setState("paused")}
        onWaiting={event => { if (!event.currentTarget.paused) setState("loading"); }}
        onError={() => setState("error")} />
      <button ref={button} type="button" className="music-cassette" data-playing={playing}
        aria-label={label} title={label} onClick={toggleMusic}>
        <svg viewBox="0 0 48 34" width="40" height="30" fill="none" aria-hidden="true">
          <rect x="1.5" y="2" width="45" height="30" rx="4" fill="var(--surface)" stroke="currentColor" strokeWidth="1.8" />
          <rect x="6" y="7" width="36" height="15" rx="7.5" fill="var(--bg)" stroke="currentColor" />
          {[14, 34].map((x) => (
            <g key={x} transform={`translate(${x} 14.5)`}>
              <circle r="5" stroke="currentColor" />
              <g className="cassette-reel" stroke="currentColor" strokeWidth="1.6">
                <path d="M0 -4.6v2.5 M4 2.3 1.8 1 M-4 2.3 -1.8 1" />
              </g>
            </g>
          ))}
          <path d="m10 32 2.8-6.8h22.4L38 32" stroke="currentColor" />
          <path fill="currentColor" d={active
            ? "M21.5 11h1.7v7h-1.7z M25 11h1.7v7H25z"
            : "M22 11v7l5-3.5z"} />
        </svg>
      </button>
    </aside>
  );
}
