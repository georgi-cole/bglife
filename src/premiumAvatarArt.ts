import type { WardrobeId, WardrobePiece } from "./premiumWardrobe.ts";

type Haircut = { front: string; back?: string; strands: string[] };
type Eye = { lid: string; bottom: string };
type Mouth = { outline: string; seam: string };
type Makeup = {
  cheek: string; cheekStrength: number; lip: string; lipStrength: number; liner: string; lineWeight: number;
  shadow?: string; shimmer?: string; gloss?: string;
};
type Outfit = { cloth: string; edge: string; inset: string; outline: string; detail: string };

export const wardrobeHair = {
  "polished-pixie": {
    front: "M-45 58C-54 42-56 22-50 9Q-41-12-9-17Q22-26 46-7Q59 7 50 31L43 52L38 44Q46 18 29 9Q18 25-2 27Q-20 28-35 42L-36 31Z",
    strands: ["M-47 26Q-36 2-7-6Q6-9 12-15", "M-41 27Q-7 12 16-6", "M-25 30Q11 20 24 2", "M34 1Q50 12 46 27"],
  },
  "french-bob": {
    back: "M-50 18Q-64 43-59 80L-61 105Q-30 114 0 101Q30 114 61 104L55 24Z",
    front: "M-59 100Q-65 70-60 39Q-66 6-39-10Q-21-26 4-17Q33-25 50-7Q65 7 59 42Q64 72 60 102Q50 109 40 104Q47 75 40 46L34 36Q21 39 15 34L10 38L-2 35L-16 40L-18 33L-33 38Q-44 56-41 79L-39 103Q-51 108-59 100Z",
    strands: ["M-52 90Q-54 50-41 22Q-27 4-9-4", "M-28 33Q-18 10 0-3", "M-10 33Q-4 12 7-1", "M12 32Q19 17 14 2", "M26 30Q30 13 22 2", "M40 11Q57 37 52 96"],
  },
  "collarbone-lob": {
    back: "M-49 14Q-61 39-56 75Q-60 114-65 132Q-37 146-13 134L23 135Q52 146 66 128Q58 97 60 57L48 13Z",
    front: "M-64 132Q-55 106-59 75Q-65 47-55 22Q-49-7-21-14Q-2-24 10-12Q32-24 51-3Q68 16 59 53Q56 90 66 128L45 137Q34 116 40 86Q46 56 32 37Q16 31 10 6Q1 32-26 37Q-43 50-42 80Q-40 114-48 137Z",
    strands: ["M1-7Q-26 4-43 29Q-57 60-50 99L-55 127", "M-11 13Q-18 26-33 35", "M18-7Q44 3 49 34Q53 62 49 94L55 126"],
  },
  "midi-blowout": {
    back: "M-51 12Q-71 41-62 78Q-70 103-79 120Q-71 151-42 151Q-21 143-20 130L26 130Q39 151 66 145Q87 132 72 111Q62 89 65 67Q71 29 51 9Z",
    front: "M-71 127Q-79 115-65 99Q-53 77-59 57Q-72 26-50 4Q-31-20-4-15Q21-27 45-11Q71 6 62 44Q54 73 66 91Q85 121 63 139Q50 150 43 132Q66 130 56 112Q32 95 39 73Q47 55 35 37Q15 28 9 2Q-8 28-34 34Q-51 48-40 68Q-29 90-48 109Q-66 124-50 137Q-63 143-71 127Z",
    strands: ["M-60 127Q-68 117-53 101Q-38 85-48 68Q-66 27-27 6Q-13-2 0-5", "M-49 46Q-30 25-11 19", "M20-6Q48-5 53 24Q49 59 49 81Q49 100 64 116Q70 129 58 135"],
  },
  "butterfly-layers": {
    back: "M-49 9Q-69 31-63 75Q-69 97-61 118Q-67 147-77 169L-48 178L-26 170L-11 187L19 180L29 168Q52 181 75 165Q65 147 62 125Q79 105 65 77Q69 35 52 14Z",
    front: "M-69 165Q-72 151-63 137Q-56 125-59 115Q-73 105-59 82Q-54 70-58 51Q-59 23-45 4Q-23-23 0-14Q21-25 44-5Q66 10 60 43Q57 63 63 80Q75 100 61 112Q66 136 75 154L55 167Q42 150 43 133Q28 143 28 158Q14 146 22 128Q29 114 45 100Q53 88 43 76Q30 70 27 57Q22 45 13 42Q4 33 0 6Q-7 27-25 36Q-47 44-36 67Q-26 82-41 96Q-53 108-43 119Q-33 124-33 143Q-39 134-48 143Q-55 149-55 170Z",
    strands: ["M-3-7Q-32 1-48 24Q-58 45-48 61Q-39 82-54 94Q-65 109-49 121", "M-56 159Q-62 146-50 133", "M13-7Q37-2 47 21Q54 43 47 61Q44 70 51 81Q64 98 50 110Q29 126 32 141", "M60 121Q53 141 66 155"],
  },
  "xxl-waves": {
    back: "M-52 12Q-73 33-61 71Q-57 93-72 118Q-85 141-72 169L-77 188H75Q87 168 75 141Q72 125 76 112Q83 90 63 66Q71 25 49 12Z",
    front: "M-63 186Q-80 169-65 137Q-54 118-63 99Q-71 81-62 65Q-58 53-61 36Q-70 9-44-9Q-19-28 6-16Q27-26 50-8Q69 6 59 40Q56 63 71 83Q84 106 64 130Q57 143 69 162Q77 178 63 188H51Q59 179 52 166Q37 143 47 125Q58 106 46 86Q33 62 44 43Q43 30 25 23Q12 17 6 1Q1 22-24 31Q-43 38-41 55Q-29 76-42 96Q-50 112-44 126Q-36 150-49 166L-51 188Z",
    strands: ["M-6-11Q-36-5-49 20Q-56 37-49 57Q-44 74-53 86Q-64 100-53 119Q-46 137-58 157Q-63 174-57 183", "M15-8Q37-10 48 13Q55 32 51 46Q47 68 60 86Q72 103 58 122Q46 142 58 157Q67 173 59 183", "M-47 36Q-32 21-19 18"],
  },
  "twin-braids": {
    back: "M-48 15Q-67 46-50 82L-41 110L40 110Q65 83 55 29L44 9Z",
    front: "M-51 53Q-62 32-49 9Q-30-22 0-14Q24-22 47 0Q62 14 53 50L48 61Q45 74 53 83Q61 91 56 101Q65 109 59 119Q68 130 63 140Q70 150 63 159L57 177L51 160Q40 154 44 144Q35 134 42 125Q34 116 39 107Q32 96 40 88Q33 75 41 61Q43 37 32 27Q10 22 0 1Q-9 23-32 27Q-43 38-42 59Q-34 74-41 88Q-33 96-40 106Q-35 116-42 126Q-35 134-44 144Q-41 154-51 160L-57 177L-63 159Q-70 150-63 140Q-68 130-59 119Q-65 109-56 101Q-61 92-53 83Q-46 74-51 53Z",
    strands: ["M-47 34Q-29 8-7-8", "M45 31Q34 10 8-8", "M-51 86l11 8-15 5 14 9-16 5 14 9-17 5 14 10-16 5 13 10-12 5", "M51 86l-11 8 15 5-14 9 16 5-14 9 17 5-14 10 16 5-13 10 12 5"],
  },
  "curly-wolf": {
    back: "M-47 12Q-68 26-62 55Q-75 72-63 87Q-72 104-59 112Q-66 123-53 123L-54 132L-21 128L-4 140L21 130L52 134L50 121Q66 123 61 108Q76 101 65 87Q74 73 63 60Q73 35 52 13Z",
    front: "M-52 116Q-65 107-57 93Q-72 83-61 70Q-69 58-62 46Q-67 29-53 23Q-56 6-42 1Q-41-16-26-11Q-17-25-3-16Q10-29 23-17Q43-21 47-5Q65-3 62 13Q76 24 64 42Q75 54 62 68Q72 80 59 93Q65 113 49 121Q55 107 47 101Q36 95 43 84Q53 71 43 62Q49 47 38 40Q32 36 35 24Q19 37 11 26Q2 40-7 30Q-16 43-24 35Q-38 45-43 57Q-48 68-41 79Q-47 85-43 98Q-48 103-52 116Z",
    strands: ["M-54 52Q-58 35-45 31Q-32 32-40 44", "M-39 10Q-39-3-27-4Q-17 3-27 10", "M-15 19Q-20 5-8 1Q5-3 2 9", "M7-12Q25-20 28-4Q28 7 18 8", "M43 3Q57 7 52 19Q48 25 42 20", "M57 47Q66 54 54 63", "M-57 76Q-60 85-51 88", "M58 93Q55 98 52 99"],
  },
  "coily-halo": {
    back: "M-44 1Q-75-2-76 25Q-94 36-83 54Q-97 69-84 82Q-95 101-77 112Q-79 130-55 137Q-34 151-20 134Q-4 144 15 138Q32 151 50 136Q71 139 78 120Q95 117 86 98Q97 86 85 72Q98 52 84 39Q86 18 68 13Q63-8 43-4Z",
    front: "M-56 127Q-71 128-74 111Q-91 111-86 94Q-99 82-88 68Q-99 50-83 39Q-87 20-67 11Q-67-11-46-13Q-39-31-22-24Q-10-37 6-28Q25-36 37-24Q58-29 65-10Q84-7 83 14Q99 26 89 43Q103 57 90 72Q100 86 89 97Q93 117 75 121Q70 136 52 130Q56 116 50 107Q62 100 51 88Q57 77 48 68Q54 56 44 49Q50 36 40 28Q29 36 20 26Q9 39-1 29Q-12 40-22 31Q-30 42-40 37Q-49 46-43 57Q-53 64-47 77Q-58 84-49 97Q-56 109-56 127Z",
    strands: ["M-76 21q-9 11 3 17q10 3 12-6q1-6-5-5", "M-51 7q-8 9 0 16q9 5 14-4q3-6-5-7", "M-30-13q-4 11 7 14q10 1 11-7", "M-8 13q1 11 11 8q9-2 4-9", "M8-21q-6 10 4 15q10 2 12-7", "M41-12q-8 6-2 14q8 6 14-1", "M59 8q-8 13 4 17q9 0 9-7", "M75 41q-8 5-3 14q6 6 13-1", "M-78 58q-8 8-1 15q9 4 13-4", "M-70 91q-8 6-1 15q10 5 13-4", "M68 74q-5 12 6 13q10-2 7-8", "M67 104q8 4 4 12q-5 6-11 3"],
  },
  "shoulder-locs": {
    back: "M-47 8Q-69 28-61 66L-71 138Q-67 158-42 157L-25 147L28 147L47 157Q69 161 72 137L61 65Q70 28 49 8Z",
    front: "M-67 146Q-70 109-59 79Q-64 47-57 22Q-55 1-34-12Q-15-23 2-14Q21-25 42-11Q65 0 60 37Q59 58 63 77L71 146Q68 153 61 151L51 132L54 151Q48 160 42 152Q35 124 40 106Q45 82 38 64Q34 58 40 40Q34 26 21 24Q7 20 2 2Q-7 21-23 26Q-44 35-39 57Q-33 79-43 99Q-49 118-41 146Q-46 157-53 150L-57 130L-59 150Z",
    strands: ["M-3-9Q-27-2-42 16Q-54 36-48 60Q-44 79-54 104L-55 138", "M-16-9Q-42 1-51 22Q-62 47-56 71Q-52 84-62 110L-63 140", "M11-10Q33-10 46 17Q52 33 46 61Q54 85 47 106L47 143", "M23-10Q48-7 53 13Q58 37 53 65Q62 88 58 104L65 143"],
  },
  "tailored-buzz": {
    front: "M-43 53Q-51 32-45 16Q-40 2-28-3Q-3-15 25-6Q45-4 49 15Q53 36 43 55L39 49L40 31Q33 17 13 18Q-12 15-35 33L-38 49Z",
    strands: ["M-42 26Q-34 11-21 7", "M-32 24Q-14 8 5 7", "M-14 17Q4 9 23 10", "M16 14Q34 13 42 28", "M-42 38l4-5m81-3 3 11"],
  },
  "french-crop": {
    front: "M-44 57Q-54 45-50 29Q-59 12-43 2L-46-3L-32-3L-26-12L-16-7L-5-16L6-12L22-16L26-10L40-12L41-4L51-2Q58 18 49 32Q51 47 44 55L39 49L38 37L26 34L20 37L12 34L4 37L-7 35L-16 38L-21 34L-36 39L-38 50Z",
    strands: ["M-39 31Q-34 10-19 4", "M-21 28Q-18 13-8 5", "M-6 29Q-4 13 3 6", "M9 29Q8 15 17 6", "M24 28Q32 17 30 8", "M36 29Q43 21 43 13"],
  },
  "tapered-curls": {
    front: "M-44 57Q-54 46-49 30Q-62 22-53 11Q-58-4-44-6Q-46-21-30-20Q-23-34-9-25Q5-37 17-25Q35-29 39-15Q57-15 54 1Q65 11 53 24Q54 44 44 56L40 48Q43 37 38 29Q24 35 17 24Q5 36-5 27Q-16 37-27 27Q-38 38-42 57Z",
    strands: ["M-48 9Q-51-1-42-2Q-32 0-35 9", "M-32-9Q-27-20-18-14Q-11-9-18-4", "M-10 18Q-20 16-13 6Q-5-1 0 9", "M4-15Q7-26 17-19Q24-11 17-7", "M17 16Q13 7 23 6Q34 7 31 16", "M39-5Q51-5 46 7", "M-45 31l-2 8m93-12 1 8"],
  },
  "mid-flow": {
    back: "M-49 13Q-62 37-54 69Q-59 90-67 105Q-42 111-31 99L26 98Q41 110 64 105Q57 87 59 62L50 9Z",
    front: "M-59 101Q-49 87-51 66Q-62 47-56 27Q-64 7-41-8Q-24-25-5-18Q17-25 37-12Q57-12 59 8Q69 28 54 44Q62 61 55 77L62 99Q48 100 43 92Q35 80 42 58Q48 43 34 31Q21 34 10 27Q-6 35-20 27Q-41 38-37 57Q-31 75-44 87Q-44 98-59 101Z",
    strands: ["M-50 26Q-30 13-23 6Q-10-3-2-12", "M-43 44Q-41 26-14 18Q10 16 22-5", "M4 23Q34 20 41 4", "M49 32Q56 48 49 62Q44 78 53 92", "M-47 55Q-40 74-49 87"],
  },
  "low-ponytail": {
    back: "M38 43Q62 42 60 66Q58 90 72 111Q83 137 64 157Q65 137 55 122Q37 98 40 79L34 62Z",
    front: "M-45 59Q-56 38-51 24Q-48 3-24-12Q-3-24 27-15Q50-8 54 14Q59 33 48 56L43 67L39 51Q46 30 33 23Q13 28 1 11Q-13 30-34 34Q-39 45-45 59Z",
    strands: ["M-44 30Q-35 10-5-5", "M-37 31Q-17 22-3 6", "M11-6Q35-5 45 16", "M49 58Q51 93 66 114Q76 133 68 145"],
  },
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
  "side-sweep-crop": {
    front: "M-45 54Q-57 43-52 18Q-53 1-35-9Q-14-20 12-15Q34-12 47-3Q60 8 50 30L45 51L39 49Q41 35 35 24Q22 19 12 9Q-4 29-34 34L-40 50Z",
    strands: ["M-46 39Q-44 17-28 8", "M-39 24Q-20 17-7 0Q-1-8 9-12", "M16-9Q31-7 38 7M41 12Q50 19 44 31"],
  },
  "braided-crown": {
    back: "M-46 18Q-52 27-48 54L-38 49L36 51L47 54Q56 28 44 16Z",
    front: "M-46 48Q-54 44-50 29Q-58 24-51 14Q-55 0-42-5Q-39-17-24-15Q-15-26-3-18Q9-26 20-17Q33-20 39-9Q52-7 49 6Q60 18 51 24Q56 36 44 49L41 40Q43 30 33 23Q12 23 0 11Q-14 25-32 26Q-41 31-41 42Z",
    strands: ["M-48 22q6 3 12 2M-45 10q8 6 14 6M-36 0q8 7 15 9M-21-9q4 7 13 13M-7-13Q0-6 7-1M8-15q4 7 12 11M22-12q4 7 12 9M35-6q1 7 10 11M42 8q2 6 7 9"],
  },
} satisfies Record<WardrobeId<"hair">, Haircut>;

export const wardrobeEyes = {
  "soft-almond": { lid: "M-11.5 .5Q-3-9 5-6Q9-4 11.5-1.8", bottom: "Q2 7-11.5 .5Z" },
  "open-round": { lid: "M-10.5 .2C-8-4-5-8 0-8C5-8 9-4 10.5-.8", bottom: "C7 4 3 5.8 0 5.8C-4 5.8-9 2.8-10.5 .2Z" },
  "level-gaze": { lid: "M-12 .8Q-4-6.5 5-5L11.8-.8", bottom: "Q4 5.8-4 4Q-8 3-12 .8Z" },
  "deep-set": { lid: "M-10.5 0Q-5-6 2-6L8-4L11-.6", bottom: "Q3 5.5-4 4Q-8 2.7-10.5 0Z" },
  "bright-upturn": { lid: "M-11 1Q-4-7 3-6Q8-5 12-3", bottom: "Q6 6-1 5Q-6 4-11 1Z" },
  "wide-almond": { lid: "M-12 0C-7-7 3-8 12-.8", bottom: "Q5 4.8 0 5.3Q-7 5-12 0Z" },
} satisfies Record<WardrobeId<"eyes">, Eye>;

export const wardrobeEyeColors: Record<WardrobeId<"eyeColor">, string> = {
  "golden-hazel": "#AB864E", "mist-grey": "#84939F", "deep-teal": "#3D7978",
  "cinnamon-brown": "#874E37", "night-violet": "#786593",
};

export const wardrobeLips = {
  "defined-bow": { outline: "M-12.5 .5Q-6-1-4-5Q-2-6 0-3.9Q3-7 5-4Q8-1.5 12.5 0Q4 9-2 7Q-8 6-12.5 .5Z", seam: "M-12.5 .5Q-7 .4-3 2Q3 3.8 12.5 0" },
  "sculpted-full": { outline: "M-12.4 .3Q-7-4.6-3-4.1Q2-3.5 4-4.4Q8-4.7 12.4.3Q9 7.8 2 8.2Q-6 9-12.4.3Z", seam: "M-12.4.3Q-4 3.8 1 2.4Q9 1.5 12.4.3" },
  "relaxed-line": { outline: "M-12-.1Q-7-2.7-3-2.1Q0-1.3 4-2.3Q8-2.8 12-.2Q5 5.8-2 5Q-8 4.4-12-.1Z", seam: "M-12-.1Q-3 1.9 4 1.1L12-.2" },
  "rounded-edge": { outline: "M-11.7.8Q-7-3.3-3-3.1Q0-2 3-3.2Q7-4 11.7.4Q8 5.8 1 6.4Q-7 6.5-11.7.8Z", seam: "M-11.7.8Q-2 2.2 4 1.1L11.7.4" },
  "soft-cupid": { outline: "M-12 .5Q-7-.2-3-4Q-1-4.1 0-2.6Q2-5 5-3Q9-.6 12 0Q7 7 1 7.8Q-6 7.5-12 .5Z", seam: "M-12 .5Q-5 2 0 1.1Q5 2.4 12 0" },
  "natural-wide": { outline: "M-14 .2Q-8-3-3-2.4Q1-1.6 5-2.7Q10-2.4 14-.2Q8 5.1 2 5.6Q-7 6.2-14 .2Z", seam: "M-14 .2Q-2 2.1 2 1.6L14-.2" },
} satisfies Record<WardrobeId<"lips">, Mouth>;

export const wardrobeLipColors: Record<WardrobeId<"lipstick">, { color: string; strength: number; gloss?: string }> = {
  "brick-red": { color: "#A4493F", strength: .87 },
  "peach-balm": { color: "#C07965", strength: .53, gloss: "#F9B8A0" },
  "rosewood-satin": { color: "#9E5E65", strength: .76 },
  "mulberry-gloss": { color: "#6F3454", strength: .84, gloss: "#F1A2C0" },
  "cool-nude": { color: "#936F69", strength: .59 },
};

export const wardrobeMakeup = {
  "rose-glow": { cheek: "#C86E83", cheekStrength: .56, lip: "#B25368", lipStrength: .68, liner: "#674052", lineWeight: 1.8 },
  "plum-line": { cheek: "#AF698C", cheekStrength: .49, lip: "#884E6F", lipStrength: .72, liner: "#412030", lineWeight: 2.1 },
  "matte-finish": { cheek: "#AF7260", cheekStrength: .31, lip: "#A46D62", lipStrength: .42, liner: "#573C43", lineWeight: 1.6 },
  "smoked-line": { cheek: "#B27572", cheekStrength: .38, lip: "#935765", lipStrength: .54, liner: "#3A293A", lineWeight: 2 },
  "frosted-blue": { cheek: "#AA778B", cheekStrength: .39, lip: "#996879", lipStrength: .63,
    liner: "#263956", lineWeight: 1.65, shadow: "#597DCF", shimmer: "#DCE7FF", gloss: "#F5CADB" },
  "berry-flush": { cheek: "#DE497B", cheekStrength: .76, lip: "#9E3058", lipStrength: .84,
    liner: "#492437", lineWeight: 1.7, shadow: "#995467", gloss: "#FFCADB" },
  "espresso-smoke": { cheek: "#A66D55", cheekStrength: .47, lip: "#A26C55", lipStrength: .72,
    liner: "#2B1D24", lineWeight: 2, shadow: "#5C3B3D", shimmer: "#BE9278" },
  "terracotta-sun": { cheek: "#C0714E", cheekStrength: .61, lip: "#A85B48", lipStrength: .67,
    liner: "#5B3830", lineWeight: 1.8, shadow: "#A56D55", shimmer: "#EDA876" },
  "olive-shimmer": { cheek: "#AE725F", cheekStrength: .39, lip: "#8C5F58", lipStrength: .66,
    liner: "#2F4D3D", lineWeight: 1.85, shadow: "#667050", shimmer: "#D3D495" },
  "lilac-wash": { cheek: "#A87596", cheekStrength: .47, lip: "#9D6B87", lipStrength: .64,
    liner: "#563F69", lineWeight: 1.65, shadow: "#927BC1", shimmer: "#F0DCFF" },
} satisfies Record<WardrobeId<"makeup">, Makeup>;

type HairColor = {
  mode: "solid" | "balayage" | "ribbons" | "babylights" | "rooted" | "dip" | "split";
  root?: string;
  shade: string;
  light: string;
};

export const wardrobeHairColors: Record<WardrobeId<"hairColor">, HairColor> = {
  "mocha-balayage": { mode: "balayage", root: "#352521", shade: "#986147", light: "#D5A27B" },
  "caramel-ribbons": { mode: "ribbons", root: "#49302E", shade: "#86543D", light: "#E8AC66" },
  "beige-babylights": { mode: "babylights", root: "#69513F", shade: "#A68361", light: "#E9D4A8" },
  "rooted-ice": { mode: "rooted", root: "#615554", shade: "#B7B6C7", light: "#F3EFF6" },
  "apricot-copper": { mode: "solid", shade: "#AA512F", light: "#F1A36D" },
  "cherry-cola": { mode: "solid", shade: "#662135", light: "#B84E5C" },
  "black-plum": { mode: "solid", shade: "#392137", light: "#986493" },
  "lavender-dip": { mode: "dip", shade: "#8B69BD", light: "#D5B6FF" },
  "teal-split": { mode: "split", root: "#201E2A", shade: "#137678", light: "#61DFCB" },
  "blue-black": { mode: "solid", shade: "#1E263A", light: "#567BA6" },
  "honey-blonde": { mode: "solid", shade: "#AC7B47", light: "#F1CA85" },
  "walnut-melt": { mode: "balayage", root: "#2D2322", shade: "#624335", light: "#AE7E63" },
  "silver-grey": { mode: "rooted", root: "#534B53", shade: "#9C99A6", light: "#EEE9EA" },
  "rose-quartz": { mode: "solid", shade: "#AE667E", light: "#F2AEC0" },
  "emerald-tips": { mode: "dip", shade: "#23735B", light: "#55B991" },
};

export const wardrobeLiners: Record<WardrobeId<"liner">, {
  color: string; weight: number; wing: string; smudge?: boolean; fill?: string; shimmer?: string;
}> = {
  "micro-wing": { color: "#25202A", weight: 1.8, wing: "M-2 .4Q1.5-.6 4-2.8" },
  "brown-kohl": { color: "#75473D", weight: 2.4, smudge: true, wing: "M-3 .1Q.6-.9 3.5-2" },
  "cobalt-wing": { color: "#3459FA", weight: 2.6, wing: "M-3.5 0Q2-1 7-6.5", fill: "M-4.4 1Q.8.8 7-6.4Q.8-3.3-3-1Z" },
  "emerald-cut": { color: "#008E77", weight: 2.1, wing: "M-2 .8L6-4.5L5-8.5L-2-7.7" },
  "silver-double": { color: "#E0E2F8", weight: 1.7, wing: "M-3 0L6-5.8M-1 2.8L5.5-.2", shimmer: "#827FB0" },
  "aubergine-flick": { color: "#713A68", weight: 2.2, wing: "M-3 .2Q1 2 6-5.2" },
  "white-inner": { color: "#EEDCCE", weight: 1.3, wing: "M-20 2Q-16 4-13 3.8", shimmer: "#7A5362" },
  "bronze-soft": { color: "#9D684F", weight: 2.05, wing: "M-3 .3Q1 1 4.2-1.8", smudge: true },
};

export const wardrobeLashes: Record<WardrobeId<"lashes">, { color: string; weight: number; fringe: string; band?: number }> = {
  "brown-mascara": { color: "#59362E", weight: .9, fringe: "M-5-1.6l.3-2.3M-3-1.2q1.2-1.5 1.1-3M-.5-.5q1.1-1 1.9-2.9" },
  "wispy-half": { color: "#2D2029", weight: 1.05, fringe: "M-6-1.9q.3-1.4 1.2-2.8M-4.4-1.6q.9-1 2.2-4.2M-2.6-1q1.2-1.2 2.6-4.4M-.7-.5q2.1-1.3 3.3-3.6M.5-.1q1.9-.9 3.6-2.8" },
  "cat-eye-clusters": { color: "#241A23", weight: 1.25, fringe: "M-6-1.6q1.4-1.2 2-4.5M-4-1.2q2-1.9 2.7-5.7M-2.3-.9q2.8-1.4 4.4-5.9M-.4-.4q3.7-1.7 5.3-5.6M.4 0q3.8-.9 5.8-3.8" },
  "sculpted-spikes": { color: "#1C1824", weight: 1.35, fringe: "M-13-3.3l.2-4.5-2 3.8M-9.2-3.1l1.2-5.6-2.8 5.4M-5.2-2.3l3.2-5.8-4.8 5.2M-.8-.4l5.6-5.2-7 4.3M-5 3.5l.8 2.6M-1 2l1.7 1.8" },
  "full-strip": { color: "#231926", weight: 1.6, band: 2.3, fringe: "M-16-3.5q.1-1.8-.9-3M-13.5-4q.8-2-.1-4.2M-11-3.9q1-2.2.5-5.2M-8.5-3.7q1.2-2.8 1-5.6M-6-2.9q1.1-2 1.9-5.7M-4-2q2.1-1.6 3.3-5.7M-2.1-1.3q2.6-1 4.2-5.2M-.4-.4q2.6-.9 4.5-4.8M.3-.1q2.9-.7 5.2-3.7" },
  "plum-mascara": { color: "#60354E", weight: 1.2, fringe: "M-8-2l.1-3M-5.7-1.6l1-3.1M-3-.9l2.2-3.7M0 0l3.2-2.9" },
  "lifted-outer": { color: "#30222A", weight: 1.2, fringe: "M-5-2q1.5-2 1.2-4M-2.5-.7q2.1-2.1 3.1-4.5M-.1-.4q2.8-1.4 4.6-4" },
  "long-separated": { color: "#261E25", weight: 1.18, fringe: "M-14-3q-1-2.2-1-4.3M-10.4-3.4q.2-2.2 0-5.1M-6.8-2.8q1-2.1 1.8-4.8M-3.3-1.9q1.9-2 3.5-4.2M-.5-.4q2.9-1.2 4.1-3.3" },
};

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
  "pearl-knit": {
    cloth: "#9E8577", edge: "#E8CBB7", inset: "#CFB8A6",
    outline: "M66 166Q90 187 114 166L125 180Q120 193 110 208H71Q61 194 55 178Z",
    detail: "M64 172Q90 196 116 171M67 183v17m8-11v16m8-13v15m8-13v15m8-16v15m8-18v15m8-21v16",
  },
  "oxblood-jacket": {
    cloth: "#713C45", edge: "#D39782", inset: "#422A33",
    outline: "M65 166L89 184L113 166L124 185L109 208H71L56 184Z",
    detail: "M65 170L56 184L67 183L64 192L89 207M113 169L124 184L112 183L115 193L91 207M91 185v22",
  },
  "navy-wrap": {
    cloth: "#34476E", edge: "#A8AFD4", inset: "#4D6790",
    outline: "M63 166L89 187L116 165L131 179L117 207H61L49 179Z",
    detail: "M63 170L107 207M114 169L79 208M88 195l18 11",
  },
  "moss-overshirt": {
    cloth: "#4C6046", edge: "#B7BE91", inset: "#333F37",
    outline: "M66 165L90 181L114 165L126 180L112 208H69L54 179Z",
    detail: "M67 169L63 185Q74 179 82 193L90 181L98 193Q108 178 118 185L114 169M91 185v23m14-20h12v10h-12Z",
  },
  "ecru-rollneck": {
    cloth: "#AD9480", edge: "#ECE0C1", inset: "#E1D2B9",
    outline: "M71 160Q89 171 109 160L115 188Q89 198 65 188Z",
    detail: "M72 166Q90 177 108 166M72 173Q90 184 108 173M74 168v16m8-12v15m8-14v16m8-17v15m8-19v15",
  },
  "cobalt-bomber": {
    cloth: "#354E8B", edge: "#A2B0D3", inset: "#242B49",
    outline: "M69 165Q91 181 111 165L124 181L112 208H69L54 181Z",
    detail: "M69 166Q81 187 90 189Q100 186 112 166M90 189v19M71 205l9-10m23 0 8 10",
  },
} satisfies Record<WardrobeId<"outfit">, Outfit>;


type Frame = { outline: string; color: string; tint: string; highlight: string; weight: number };

export const wardrobeFrames: Record<WardrobeId<"eyewear">, Frame> = {
  "amber-tortoise": { outline: "M-14-3Q-11-8.5 0-8Q9-8 14-4L12 4Q10 10 0 10Q-10 10-12 5Z",
    color: "#543A35", tint: "#D9A86829", highlight: "#AB7652", weight: 2.05 },
  "champagne-rims": { outline: "M-14-2Q-10-8.8 0-8.8Q11-8.8 14-2Q14 9.5 0 10Q-12 9.5-14-2Z",
    color: "#A17D62", tint: "#ADCDD516", highlight: "#E7D1B4", weight: 1.35 },
  "onyx-rounds": { outline: "M-13 0C-13-6.5-7-9 0-9S13-5.5 13 0S7 10 0 10S-13 5.5-13 0Z",
    color: "#2C2B31", tint: "#A9BBCC25", highlight: "#777484", weight: 1.8 },
  "plum-cat-eye": { outline: "M-14-2Q-10-7 0-7L14-9Q15 1 9 7Q5 10 0 9Q-10 9-14-2Z",
    color: "#62394D", tint: "#BA8DB82A", highlight: "#BB819F", weight: 1.95 },
  "smoke-aviators": { outline: "M-14-3Q-9-9 0-9Q11-9 14-4Q12 5 7 10Q4 14-1 13Q-9 12-14-3Z",
    color: "#554C52", tint: "#5F546B55", highlight: "#A5A1A7", weight: 1.45 },
};

export function wardrobeSwatch(piece: WardrobePiece): string | undefined {
  switch (piece.slot) {
    case "hairColor": return wardrobeHairColors[piece.id].light;
    case "eyeColor": return wardrobeEyeColors[piece.id];
    case "liner": return wardrobeLiners[piece.id].color;
    case "lipstick": return wardrobeLipColors[piece.id].color;
    case "eyewear": return wardrobeFrames[piece.id].color;
    default: return undefined;
  }
}
