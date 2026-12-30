import type { GroomQuestion } from "@/lib/tools/dowry"

export type SceneId = "wedding" | "demand" | "police" | "arrest" | "jail"

export interface Scene {
  id: SceneId
  seconds: number
  speaker?: string
  line: string
}

const BOASTS: Record<string, string> = {
  "Government job": "Our boy has a government job.",
  "Private job": "Our boy works in a big company.",
  "Business or farming": "Our boy runs the family business.",
  "Doctor or engineer": "We spent so much on his degree.",
  "Preparing for exams": "He will surely clear the exam next year.",
  "No job now": "He has no job, but look at that face.",
}

interface FilmCredit {
  part: string
  title: string
  maker: string
  sourceUrl: string
  licence: string
  licenceUrl: string
}

const BY_SA_4 = { licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0/" }
const MIXKIT = { maker: "Mixkit", licence: "Mixkit Free License", licenceUrl: "https://mixkit.co/license/#videoFree" }

/** Every clip and sound inside public/film/dowry-film.mp4. */
export const FILM_CREDITS: FilmCredit[] = [
  { part: "Wedding song", title: "Pawari Wedding Song 1", maker: "Kaushlendrapathe", sourceUrl: "https://commons.wikimedia.org/wiki/File:Pawari_Wedding_Song_1.ogg", ...BY_SA_4 },
  { part: "Drums and procession", title: "Mata Pujan Rasam", maker: "The open draft", sourceUrl: "https://commons.wikimedia.org/wiki/File:Mata_Pujan_Rasam_%E2%80%93_A_Sacred_Indian_Wedding_Ritual.webm", ...BY_SA_4 },
  { part: "Wedding dress", title: "Punjabi Wedding", maker: "Sumita Roy Dutta", sourceUrl: "https://commons.wikimedia.org/wiki/File:Punjabi_Wedding_by_Sumita_Roy.webm", ...BY_SA_4 },
  { part: "Wedding decorations", title: "Decorations on the ceiling of a wedding party", sourceUrl: "https://mixkit.co/free-stock-video/decorations-on-the-ceiling-of-a-wedding-party-5213/", ...MIXKIT },
  { part: "Police", title: "Policemen gathered on the street", sourceUrl: "https://mixkit.co/free-stock-video/policemen-gathered-on-the-street-4290/", ...MIXKIT },
  { part: "Siren", title: "Spoedrit politie", maker: "S. Perquin", sourceUrl: "https://commons.wikimedia.org/wiki/File:Spoedrit_politie.webm", ...BY_SA_4 },
  { part: "Jail doors", title: "Alcatraz, the sound of the cell doors", maker: "Michele Pierangeli", sourceUrl: "https://commons.wikimedia.org/wiki/File:Alcatraz_San_Francisco%27s_Prison_The_Sound_of_the_Cell_Doors.webm", licence: "CC BY 3.0", licenceUrl: "https://creativecommons.org/licenses/by/3.0/" },
]

/**
 * The captions of the film shown after Predict. The groom's side asks, so the groom's side is arrested.
 * The seconds match the cuts in public/film/dowry-film.mp4, which is 30 seconds long.
 */
export function filmScenes(answers: Partial<Record<GroomQuestion, string>>): Scene[] {
  return [
    { id: "wedding", seconds: 7, line: "The wedding day. The band is playing and everyone is dancing." },
    { id: "demand", seconds: 6, speaker: "Groom's father", line: `${BOASTS[answers.job ?? ""] ?? "Our boy is one in a million."} So where are the car and the cash?` },
    { id: "police", seconds: 5, speaker: "Bride", line: "Hello, 112? They are asking for dowry." },
    { id: "arrest", seconds: 6, speaker: "Police", line: "Your car has come, sir. Please sit at the back." },
    { id: "jail", seconds: 6, speaker: "Groom", line: "Papa, you said they would give us a big house." },
  ]
}

/** The scene at a moment of the film, or null once it is over. */
export function sceneAt(scenes: Scene[], elapsed: number): Scene | null {
  let end = 0
  return scenes.find((scene) => (end += scene.seconds) > elapsed) ?? null
}
