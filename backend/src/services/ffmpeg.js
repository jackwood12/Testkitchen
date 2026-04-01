const { execSync, spawn } = require('child_process');
const fs = require('fs-extra');
const path = require('path');

// Resolve ffmpeg binary: prefer system ffmpeg, fall back to ffmpeg-static
function resolveFfmpegPath() {
  // 1. System ffmpeg in PATH
  try {
    execSync('ffmpeg -version', { stdio: 'pipe' });
    return 'ffmpeg';
  } catch { /* not found in PATH */ }

  // 2. ffmpeg-static package binary
  try {
    const staticPath = require('ffmpeg-static');
    if (staticPath && fs.existsSync(staticPath)) {
      return staticPath;
    }
  } catch { /* package not installed or binary missing */ }

  return null;
}

function resolveFfprobePath() {
  // 1. System ffprobe
  try {
    execSync('ffprobe -version', { stdio: 'pipe' });
    return 'ffprobe';
  } catch { /* not in PATH */ }

  // 2. Same dir as ffmpeg-static (ffprobe usually ships alongside)
  try {
    const staticFfmpeg = require('ffmpeg-static');
    if (staticFfmpeg) {
      const probePath = staticFfmpeg.replace('ffmpeg', 'ffprobe');
      if (fs.existsSync(probePath)) return probePath;
    }
  } catch { /* ignore */ }

  return 'ffprobe'; // best effort
}

const FFMPEG_PATH = resolveFfmpegPath();
const FFPROBE_PATH = resolveFfprobePath();

if (FFMPEG_PATH) {
  console.log(`[ffmpeg] Using binary: ${FFMPEG_PATH}`);
} else {
  console.warn('[ffmpeg] No ffmpeg binary found — video processing will be skipped');
}

/**
 * Check if FFmpeg is available.
 */
function isFFmpegAvailable() {
  return FFMPEG_PATH !== null;
}

/**
 * Get video duration and metadata using ffprobe.
 */
function getVideoMetadata(videoPath) {
  return new Promise((resolve, reject) => {
    const args = [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      videoPath,
    ];
    try {
      const output = execSync(`"${FFPROBE_PATH}" ${args.map(a => `"${a}"`).join(' ')}`, { stdio: 'pipe' }).toString();
      const data = JSON.parse(output);
      const videoStream = data.streams?.find(s => s.codec_type === 'video');
      const audioStream = data.streams?.find(s => s.codec_type === 'audio');
      const format = data.format;

      resolve({
        duration: parseFloat(format?.duration || 0),
        bitrate: parseInt(format?.bit_rate || 0),
        size: parseInt(format?.size || 0),
        videoCodec: videoStream?.codec_name,
        audioCodec: audioStream?.codec_name,
        width: videoStream?.width,
        height: videoStream?.height,
        fps: videoStream ? evalFraction(videoStream.r_frame_rate) : null,
        sampleRate: audioStream ? parseInt(audioStream.sample_rate) : null,
        channels: audioStream?.channels,
        hasAudio: !!audioStream,
      });
    } catch (err) {
      reject(new Error(`Failed to read video metadata: ${err.message}`));
    }
  });
}

function evalFraction(frac) {
  if (!frac) return null;
  const [num, den] = frac.split('/').map(Number);
  return den ? num / den : num;
}

/**
 * Extract key frames using scene-change detection + uniform sampling.
 * Returns array of absolute paths to extracted JPEG frames.
 */
async function extractKeyFrames(videoPath, outputDir, maxFrames = 8) {
  if (!FFMPEG_PATH) throw new Error('FFmpeg not available');
  await fs.ensureDir(outputDir);

  const meta = await getVideoMetadata(videoPath);
  const duration = meta.duration;

  if (duration === 0) {
    throw new Error('Video has zero duration — cannot extract frames');
  }

  // Strategy: scene-change frames, capped at maxFrames
  const sceneFramesDir = path.join(outputDir, 'scene');
  await fs.ensureDir(sceneFramesDir);

  // First pass: scene-change detection (threshold 0.25 = moderate change)
  await new Promise((resolve, reject) => {
    const args = [
      '-i', videoPath,
      '-vf', `select='gt(scene,0.25)',setpts=N/TB`,
      '-vsync', 'vfr',
      '-frames:v', String(maxFrames * 3),
      '-q:v', '3',
      '-f', 'image2',
      path.join(sceneFramesDir, 'frame_%04d.jpg'),
    ];
    const proc = spawn(FFMPEG_PATH, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    proc.stderr.on('data', () => {});
    proc.on('close', () => resolve());
    proc.on('error', reject);
  });

  let sceneFrames = (await fs.readdir(sceneFramesDir))
    .filter(f => f.endsWith('.jpg'))
    .map(f => path.join(sceneFramesDir, f));

  let finalFrames;

  if (sceneFrames.length >= 4) {
    finalFrames = subsample(sceneFrames, maxFrames);
  } else {
    // Uniform sampling: 1 frame per N seconds
    const uniformDir = path.join(outputDir, 'uniform');
    await fs.ensureDir(uniformDir);
    const interval = Math.max(1, Math.floor(duration / maxFrames));

    await new Promise((resolve, reject) => {
      const args = [
        '-i', videoPath,
        '-vf', `fps=1/${interval}`,
        '-q:v', '3',
        '-f', 'image2',
        path.join(uniformDir, 'frame_%04d.jpg'),
      ];
      const proc = spawn(FFMPEG_PATH, args, { stdio: 'ignore' });
      proc.on('close', resolve);
      proc.on('error', reject);
    });

    const uniformFrames = (await fs.readdir(uniformDir))
      .filter(f => f.endsWith('.jpg'))
      .map(f => path.join(uniformDir, f));

    finalFrames = subsample(uniformFrames, maxFrames);
  }

  console.log(`[ffmpeg] Extracted ${finalFrames.length} key frames from ${duration.toFixed(1)}s video`);
  return finalFrames;
}

function subsample(arr, max) {
  if (arr.length <= max) return arr;
  const step = arr.length / max;
  const result = [];
  for (let i = 0; i < max; i++) {
    result.push(arr[Math.floor(i * step)]);
  }
  return result;
}

/**
 * Analyze audio: silence detection, loudness (EBU R128), cut frequency.
 */
async function analyzeAudio(videoPath) {
  if (!FFMPEG_PATH) {
    return {
      hasAudio: false,
      silenceRatio: null,
      loudness: null,
      cutFrequency: null,
      issues: ['FFmpeg not available — audio analysis skipped'],
    };
  }

  const meta = await getVideoMetadata(videoPath);

  if (!meta.hasAudio) {
    return {
      hasAudio: false,
      silenceRatio: null,
      loudness: null,
      cutFrequency: null,
      issues: ['No audio track detected'],
    };
  }

  const results = { hasAudio: true, issues: [] };

  // 1. Silence detection
  try {
    const silenceOutput = execSync(
      `"${FFMPEG_PATH}" -i "${videoPath}" -af silencedetect=noise=-50dB:d=0.3 -f null - 2>&1`,
      { timeout: 120000 }
    ).toString();

    const silenceStartMatches = silenceOutput.match(/silence_start: ([\d.]+)/g) || [];
    const silenceDurationMatches = silenceOutput.match(/silence_duration: ([\d.]+)/g) || [];

    const totalSilence = silenceDurationMatches.reduce((sum, m) => {
      return sum + parseFloat(m.replace('silence_duration: ', ''));
    }, 0);

    results.silenceCount = silenceStartMatches.length;
    results.totalSilenceDuration = totalSilence;
    results.silenceRatio = meta.duration > 0 ? totalSilence / meta.duration : 0;

    if (results.silenceRatio > 0.3) {
      results.issues.push(`High silence ratio: ${(results.silenceRatio * 100).toFixed(1)}% of video is silent`);
    }
  } catch (err) {
    console.warn('[ffmpeg] Silence detection failed:', err.message);
    results.silenceRatio = null;
  }

  // 2. Loudness analysis (EBU R128)
  try {
    const loudnessOutput = execSync(
      `"${FFMPEG_PATH}" -i "${videoPath}" -filter:a loudnorm=I=-23:TP=-2:LRA=7:print_format=json -f null - 2>&1`,
      { timeout: 120000 }
    ).toString();

    const jsonMatch = loudnessOutput.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
    if (jsonMatch) {
      const loudnessData = JSON.parse(jsonMatch[0]);
      results.loudness = {
        integratedLoudness: parseFloat(loudnessData.input_i),
        truePeak: parseFloat(loudnessData.input_tp),
        loudnessRange: parseFloat(loudnessData.input_lra),
        threshold: parseFloat(loudnessData.input_thresh),
      };

      const il = results.loudness.integratedLoudness;
      if (il < -28) results.issues.push(`Audio is too quiet (${il.toFixed(1)} LUFS, target: -23 LUFS)`);
      if (il > -14) results.issues.push(`Audio is too loud (${il.toFixed(1)} LUFS, target: -23 LUFS)`);
      if (results.loudness.truePeak > -1) results.issues.push(`True peak clipping detected (${results.loudness.truePeak.toFixed(1)} dBTP)`);
    }
  } catch (err) {
    console.warn('[ffmpeg] Loudness analysis failed:', err.message);
    results.loudness = null;
  }

  // 3. Cut frequency (scene change rate)
  try {
    const sceneOutput = execSync(
      `"${FFMPEG_PATH}" -i "${videoPath}" -vf "select='gt(scene,0.3)',metadata=print" -f null - 2>&1`,
      { timeout: 120000 }
    ).toString();

    const cuts = (sceneOutput.match(/scene_score=([\d.]+)/g) || []).length;
    results.cutFrequency = meta.duration > 0 ? cuts / meta.duration : 0;
    results.totalCuts = cuts;
    results.averageShotDuration = cuts > 0 ? meta.duration / cuts : meta.duration;

    if (results.averageShotDuration < 1.5) {
      results.issues.push(`Very fast cutting: average shot duration ${results.averageShotDuration.toFixed(1)}s`);
    }
  } catch (err) {
    console.warn('[ffmpeg] Cut frequency analysis failed:', err.message);
    results.cutFrequency = null;
  }

  results.duration = meta.duration;
  results.sampleRate = meta.sampleRate;
  results.channels = meta.channels;

  return results;
}

/**
 * Read a frame file and return base64-encoded JPEG.
 */
async function frameToBase64(framePath) {
  const buffer = await fs.readFile(framePath);
  return buffer.toString('base64');
}

module.exports = {
  isFFmpegAvailable,
  getVideoMetadata,
  extractKeyFrames,
  analyzeAudio,
  frameToBase64,
};
