let audio: AudioContext | null = null

/** A short click, lower for a wrong key. */
export function playKey(isRight: boolean) {
  audio ??= new AudioContext()
  const tone = audio.createOscillator()
  const volume = audio.createGain()
  tone.type = isRight ? "triangle" : "square"
  tone.frequency.value = isRight ? 520 : 150
  volume.gain.setValueAtTime(isRight ? 0.08 : 0.05, audio.currentTime)
  volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.06)
  tone.connect(volume).connect(audio.destination)
  tone.start()
  tone.stop(audio.currentTime + 0.07)
}
