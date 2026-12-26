// Tanıtım videosuna ses efektleri ekler. Her ses görüntüdeki olayın bir kare sonrasına oturur
// (ışık sesten önce gelir). Zamanlar sahne.html'deki olaylarla aynıdır; sahne değişirse burası da değişir.
// Kullanım: node ses.mjs <ffmpeg.exe> <sfx klasörü> <video.mp4> [çıktı.mp4] [--muzik <dosya> --muzik-bas <sn>]
// --muzik-bas: parçanın videonun 0. saniyesine denk gelen anı. Kapanış vuruşu (27 sn) parçanın bir vuruşuna oturacak
// ve parçanın kendi bitişi videonun sonuna gelecek şekilde seçilir.
// Sesler HyperFrames eklentisiyle gelen Pixabay lisanslı efektlerdir (media-use/audio/assets/sfx);
// depoya kopyalanmaz.
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const argv = process.argv.slice(2);
function flag(name) { const i = argv.indexOf(name); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; }
const music = flag("--muzik"), musicStart = Number(flag("--muzik-bas") || 0);
const MUSIC_DB = -15;   // efektler müziğin birkaç dB üstünde kalsın
const [ffmpeg, sfxDir, video, out = video.replace(/\.mp4$/, "-sesli.mp4")] = argv;
if (!sfxDir || !video) { console.error("Kullanım: node ses.mjs <ffmpeg.exe> <sfx klasörü> <video.mp4> [çıktı.mp4]"); process.exit(1); }
const FRAME = 1 / 30;

// [saniye, ses, kazanç dB, hizalama]  hizalama: "onset" ilk güçlü vuruş, "peak" en güçlü an (yükselip vuran sesler)
const EVENTS = [
  [1.0, "whoosh-short", -6], [1.45, "sparkle", -12], [1.85, "pop", -6],          // kapak açılır, yaprak, LezzetPOS yazısı
  [3.7, "click-soft", -4], [4.2, "key-press", -4], [4.7, "click-soft", -4],      // Sipariş. Mutfak. Kasa.
  [7.0, "whoosh", -14], [12.5, "whoosh-short", -14], [17.5, "whoosh", -16], [22.5, "whoosh-short", -14], // sahne geçişleri
  [8.0, "click", -6], [8.6, "click-soft", -4], [9.05, "click", -6], [9.55, "click-soft", -4],           // ürünlere dokunuş
  [10.75, "click", -4], [10.9, "pop", -10],                                       // Mutfağa gönder, bildirim balonu
  [13.5, "pop", -12], [14.0, "pop", -12], [14.5, "pop", -12],                     // mutfak işaretler
  [15.0, "chime", -10], [15.5, "notification", -4],                               // Hazır, garsonun telefonu
  [18.0, "click", -6], [19.0, "click", -6], [20.2, "click", -6], [20.35, "ping", -10], // masa, Ödeme Al, 1.200 ₺, para üstü
  [24.2, "whoosh-short", -18],                                                    // ciro sayfası aşağı kayar
  [26.6, "whoosh-short", -10], [27.0, "impact-bass-2", -4, "peak"], [28.1, "pop", -8], // kapanış: logo, yazı, deneme düğmesi
];

// Bir sesin hizalama anını bulur: dosyayı 48 kHz tek kanal ham veriye çevirip tepeye bakar
const cache = {};
function anchor(name, mode) {
  const key = name + mode;
  if (key in cache) return cache[key];
  const r = spawnSync(ffmpeg, ["-v", "error", "-i", resolve(sfxDir, name + ".mp3"), "-ac", "1", "-ar", "48000", "-f", "f32le", "-"], { maxBuffer: 1 << 28 });
  const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
  let max = 0, peakAt = 0;
  for (let i = 0; i < pcm.length; i++) { const a = Math.abs(pcm[i]); if (a > max) { max = a; peakAt = i; } }
  let onset = 0;
  if (mode === "peak") onset = peakAt;
  else for (let i = 0; i < pcm.length; i++) if (Math.abs(pcm[i]) >= max * 0.5) { onset = i; break; }
  return (cache[key] = onset / 48000);
}

const args = ["-y", "-v", "error", "-i", video];
const chains = [];
EVENTS.forEach(([t, name, db, mode = "onset"], i) => {
  args.push("-i", resolve(sfxDir, name + ".mp3"));
  const start = t + FRAME - anchor(name, mode);
  const cut = start < 0 ? -start : 0;                 // sesin başı videonun başından önceye düşerse kırp
  const delay = Math.max(0, Math.round(start * 1000));
  chains.push(`[${i + 1}:a]atrim=start=${cut.toFixed(3)},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,volume=${db}dB,adelay=${delay}|${delay}[a${i}]`);
});
let inputs = EVENTS.length;
if (music) {
  args.push("-ss", String(musicStart), "-t", "30", "-i", resolve(music));
  chains.push(`[${EVENTS.length + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume=${MUSIC_DB}dB,afade=t=in:d=0.4,afade=t=out:st=28.3:d=1.7[a${inputs}]`);
  inputs++;
}
const mix = Array.from({ length: inputs }, (_, i) => `[a${i}]`).join("") +
  `amix=inputs=${inputs}:normalize=0:duration=longest,apad,atrim=0:30,loudnorm=I=-16:TP=-1.5:LRA=11[mix]`;
args.push("-filter_complex", chains.join(";") + ";" + mix, "-map", "0:v", "-map", "[mix]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", out);
const r = spawnSync(ffmpeg, args, { stdio: "inherit" });
if (r.status !== 0) process.exit(r.status);
console.log(out);
