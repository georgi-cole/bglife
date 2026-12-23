import { Canvas, Path } from "@shopify/react-native-skia";

const paths = {
  bug: "M8 8V7a4 4 0 0 1 8 0v1M6 9h12v6a6 6 0 0 1-12 0V9Zm6 1v11M3 9l3 2m12 0 3-2M3 15h3m12 0h3m-1 6-3-3M4 21l3-3",
  share: "M18 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM6 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm12 7.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8.1 10.7l7.8-4.9m-7.8 7.5 7.8 4.9",
  musicOff: "M3 3l18 18M9 10V6l12-3v12M9 16v2c0 1.4-1.6 2.5-3.5 2.5S2 19.4 2 18s1.6-2.5 3.5-2.5H7m10-2a5 5 0 0 1 2.4-.2",
  career: "M2 9l10-5 10 5-10 5L2 9Zm4 2v5q6 5 12 0v-5m3-1v6",
  people: "M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM4 20v-2a6 6 0 0 1 12 0v2m1-15a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 5v1",
  assets: "M3 7h17q1 0 1 1v11H3q-1 0-1-1V8q0-1 1-1Zm0 0V5l14-2v4m4 5h-6v4h6m-4-2h1",
  more: "M4 12h1m6 0h1m6 0h1",
  play: "M8 5l11 7-11 7V5Z",
  plus: "M12 5v14M5 12h14",
  rewind: "M3 4v5h5m-5 0 3-3a8 8 0 1 1-2 9m8-7v4l3 2",
  journal: "M5 3h13a1 1 0 0 1 1 1v16H6q-2 0-2-2V4q0-1 1-1Zm3 1v13m3-8h5m-5 4h4m-9 4h13",
  wardrobe: "M10 7a2 2 0 1 1 3 2l-1 1v2m0 0 9 5q1 1 0 2H3q-1-1 0-2l9-5Z",
  appearance: "M12 2c0 6-2 8-8 8 6 0 8 2 8 8 0-6 2-8 8-8-6 0-8-2-8-8ZM5 15v6m-3-3h6m12-5v7m-3-3h6",
  justice: "M12 4v15m-4 0h8M3 8h18M6 8l-3 6h6L6 8Zm12 0-3 6h6l-3-6Z",
  agenda: "M4 6h16v15H4zM8 3v6m8-6v6M4 11h16m-11 5h6",
  night: "M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11Z",
  store: "M4 8h16l1 13H3L4 8Zm4 0V6a4 4 0 1 1 8 0v2",
  settings: "M3 6h18M3 12h18M3 18h18M7 3v6m10 0v6m-7 0v6",
  help: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-3-13a3 3 0 1 1 4.5 2.6C12.5 12.2 12 13 12 14m0 4h.01",
  account: "M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 10v-1a8 6 0 0 1 16 0v1",
  music: "M9 18V5l11-2v13M9 9l11-2M9 18a3 2 0 1 1-3-2c2 0 3 1 3 2Zm11-2a3 2 0 1 1-3-2c2 0 3 1 3 2Z",
  home: "M3 11 12 3l9 8M5 10v11h14V10m-9 11v-7h4v7",
  activity: "M3 11h5l2-6 4 14 2-8h5",
  heart: "M12 20 4 12a5 5 0 1 1 8-6 5 5 0 1 1 8 6l-8 8Z",
  place: "M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13Zm0-10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  bank: "m2 8 10-5 10 5H2Zm3 3v7m5-7v7m4-7v7m5-7v7M2 21h20",
  vehicle: "m4 10 2-5h12l2 5m-16 0h16l1 3v5H3v-5l1-3Zm2 8v3m12-3v3M6 14h2m8 0h2",
  chevron: "M9 5l7 7-7 7",
  close: "M6 6l12 12M18 6L6 18",
  check: "m4 12 5 5L20 6",
  pencil: "m4 16 11-11 4 4L8 20H4v-4Zm9-9 4 4",
  book: "M12 5C8 3 5 3 2 4v15c4-1 7-1 10 1 4-2 7-2 10-1V4c-4-1-7-1-10 1Zm0 0v15",
  math: "M3 7h6M6 4v6m9-3h6M3 17h6m6-2 6 6m0-6-6 6",
  science: "M9 3h6m-5 0v7l-6 8a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-8V3m-7 12h10",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c5 5 5 15 0 20C7 17 7 7 12 2Z",
  handshake: "m2 8 4-2 4 2m12 0-4-2-4 2-3-1-3 3q-1 1 0 2t2 0l2-1 5 4-1 2-2 1-2 2-6-4-4-3m20 0-4 3m-7-2 3 3m-5-1 3 3",
  ring: "M9 10 6 6l3-3h6l3 3-3 4m-3 0a6 6 0 1 0 0 12 6 6 0 1 0 0-12ZM6 6h12",
  separate: "M3 19v-5q0-3 4-3h3m4 0h3q4 0 4 3v5M6 16l-3 3-3-3m18 0 3 3 3-3M12 3v4",
  chat: "M3 5h18v12h-9l-5 4v-4H3V5Zm4 5h2m2 0h2m2 0h2",
  gift: "M3 8h18v5H3zM5 13v8h14v-8M12 8v13m0-13C3 8 6 0 10 5zm0 0c9 0 6-8 2-3z",
  phone: "M7 3 4 5c-1 1 0 5 4 9s8 6 10 6l3-3-5-4-2 2q-4-2-5-5l2-2-4-5Z",
  eye: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  stethoscope: "M4 3v6a4 4 0 0 0 8 0V3m-8 0h2m4 0h2M8 13v2a5 5 0 0 0 10 0v-1m0 0a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  tooth: "M12 5Q8 2 5 5C2 8 6 14 7 19q1 4 3 1l2-6 2 6q2 3 3-1c1-5 5-11 2-14q-3-3-7 0Z",
} as const;

export type LifeIconName = keyof typeof paths;

export function LifeIcon({ name, tint, size = 22 }: { name: LifeIconName; tint: string; size?: number }) {
  const scale = size / 24;
  return <Canvas accessible={false} style={{ width: size, height: size }}>
    <Path path={paths[name]} transform={[{ scale }]} color={tint} style={name === "play" ? "fill" : "stroke"}
      strokeWidth={name === "more" ? 2.5 : 1.65} strokeCap="round" strokeJoin="round" />
  </Canvas>;
}
