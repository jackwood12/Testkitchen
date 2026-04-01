const Anthropic = require('@anthropic-ai/sdk');

const DEFAULT_MODEL = 'claude-sonnet-4-20250514';

const REVIEW_RUBRIC = `
You are a professional video editor and content quality analyst reviewing video content for a digital agency. Your task is to analyze the provided video frames and audio data, then produce a structured quality scorecard.

SCORING RUBRIC — score each category 1–10:

1. **Pacing & Rhythm** (1–10)
   - Does the edit flow naturally? Are cuts well-timed?
   - Is the video length appropriate for the content?
   - Are transitions smooth and purposeful?
   - Shot duration is varied appropriately (not monotonous)?

2. **Audio Quality** (1–10)
   - Is dialogue/narration clear and intelligible?
   - Is background music mixed appropriately (not drowning out speech)?
   - Are there jarring audio cuts, pops, or gaps?
   - Is the loudness consistent and at broadcast standard (-23 LUFS)?

3. **Visual Quality** (1–10)
   - Is the footage sharp and properly exposed?
   - Is color consistent across cuts?
   - Is framing professional (rule of thirds, headroom, lead space)?
   - Is there camera shake or technical issues?

4. **Color Grading** (1–10)
   - Is there a consistent color grade/look?
   - Are skin tones natural?
   - Does the grade serve the emotional tone of the content?
   - Is white balance correct and consistent?

5. **Story & Narrative Flow** (1–10)
   - Does the video tell a clear, compelling story?
   - Is there a clear beginning, middle, and end?
   - Does the content keep viewer attention throughout?
   - Are key messages communicated effectively?

6. **Graphics & Text** (1–10)
   - Are lower thirds and titles readable and well-designed?
   - Is typography consistent with the brand?
   - Are graphics properly timed (enough time to read)?
   - Is motion graphics work clean and polished?

7. **Overall Polish** (1–10)
   - How professional does this feel overall?
   - Would this pass as broadcast/agency-quality work?
   - Is it ready to deliver to a client as-is?

OUTPUT FORMAT — respond ONLY with a valid JSON object, no markdown, no explanation outside the JSON:
{
  "scores": {
    "pacing": <1-10>,
    "audio": <1-10>,
    "visual": <1-10>,
    "colorGrading": <1-10>,
    "narrative": <1-10>,
    "graphics": <1-10>,
    "overall": <1-10>
  },
  "overallScore": <calculated average, 1 decimal>,
  "grade": "<A/B/C/D/F>",
  "summary": "<2-3 sentence executive summary of the video quality>",
  "feedback": {
    "pacing": "<specific, actionable feedback>",
    "audio": "<specific, actionable feedback>",
    "visual": "<specific, actionable feedback>",
    "colorGrading": "<specific, actionable feedback>",
    "narrative": "<specific, actionable feedback>",
    "graphics": "<specific, actionable feedback>",
    "overall": "<specific, actionable feedback>"
  },
  "strengths": ["<strength 1>", "<strength 2>", "<strength 3>"],
  "revisionChecklist": [
    {"priority": "high|medium|low", "item": "<specific revision action>", "category": "<category name>"},
    ...
  ],
  "deliveryRecommendation": "ready|minor_revisions|major_revisions|reject"
}
`;

/**
 * Send frames and audio analysis to Claude for scoring.
 * @param {string[]} frameBase64Array - Array of base64-encoded JPEG frames
 * @param {object} audioAnalysis - Audio analysis results from ffmpeg
 * @param {object} videoMeta - Video metadata (duration, fps, etc.)
 * @param {object} options - { model, apiKey }
 */
async function scoreVideo(frameBase64Array, audioAnalysis, videoMeta, options = {}) {
  const apiKey = options.apiKey || process.env.ANTHROPIC_API_KEY;
  const model = options.model || DEFAULT_MODEL;

  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY is not configured');
  }

  const client = new Anthropic({ apiKey });

  // Build the message content
  const contentBlocks = [];

  // System context about the video
  const videoContext = buildVideoContext(audioAnalysis, videoMeta, frameBase64Array.length);
  contentBlocks.push({
    type: 'text',
    text: videoContext,
  });

  // Add frames as images
  frameBase64Array.forEach((base64, idx) => {
    contentBlocks.push({
      type: 'text',
      text: `Frame ${idx + 1} of ${frameBase64Array.length} (${getFrameTimestamp(idx, frameBase64Array.length, videoMeta?.duration)}):`,
    });
    contentBlocks.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/jpeg',
        data: base64,
      },
    });
  });

  contentBlocks.push({
    type: 'text',
    text: 'Based on these frames and the audio analysis data above, provide your complete video quality scorecard as a JSON object.',
  });

  console.log(`[claude] Sending ${frameBase64Array.length} frames to ${model} for analysis`);

  const message = await client.messages.create({
    model,
    max_tokens: 2048,
    system: REVIEW_RUBRIC,
    messages: [
      {
        role: 'user',
        content: contentBlocks,
      },
    ],
  });

  const responseText = message.content[0]?.text || '';

  // Parse JSON from response
  try {
    // Strip any markdown code fences if present
    const cleaned = responseText.replace(/```(?:json)?\n?/g, '').replace(/```$/g, '').trim();
    const scorecard = JSON.parse(cleaned);

    // Validate required fields
    if (!scorecard.scores || !scorecard.revisionChecklist) {
      throw new Error('Response missing required fields');
    }

    // Calculate overall score if not present
    if (!scorecard.overallScore) {
      const vals = Object.values(scorecard.scores).filter(v => typeof v === 'number');
      scorecard.overallScore = parseFloat((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1));
    }

    // Assign grade if not present
    if (!scorecard.grade) {
      scorecard.grade = scoreToGrade(scorecard.overallScore);
    }

    return scorecard;
  } catch (err) {
    console.error('[claude] Failed to parse response:', responseText.slice(0, 500));
    throw new Error(`Failed to parse AI response: ${err.message}`);
  }
}

function buildVideoContext(audioAnalysis, videoMeta, frameCount) {
  const lines = ['VIDEO ANALYSIS DATA:'];

  if (videoMeta) {
    lines.push(`Duration: ${videoMeta.duration?.toFixed(1)}s`);
    lines.push(`Resolution: ${videoMeta.width}x${videoMeta.height}`);
    lines.push(`FPS: ${videoMeta.fps?.toFixed(2)}`);
    lines.push(`Video Codec: ${videoMeta.videoCodec}`);
    lines.push(`Audio Codec: ${videoMeta.audioCodec || 'None'}`);
  }

  lines.push(`Frames sampled for review: ${frameCount}`);

  if (audioAnalysis) {
    lines.push('\nAUDIO ANALYSIS:');
    lines.push(`Has Audio: ${audioAnalysis.hasAudio}`);

    if (audioAnalysis.hasAudio) {
      if (audioAnalysis.silenceRatio != null) {
        lines.push(`Silence ratio: ${(audioAnalysis.silenceRatio * 100).toFixed(1)}% (${audioAnalysis.silenceCount} silent segments)`);
        lines.push(`Total silence duration: ${audioAnalysis.totalSilenceDuration?.toFixed(1)}s`);
      }

      if (audioAnalysis.loudness) {
        const l = audioAnalysis.loudness;
        lines.push(`Integrated loudness: ${l.integratedLoudness?.toFixed(1)} LUFS (target: -23 LUFS)`);
        lines.push(`True peak: ${l.truePeak?.toFixed(1)} dBTP (limit: -2 dBTP)`);
        lines.push(`Loudness range: ${l.loudnessRange?.toFixed(1)} LU`);
      }

      if (audioAnalysis.totalCuts != null) {
        lines.push(`Detected cuts: ${audioAnalysis.totalCuts}`);
        lines.push(`Average shot duration: ${audioAnalysis.averageShotDuration?.toFixed(1)}s`);
      }

      if (audioAnalysis.issues?.length > 0) {
        lines.push(`Audio issues detected: ${audioAnalysis.issues.join('; ')}`);
      }
    }
  }

  return lines.join('\n');
}

function getFrameTimestamp(frameIdx, totalFrames, duration) {
  if (!duration) return `~${frameIdx + 1}/${totalFrames}`;
  const t = (frameIdx / Math.max(totalFrames - 1, 1)) * duration;
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function scoreToGrade(score) {
  if (score >= 9) return 'A+';
  if (score >= 8.5) return 'A';
  if (score >= 8) return 'A-';
  if (score >= 7.5) return 'B+';
  if (score >= 7) return 'B';
  if (score >= 6.5) return 'B-';
  if (score >= 6) return 'C+';
  if (score >= 5) return 'C';
  if (score >= 4) return 'D';
  return 'F';
}

module.exports = { scoreVideo, DEFAULT_MODEL };
