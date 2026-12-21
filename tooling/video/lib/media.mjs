import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

export function runCommand(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...(options.env || {}) },
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: options.stdio || "pipe"
  });
  const status = Number.isInteger(result.status) ? result.status : 1;
  const output = {
    status,
    stdout: result.stdout || "",
    stderr: result.stderr || result.error?.message || ""
  };
  if (options.required && status !== 0) {
    throw new Error([
      `Command failed with exit ${status}: ${command} ${args.join(" ")}`,
      output.stdout,
      output.stderr
    ].filter(Boolean).join("\n"));
  }
  return output;
}

function parseRate(value) {
  const [numerator, denominator] = String(value || "").split("/").map(Number);
  if (!Number.isFinite(numerator)) return 0;
  if (!Number.isFinite(denominator) || denominator === 0) return numerator;
  return numerator / denominator;
}

export function probeMedia(filePath) {
  const result = runCommand("ffprobe", [
    "-v", "error",
    "-show_streams",
    "-show_format",
    "-of", "json",
    filePath
  ], { required: true });
  const payload = JSON.parse(result.stdout || "{}");
  const video = payload.streams?.find((stream) => stream.codec_type === "video") || {};
  const audio = payload.streams?.find((stream) => stream.codec_type === "audio") || {};
  return {
    video: {
      codec: String(video.codec_name || ""),
      profile: String(video.profile || ""),
      width: Number(video.width || 0),
      height: Number(video.height || 0),
      fps: parseRate(video.r_frame_rate),
      pixFmt: String(video.pix_fmt || ""),
      colorRange: String(video.color_range || ""),
      colorSpace: String(video.color_space || ""),
      colorTransfer: String(video.color_transfer || ""),
      colorPrimaries: String(video.color_primaries || ""),
      bitRate: Number(video.bit_rate || 0)
    },
    audio: {
      codec: String(audio.codec_name || ""),
      sampleRate: Number(audio.sample_rate || 0),
      channels: Number(audio.channels || 0),
      bitRate: Number(audio.bit_rate || 0)
    },
    format: {
      durationSeconds: Number(payload.format?.duration || 0),
      bitRate: Number(payload.format?.bit_rate || 0)
    }
  };
}

function summaryNumber(text, pattern, label, allowNegativeInfinity = false) {
  const match = text.match(pattern);
  if (allowNegativeInfinity && match?.[1] === "-inf") return -Infinity;
  const value = Number(match?.[1]);
  if (!Number.isFinite(value)) throw new Error(`Unable to parse ${label} from ebur128 output.`);
  return value;
}

export function parseEbur128Summary(stderr) {
  const summaryIndex = stderr.lastIndexOf("Summary:");
  if (summaryIndex < 0) throw new Error("Unable to find ebur128 summary.");
  const summary = stderr.slice(summaryIndex);
  // MF-RENDER-021: digital silence has no finite peak. Keep that measurement;
  // the flag preserves its meaning when JSON serializes -Infinity as null.
  const truePeakDbtp = summaryNumber(summary, /\bPeak:\s*(-?\d+(?:\.\d+)?|-inf)\s+dBFS/, "true peak", true);
  return {
    integratedLufs: summaryNumber(summary, /\bI:\s*(-?\d+(?:\.\d+)?)\s+LUFS/, "integrated loudness"),
    lraLu: summaryNumber(summary, /\bLRA:\s*(-?\d+(?:\.\d+)?)\s+LU/, "loudness range"),
    truePeakDbtp,
    ...(truePeakDbtp === -Infinity ? {truePeakIsSilent: true} : {})
  };
}

export function measureLoudness(filePath) {
  const result = runCommand("ffmpeg", [
    "-hide_banner",
    "-nostats",
    "-i", filePath,
    "-filter_complex", "ebur128=peak=true",
    "-f", "null",
    "-"
  ], { required: true });
  return parseEbur128Summary(result.stderr);
}

export function classifyAudio(metrics, profile) {
  if (!profile.audio) return { status: "pass", issues: [] };
  const issues = [];
  let status = "pass";
  const fail = (message) => { status = "fail"; issues.push(message); };
  const warn = (message) => { if (status !== "fail") status = "warn"; issues.push(message); };
  const target = profile.audio;
  if (metrics.integratedLufs < target.failLufsMin || metrics.integratedLufs > target.failLufsMax) {
    fail(`integrated loudness ${metrics.integratedLufs} LUFS is outside ${target.failLufsMin}..${target.failLufsMax}`);
  } else if (metrics.integratedLufs < target.warnLufsMin || metrics.integratedLufs > target.warnLufsMax) {
    warn(`integrated loudness ${metrics.integratedLufs} LUFS is outside ${target.warnLufsMin}..${target.warnLufsMax}`);
  }
  if (metrics.truePeakDbtp > target.failTruePeakDbtp) {
    fail(`true peak ${metrics.truePeakDbtp} dBTP exceeds ${target.failTruePeakDbtp}`);
  } else if (metrics.truePeakDbtp > target.warnTruePeakDbtp) {
    warn(`true peak ${metrics.truePeakDbtp} dBTP exceeds ${target.warnTruePeakDbtp}`);
  }
  if (metrics.lraLu > target.failLraMax) {
    fail(`LRA ${metrics.lraLu} LU exceeds ${target.failLraMax}`);
  } else if (metrics.lraLu > target.warnLraMax) {
    warn(`LRA ${metrics.lraLu} LU exceeds ${target.warnLraMax}`);
  }
  return { status, issues };
}

export function classifyVideo(probe, variant) {
  const issues = [];
  const fail = (message) => issues.push(message);
  if (!probe.video.codec) fail("missing video stream");
  if (!probe.audio.codec) fail("missing audio stream");
  if (probe.video.width !== variant.format.w || probe.video.height !== variant.format.h) {
    fail(`dimensions ${probe.video.width}x${probe.video.height} do not match ${variant.format.w}x${variant.format.h}`);
  }
  if (Math.abs(probe.video.fps - variant.format.fps) > 0.01) {
    fail(`fps ${probe.video.fps} does not match ${variant.format.fps}`);
  }
  if (probe.video.codec !== "h264") fail(`video codec ${probe.video.codec || "missing"} is not h264`);
  if (probe.video.profile !== "High") fail(`H.264 profile ${probe.video.profile || "missing"} is not High`);
  if (probe.video.pixFmt !== "yuv420p") fail(`pixel format ${probe.video.pixFmt || "missing"} is not yuv420p`);
  if (probe.video.colorSpace !== "bt709") fail(`color space ${probe.video.colorSpace || "missing"} is not bt709`);
  if (probe.video.colorRange !== "tv") fail(`color range ${probe.video.colorRange || "missing"} is not tv`);
  if (probe.video.colorTransfer !== "bt709") fail(`color transfer ${probe.video.colorTransfer || "missing"} is not bt709`);
  if (probe.video.colorPrimaries !== "bt709") fail(`color primaries ${probe.video.colorPrimaries || "missing"} is not bt709`);
  if (probe.audio.codec !== "aac") fail(`audio codec ${probe.audio.codec || "missing"} is not aac`);
  if (probe.audio.sampleRate !== 48000) fail(`audio sample rate ${probe.audio.sampleRate} is not 48000`);
  if (probe.audio.channels !== 2) fail(`audio channels ${probe.audio.channels} is not stereo`);
  return { status: issues.length ? "fail" : "pass", issues };
}

function parseLoudnormJson(stderr) {
  const matches = [...stderr.matchAll(/\{\s*"input_i"[\s\S]*?"target_offset"\s*:\s*"[^"]+"\s*\}/g)];
  if (!matches.length) throw new Error("Unable to parse loudnorm first-pass JSON.");
  return JSON.parse(matches.at(-1)[0]);
}

export function shouldRunCorrectivePass(classification) {
  return classification?.status === "warn";
}

function normalizeOnce(inputPath, outputPath, target) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  if (fs.existsSync(outputPath)) throw new Error(`Normalization output already exists: ${outputPath}`);
  const firstFilter = [
    `I=${target.targetLufs}`,
    `LRA=${target.targetLra}`,
    `TP=${target.targetTruePeakDbtp}`,
    "print_format=json"
  ].join(":");
  const first = runCommand("ffmpeg", [
    "-hide_banner",
    "-nostats",
    "-i", inputPath,
    "-af", `loudnorm=${firstFilter}`,
    "-f", "null",
    "-"
  ], { required: true });
  const measured = parseLoudnormJson(first.stderr);
  const secondFilter = [
    `I=${target.targetLufs}`,
    `LRA=${target.targetLra}`,
    `TP=${target.targetTruePeakDbtp}`,
    `measured_I=${measured.input_i}`,
    `measured_LRA=${measured.input_lra}`,
    `measured_TP=${measured.input_tp}`,
    `measured_thresh=${measured.input_thresh}`,
    `offset=${measured.target_offset}`,
    "linear=true",
    "print_format=summary"
  ].join(":");
  runCommand("ffmpeg", [
    "-hide_banner",
    "-nostats",
    "-i", inputPath,
    "-map", "0:v:0",
    "-map", "0:a:0",
    "-c:v", "copy",
    "-af", `loudnorm=${secondFilter}`,
    "-c:a", "aac",
    "-b:a", "192k",
    "-ar", "48000",
    "-ac", "2",
    "-shortest",
    "-movflags", "+faststart",
    "-n",
    outputPath
  ], { required: true });
  return { outputPath, measured };
}

export function normalizeCandidate(inputPath, outputPath, profile) {
  if (!profile.audio) throw new Error(`Profile ${profile.name} has no audio target.`);
  if (fs.existsSync(outputPath)) throw new Error(`Normalization output already exists: ${outputPath}`);

  const archiveDir = path.join(path.dirname(outputPath), "_archive", "normalization-pass-1");
  const stamp = new Date().toISOString().replace(/[^0-9A-Za-z.-]+/g, "-");
  const firstOutput = path.join(archiveDir, `${stamp}-${path.basename(outputPath)}`);
  const firstPass = normalizeOnce(inputPath, firstOutput, profile.audio);
  const firstMetrics = measureLoudness(firstOutput);
  const firstClassification = classifyAudio(firstMetrics, profile);

  if (!shouldRunCorrectivePass(firstClassification)) {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    fs.renameSync(firstOutput, outputPath);
    return {
      ...firstPass,
      outputPath,
      firstMetrics,
      firstClassification,
      correctionApplied: false
    };
  }

  const corrected = normalizeOnce(firstOutput, outputPath, profile.audio);
  return {
    ...corrected,
    firstPass: firstOutput,
    firstMetrics,
    firstClassification,
    correctionApplied: true
  };
}

function frameName(index, timestamp) {
  return `frame-${String(index).padStart(3, "0")}-${Number(timestamp).toFixed(3)}.png`;
}

export function extractFrames(mediaPath, timestamps, outDir) {
  if (fs.existsSync(outDir)) throw new Error(`Evidence directory already exists: ${outDir}`);
  fs.mkdirSync(outDir, { recursive: true });
  return timestamps.map((timestamp, index) => {
    const framePath = path.join(outDir, frameName(index, timestamp));
    runCommand("ffmpeg", [
      "-hide_banner",
      "-loglevel", "error",
      "-ss", String(timestamp),
      "-i", mediaPath,
      "-frames:v", "1",
      "-n",
      framePath
    ], { required: true });
    return { timestamp: Number(timestamp), path: framePath };
  });
}

function parseSsim(stderr) {
  const matches = [...stderr.matchAll(/\bAll:([0-9.]+)/g)];
  const value = Number(matches.at(-1)?.[1]);
  if (!Number.isFinite(value)) throw new Error("Unable to parse FFmpeg SSIM result.");
  return value;
}

export function compareStaticFrames(baselineFiles, candidateFiles) {
  if (baselineFiles.length !== candidateFiles.length) {
    throw new Error("Static frame sets have different lengths.");
  }
  const results = baselineFiles.map((baseline, index) => {
    const candidate = candidateFiles[index];
    if (baseline.timestamp !== candidate.timestamp) {
      throw new Error(`Static frame timestamp mismatch at index ${index}.`);
    }
    const result = runCommand("ffmpeg", [
      "-hide_banner",
      "-nostats",
      "-i", baseline.path,
      "-i", candidate.path,
      "-lavfi", "ssim",
      "-f", "null",
      "-"
    ], { required: true });
    return {
      timestamp: baseline.timestamp,
      baseline: baseline.path,
      candidate: candidate.path,
      ssim: parseSsim(result.stderr)
    };
  });
  return {
    status: results.every((row) => row.ssim >= 0.995) ? "pass" : "visual-review-required",
    results
  };
}
