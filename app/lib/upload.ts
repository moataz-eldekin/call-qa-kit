/** What kind of audio a file is, from its first bytes. The name and the type that the browser sends are not trusted. */
export function sniffAudio(b: Buffer): { ext: string; mime: string } | "m4a" | undefined {
  const at = (from: number, text: string) => b.subarray(from, from + text.length).toString("latin1") === text;
  if (at(0, "RIFF") && at(8, "WAVE")) return { ext: "wav", mime: "audio/wav" };
  if (at(0, "ID3") || (b.length > 2 && b[0] === 0xff && (b[1] & 0xe6) === 0xe2)) return { ext: "mp3", mime: "audio/mpeg" };
  if (at(0, "fLaC")) return { ext: "flac", mime: "audio/flac" };
  if (at(0, "OggS")) return { ext: "ogg", mime: "audio/ogg" };
  if (b.length > 4 && b.readUInt32BE(0) === 0x1a45dfa3) return { ext: "webm", mime: "audio/webm" };
  if (at(4, "ftyp")) return "m4a";
  return undefined;
}
