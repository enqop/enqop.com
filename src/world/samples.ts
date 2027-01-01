import type { Pace } from "./pace";

/**
 * The recordings: footsteps and knocks by Kenney (kenney.nl), and piano, vibraphone and marimba from the Versilian
 * Community Sample Library. Both are public domain (CC0). They are in the script, so they arrive with it.
 */
const files = import.meta.glob<string>("../assets/sounds/*.mp3", { eager: true, query: "?inline", import: "default" });

const bytes = (address: string) => {
  const text = atob(address.slice(address.indexOf(",") + 1));
  return Uint8Array.from(text, (letter) => letter.charCodeAt(0)).buffer;
};

/** All of them by name, such as `grass-0` or `piano-262`, where the number of an instrument is its pitch. */
export async function readSamples(context: BaseAudioContext, pace: Pace) {
  const samples = new Map<string, AudioBuffer>();
  for (const [path, address] of Object.entries(files)) {
    await pace();
    samples.set(path.slice(path.lastIndexOf("/") + 1, -4), await context.decodeAudioData(bytes(address)));
  }
  return samples;
}
