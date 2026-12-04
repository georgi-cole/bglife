import { useCallback, useEffect, useRef } from "react";
import birth from "../public/audio/bglife_birth.wav";
import death from "../public/audio/bglife_death.wav";
import home from "../public/audio/bglife_homehub.mp3";
import milestone from "../public/audio/bglife_milestone.wav";
import popup from "../public/audio/bglife_popup.wav";
import { cueVolume, defaultAudioPreferences, homeMusicVolume, type AudioPreferences, type GameCue } from "./gameAudio.ts";

const assets = { birth, death, milestone, popup };
const preferenceKey = "bglife.audio";

export function readAudioPreferences(): AudioPreferences {
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) ?? "{}");
    return { music: saved?.music !== false, effects: saved?.effects !== false };
  } catch {
    return defaultAudioPreferences;
  }
}

export function saveAudioPreferences(preferences: AudioPreferences) {
  try { localStorage.setItem(preferenceKey, JSON.stringify(preferences)); } catch { /* Keep this session's preferences. */ }
}

export function useWebGameAudio(onHome: boolean, preferences: AudioPreferences) {
  const music = useRef<HTMLAudioElement>(null);
  const effect = useRef<HTMLAudioElement>(null);
  const activated = useRef(false);

  useEffect(() => {
    if (!onHome || !preferences.music) {
      music.current?.pause();
      return;
    }
    const player = music.current ?? new Audio(home);
    music.current = player;
    player.loop = true;
    player.volume = homeMusicVolume;
    function resume() {
      if (activated.current && !document.hidden) void player.play().catch(() => {});
    }
    function syncVisibility() {
      if (document.hidden) player.pause();
      else resume();
    }
    resume();
    function unlock() {
      activated.current = true;
      resume();
    }
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      player.pause();
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [onHome, preferences.music]);

  useEffect(() => {
    function stopIfHidden() {
      if (document.hidden) effect.current?.pause();
    }
    if (!preferences.effects) effect.current?.pause();
    document.addEventListener("visibilitychange", stopIfHidden);
    return () => {
      document.removeEventListener("visibilitychange", stopIfHidden);
      effect.current?.pause();
    };
  }, [preferences.effects]);

  return useCallback((cue: GameCue) => {
    if (!preferences.effects || document.hidden) return;
    const playing = effect.current;
    if (cue === "popup" && playing && !playing.paused) return;
    playing?.pause();
    const player = new Audio(assets[cue]);
    effect.current = player;
    player.volume = cueVolume[cue];
    void player.play().catch(() => {});
  }, [preferences.effects]);
}
