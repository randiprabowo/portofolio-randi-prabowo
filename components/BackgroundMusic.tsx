"use client";

import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/lib/locale";

const pauseKey = "portfolio.music.paused";

function rememberPause(paused: boolean) {
  try {
    if (paused) sessionStorage.setItem(pauseKey, "1");
    else sessionStorage.removeItem(pauseKey);
  } catch {
    // Native controls still work when browser storage is unavailable.
  }
}

export function BackgroundMusic({ src, locale }: { src: string; locale: Locale }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const label = locale === "id" ? "Musik latar" : "Background music";

  useEffect(() => {
    const player = audio.current;
    if (!player) return;

    function played() { rememberPause(false); }
    function paused() { rememberPause(true); }
    player.addEventListener("play", played);
    player.addEventListener("pause", paused);
    let shouldPlay = true;
    try {
      shouldPlay = sessionStorage.getItem(pauseKey) !== "1";
    } catch {
      // A browser can allow playback while restricting storage.
    }
    if (shouldPlay) {
      // A blocked autoplay attempt leaves the native Play button available.
      void player.play().catch(() => {});
    }
    return () => {
      player.removeEventListener("play", played);
      player.removeEventListener("pause", paused);
      player.pause();
    };
  }, [src]);

  return (
    <section className="container music-player" aria-label={label}>
      <span aria-hidden="true">{label}</span>
      <audio ref={audio} src={src} controls loop preload="none" aria-label={label}
        onError={() => setFailed(true)} onPlaying={() => setFailed(false)} />
      {failed && <span role="status">
        {locale === "id" ? "Lagu gagal dimuat." : "The track could not be loaded."}
      </span>}
    </section>
  );
}
