// Measured speech windows and audio envelopes for edit gates.
// Lesson → gate (2026-10-02): cut points came from times written in the prompt while the model
// spoke later, and a shell-built ffmpeg filter sent the wrong audio. Every cut and every rendered
// segment is now checked against audio measured from the actual files, never against declared times.
import { spawnSync } from "node:child_process";

export const SAMPLE_RATE = 16000;
export const WINDOW_SECONDS = 0.05;

// Mono float PCM of the first audio stream, optionally limited to [start, end).
export function decodeMono(file, { start, end, filter } = {}) {
  const args = ["-v", "error", "-nostdin"];
  if (Number.isFinite(start)) args.push("-ss", String(start));
  args.push("-i", file);
  if (Number.isFinite(start) && Number.isFinite(end)) args.push("-t", String(end - start));
  if (filter) args.push("-af", filter);
  args.push("-map", "0:a:0", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "f32le", "-");
  const result = spawnSync("ffmpeg", args, { maxBuffer: 512 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`ffmpeg could not decode audio from ${file}: ${String(result.stderr || result.error?.message || "").trim()}`);
  const bytes = result.stdout;
  return new Float32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 4));
}

// RMS level (dBFS) per fixed window.
export function envelopeDb(samples, windowSeconds = WINDOW_SECONDS) {
  const size = Math.max(1, Math.round(SAMPLE_RATE * windowSeconds));
  const out = [];
  for (let i = 0; i < samples.length; i += size) {
    let sum = 0;
    const end = Math.min(samples.length, i + size);
    for (let j = i; j < end; j += 1) sum += samples[j] * samples[j];
    out.push(20 * Math.log10(Math.sqrt(sum / Math.max(1, end - i)) + 1e-9));
  }
  return out;
}

function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))];
}

// Energy-based speech regions. Threshold sits above the clip's own floor so steady ambience and
// soft foley stay out; short gaps between phrases merge so a sentence counts as one region.
// Energy cannot tell speech from a loud effect: treat a region as "do not cut here", not as proof of words.
export function speechRegions(samples, { minDb = -38, aboveFloorDb = 10, mergeGapSeconds = 0.35, minRegionSeconds = 0.15 } = {}) {
  const env = envelopeDb(samples);
  if (!env.length) return { floorDb: null, thresholdDb: null, regions: [] };
  const floorDb = percentile(env, 0.2);
  const thresholdDb = Math.max(minDb, floorDb + aboveFloorDb);
  const regions = [];
  let open = null;
  env.forEach((db, index) => {
    const t = index * WINDOW_SECONDS;
    if (db >= thresholdDb) {
      if (open && t - open.end <= mergeGapSeconds) open.end = t + WINDOW_SECONDS;
      else { if (open) regions.push(open); open = { start: t, end: t + WINDOW_SECONDS }; }
    }
  });
  if (open) regions.push(open);
  const duration = samples.length / SAMPLE_RATE;
  return {
    floorDb: round(floorDb),
    thresholdDb: round(thresholdDb),
    regions: regions
      .filter((r) => r.end - r.start >= minRegionSeconds)
      .map((r) => ({ start: round(r.start), end: round(Math.min(duration, r.end)) })),
  };
}

// Zero-crossing rate per window: a cheap brightness/pitch fingerprint. Two sources whose loudness
// shapes happen to coincide still differ here, so a swapped source is not accepted on envelope alone.
export function zcrProfile(samples, windowSeconds = WINDOW_SECONDS) {
  const size = Math.max(1, Math.round(SAMPLE_RATE * windowSeconds));
  const out = [];
  for (let i = 0; i < samples.length; i += size) {
    let crossings = 0;
    const end = Math.min(samples.length, i + size);
    for (let j = i + 1; j < end; j += 1) if ((samples[j - 1] >= 0) !== (samples[j] >= 0)) crossings += 1;
    out.push(crossings / Math.max(1, end - i - 1));
  }
  return out;
}

// Mean absolute ZCR difference over the louder windows (quiet windows are dominated by noise).
export function zcrDistance(aSamples, bSamples, aEnvDb, bEnvDb) {
  const za = zcrProfile(aSamples), zb = zcrProfile(bSamples);
  const n = Math.min(za.length, zb.length, aEnvDb.length, bEnvDb.length);
  const peak = Math.max(...bEnvDb.slice(0, n));
  let sum = 0, count = 0;
  for (let i = 0; i < n; i += 1) if (bEnvDb[i] > peak - 15) { sum += Math.abs(za[i] - zb[i]); count += 1; }
  return count ? round(sum / count, 4) : 0;
}

// Pearson correlation of two linear RMS envelopes; returns the best lag within ±maxLag windows.
export function envelopeMatch(a, b, maxLag = 2) {
  const lin = (env) => env.map((db) => 10 ** (db / 20));
  const x = lin(a), y = lin(b);
  let best = { correlation: -1, lag: 0 };
  for (let lag = -maxLag; lag <= maxLag; lag += 1) {
    const pairs = [];
    for (let i = 0; i < x.length; i += 1) if (i + lag >= 0 && i + lag < y.length) pairs.push([x[i], y[i + lag]]);
    if (pairs.length < 4) continue;
    const mx = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
    const my = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
    let sxy = 0, sxx = 0, syy = 0;
    for (const [p, q] of pairs) { sxy += (p - mx) * (q - my); sxx += (p - mx) ** 2; syy += (q - my) ** 2; }
    const correlation = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
    if (correlation > best.correlation) best = { correlation: round(correlation, 3), lag };
  }
  return best;
}

// A cut point inside a speech region (with padding) truncates a line.
export function cutInsideSpeech(t, regions, padSeconds) {
  return regions.find((r) => t > r.start - padSeconds && t < r.end + padSeconds) ?? null;
}

export function round(value, digits = 2) {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
