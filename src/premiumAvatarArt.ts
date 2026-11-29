import type { WardrobeId } from "./premiumWardrobe.ts";

type Haircut = { front: string; back?: string; strands: string[] };
type Eye = { lid: string; bottom: string };
type Mouth = { outline: string; seam: string };
type Makeup = { cheek: string; cheekStrength: number; lip: string; lipStrength: number; liner: string; lineWeight: number };
type Outfit = { cloth: string; edge: string; inset: string; outline: string; detail: string };

export const wardrobeHair = {
  "silk-wave": {
    back: "M-49 15Q-63 47-54 78Q-60 104-70 129Q-78 154-52 169Q-31 150-8 158L22 154Q46 164 65 147Q76 127 57 104Q49 78 58 52Q63 28 43 9Z",
    front: "M-49 136Q-73 116-56 84Q-49 71-54 50Q-64 21-38 0Q-13-20 9-10Q31-23 48 1Q63 18 55 52Q46 73 58 97Q73 124 57 145Q56 123 47 113Q30 91 38 72Q52 46 40 32Q19 21 8 5Q0 29-31 37Q-47 43-40 62Q-30 84-45 106Q-55 123-49 136Z",
    strands: ["M-48 102Q-36 77-48 55Q-58 30-33 15L-6-3", "M-41 30Q-7 24 6 0", "M18-8Q37-9 49 15Q57 32 49 51", "M49 75Q39 92 55 117"],
  },
  "velvet-bob": {
    back: "M-48 13Q-64 47-60 91L-55 112Q-26 121-8 107L16 107Q33 121 60 104L55 33Z",
    front: "M-51 101Q-64 79-59 48Q-64 13-40-5Q-18-22 9-13Q32-19 51 6Q64 33 59 74L57 109L40 111Q48 82 42 54Q45 30 32 17Q16 26-20 26Q-42 33-42 59L-38 96Z",
    strands: ["M-53 83Q-56 48-41 28Q-27 13 10 3", "M-37 22Q-3 17 28 4", "M41 16Q58 39 50 92"],
  },
  "city-layers": {
    back: "M-40 11Q-64 42-55 76Q-59 99-51 128L-61 147L-28 139Q-10 154 13 137L44 146Q64 118 59 89L55 17Z",
    front: "M-54 124Q-66 98-53 79Q-62 48-55 24Q-49-6-22-10Q-5-23 7-12Q26-25 47-1Q65 21 55 50Q62 80 50 99L59 122L44 136Q29 123 41 101Q45 82 37 59Q44 43 29 34Q10 23 7 4Q2 25-23 34Q-38 49-35 72Q-35 97-49 105Z",
    strands: ["M-52 84Q-45 69-48 48Q-48 23-24 9", "M-39 32Q-14 23 1-6", "M15-8Q34-2 48 29Q53 39 46 63", "M51 72Q53 89 46 108"],
  },
  "low-knot": {
    back: "M39 44Q52 41 63 56Q79 69 69 86Q58 99 40 88Q26 73 34 62Z",
    front: "M-45 55Q-53 42-51 28Q-54 10-40 0Q-23-18 4-15Q29-18 45-1Q59 15 48 47L42 53Q36 42 41 28Q28 24 16 10Q-9 27-33 28Q-38 44-45 55Z",
    strands: ["M48 56Q69 58 66 76Q63 85 53 84", "M-43 29Q-31 5 4-7", "M-31 21Q-8 16 13 2", "M25-1Q39 11 45 25"],
  },
  "textured-crop": {
    front: "M-45 54Q-52 50-52 35Q-61 19-49 13L-51 5L-35 4L-31-9L-19-2L-10-14L0-7L13-16L20-8L36-12L37-5L51-3L49 9Q58 17 53 35L44 55L38 48L39 31L32 21L24 26L18 19L7 24L2 17L-11 22L-18 16L-28 23L-36 26L-39 51Z",
    strands: ["M-46 36Q-46 17-32 13", "M-29 12l12-8m5 7L2-3M13 8L28-4", "M33 8l10-3M43 17q7 7 5 17"],
  },
  "clean-side-part": {
    front: "M-44 57Q-55 45-52 26Q-54 10-39-3Q-17-22 19-15Q37-19 48-6Q58 4 51 22Q55 38 43 58L39 46Q44 27 31 12Q11 28-21 30Q-37 31-42 51Z",
    strands: ["M-48 34Q-31 22-7 14Q5 8 17-6", "M-39 15Q-19-2 11-10", "M31 1Q50 8 47 32", "M-30 24Q-4 18 20 1"],
  },
  "loose-curtains": {
    back: "M-44 4Q-58 25-56 64Q-61 81-46 96L-31 87L34 91L51 94Q63 70 54 42L48 4Z",
    front: "M-48 84Q-59 66-55 47Q-61 15-43 0Q-21-24 0-10Q19-24 42-4Q60 8 54 43Q61 68 46 83Q38 64 43 51Q37 34 21 29Q6 23 0 6Q-4 29-25 41Q-40 54-39 70Z",
    strands: ["M-48 48Q-43 24-19 11Q-8 3-4-6", "M-41 42Q-27 34-16 22", "M7-6Q27-5 43 19Q51 35 49 49", "M24 17Q38 26 46 39"],
  },
  "brushed-back": {
    front: "M-44 59Q-55 45-52 27Q-62 12-49 0Q-50-13-28-12Q-14-24 9-17Q33-25 46-8Q60-6 56 12Q53 35 45 55L40 45L42 31Q36 17 25 16Q13 21-1 20Q-20 19-35 33L-40 56Z",
    strands: ["M-47 21Q-40 1-14-1Q20-1 37-12", "M-44 5Q-34-8-10-9Q11-8 27-15", "M-29 23Q-14 9 7 10Q31 10 45-3", "M29 9Q42 10 48 20"],
  },
} satisfies Record<WardrobeId<"hair">, Haircut>;

export const wardrobeEyes = {
  "soft-almond": { lid: "M-11.5 .5Q-3-9 5-6Q9-4 11.5-1.8", bottom: "Q2 7-11.5 .5Z" },
  "open-round": { lid: "M-10.5 .2C-8-4-5-8 0-8C5-8 9-4 10.5-.8", bottom: "C7 4 3 5.8 0 5.8C-4 5.8-9 2.8-10.5 .2Z" },
  "level-gaze": { lid: "M-12 .8Q-4-6.5 5-5L11.8-.8", bottom: "Q4 5.8-4 4Q-8 3-12 .8Z" },
  "deep-set": { lid: "M-10.5 0Q-5-6 2-6L8-4L11-.6", bottom: "Q3 5.5-4 4Q-8 2.7-10.5 0Z" },
} satisfies Record<WardrobeId<"eyes">, Eye>;

export const wardrobeLips = {
  "defined-bow": { outline: "M-12.5 .5Q-6-1-4-5Q-2-6 0-3.9Q3-7 5-4Q8-1.5 12.5 0Q4 9-2 7Q-8 6-12.5 .5Z", seam: "M-12.5 .5Q-7 .4-3 2Q3 3.8 12.5 0" },
  "sculpted-full": { outline: "M-12.4 .3Q-7-4.6-3-4.1Q2-3.5 4-4.4Q8-4.7 12.4.3Q9 7.8 2 8.2Q-6 9-12.4.3Z", seam: "M-12.4.3Q-4 3.8 1 2.4Q9 1.5 12.4.3" },
  "relaxed-line": { outline: "M-12-.1Q-7-2.7-3-2.1Q0-1.3 4-2.3Q8-2.8 12-.2Q5 5.8-2 5Q-8 4.4-12-.1Z", seam: "M-12-.1Q-3 1.9 4 1.1L12-.2" },
  "rounded-edge": { outline: "M-11.7.8Q-7-3.3-3-3.1Q0-2 3-3.2Q7-4 11.7.4Q8 5.8 1 6.4Q-7 6.5-11.7.8Z", seam: "M-11.7.8Q-2 2.2 4 1.1L11.7.4" },
} satisfies Record<WardrobeId<"lips">, Mouth>;

export const wardrobeMakeup = {
  "rose-glow": { cheek: "#C86E83", cheekStrength: .56, lip: "#B25368", lipStrength: .68, liner: "#674052", lineWeight: 1.8 },
  "plum-line": { cheek: "#AF698C", cheekStrength: .49, lip: "#884E6F", lipStrength: .72, liner: "#412030", lineWeight: 2.1 },
  "matte-finish": { cheek: "#AF7260", cheekStrength: .31, lip: "#A46D62", lipStrength: .42, liner: "#573C43", lineWeight: 1.6 },
  "smoked-line": { cheek: "#B27572", cheekStrength: .38, lip: "#935765", lipStrength: .54, liner: "#3A293A", lineWeight: 2 },
} satisfies Record<WardrobeId<"makeup">, Makeup>;

export const wardrobeOutfits = {
  "gallery-night": {
    cloth: "#72414F", edge: "#DBB19F", inset: "#C58F81",
    outline: "M68 167Q89 187 113 167L122 177Q108 200 91 204Q73 201 59 178Z",
    detail: "M67 171Q80 186 91 190Q104 184 114 170M75 190Q89 206 106 190",
  },
  "green-velvet": {
    cloth: "#305952", edge: "#D7B879", inset: "#213F38",
    outline: "M65 167L90 188L114 168L129 176L110 200L96 192L90 205L82 193L69 201L53 177Z",
    detail: "M66 170L90 192L113 171M80 201L90 193L99 201",
  },
  "night-blazer": {
    cloth: "#283D5C", edge: "#A9BACF", inset: "#E5DCCD",
    outline: "M69 167Q90 183 111 167L114 198L90 207L65 198Z",
    detail: "M69 167L57 179L70 181L65 188L89 206M111 167L124 179L110 181L116 188L91 206",
  },
  "city-coat": {
    cloth: "#695046", edge: "#D9B898", inset: "#3F302D",
    outline: "M71 164Q90 175 111 164L125 184L113 208H66L54 184Z",
    detail: "M71 165L66 181L82 197L90 183L98 197L113 181L111 165M90 183v25",
  },
} satisfies Record<WardrobeId<"outfit">, Outfit>;
