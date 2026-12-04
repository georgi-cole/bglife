import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { setAudioModeAsync, useAudioPlayer, type AudioPlayer } from "expo-audio";
import { cueVolume, homeMusicVolume, type AudioPreferences, type GameCue } from "../../src/gameAudio.ts";

const assets = {
  home: require("../../public/audio/bglife_homehub.mp3"),
  popup: require("../../public/audio/bglife_popup.wav"),
  birth: require("../../public/audio/bglife_birth.wav"),
  death: require("../../public/audio/bglife_death.wav"),
  milestone: require("../../public/audio/bglife_milestone.wav"),
};

export function useNativeGameAudio(onHome: boolean, preferences: AudioPreferences) {
  const [foreground, setForeground] = useState(AppState.currentState !== "inactive" && AppState.currentState !== "background");
  const music = useAudioPlayer(assets.home);
  const popup = useAudioPlayer(assets.popup);
  const birth = useAudioPlayer(assets.birth);
  const death = useAudioPlayer(assets.death);
  const milestone = useAudioPlayer(assets.milestone);
  const active = useRef<AudioPlayer | null>(null);
  const request = useRef(0);
  const starting = useRef(false);

  useEffect(() => {
    void setAudioModeAsync({ interruptionMode: "mixWithOthers", playsInSilentMode: false }).catch(() => {});
    const subscription = AppState.addEventListener("change", state => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!onHome || !preferences.music || !foreground) return;
    music.loop = true;
    music.volume = homeMusicVolume;
    music.play();
    return () => music.pause();
  }, [foreground, music, onHome, preferences.music]);

  useEffect(() => {
    if (preferences.effects && foreground) return;
    request.current++;
    active.current?.pause();
    active.current = null;
    starting.current = false;
  }, [foreground, preferences.effects]);

  return useCallback((cue: GameCue) => {
    if (!foreground || !preferences.effects) return;
    if (cue === "popup" && (starting.current || active.current?.playing)) return;
    const player = { popup, birth, death, milestone }[cue];
    active.current?.pause();
    active.current = player;
    const id = ++request.current;
    starting.current = true;
    player.volume = cueVolume[cue];
    void player.seekTo(0).then(() => {
      if (id === request.current) player.play();
    }).catch(() => {}).finally(() => {
      if (id === request.current) starting.current = false;
    });
  }, [birth, death, foreground, milestone, popup, preferences.effects]);
}
