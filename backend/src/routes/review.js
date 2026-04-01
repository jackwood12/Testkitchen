const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs-extra');
const { v4: uuidv4 } = require('uuid');

const router = express.Router();

const { fetchReviewAsset, downloadAsset } = require('../services/frameio');
const { extractKeyFrames, analyzeAudio, frameToBase64, getVideoMetadata, isFFmpegAvailable } = require('../services/ffmpeg');
const { scoreVideo } = require('../services/claude');

/**
 * POST /api/review
 * Body: { reviewUrl: string, model?: string }
 * Returns: scorecard JSON
 */
router.post('/', async (req, res, next) => {
  const { reviewUrl, model } = req.body;

  if (!reviewUrl || typeof reviewUrl !== 'string') {
    return res.status(400).json({ error: 'reviewUrl is required' });
  }

  const sessionId = uuidv4();
  const workDir = path.join(os.tmpdir(), `chr-${sessionId}`);

  try {
    await fs.ensureDir(workDir);

    const apiToken = process.env.FRAMEIO_API_TOKEN;
    if (!apiToken) {
      return res.status(503).json({
        error: 'Frame.io API token not configured',
        hint: 'Set FRAMEIO_API_TOKEN in your .env file',
      });
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(503).json({
        error: 'Anthropic API key not configured',
        hint: 'Set ANTHROPIC_API_KEY in your .env file',
      });
    }

    // Step 1: Fetch asset info from Frame.io
    console.log(`[review:${sessionId}] Fetching Frame.io asset for: ${reviewUrl}`);
    const asset = await fetchReviewAsset(reviewUrl, apiToken);

    const videoExt = (asset.name || 'video').split('.').pop() || 'mp4';
    const videoPath = path.join(workDir, `source.${videoExt}`);

    // Step 2: Download the video
    console.log(`[review:${sessionId}] Downloading: ${asset.name}`);
    await downloadAsset(asset, videoPath);

    // Step 3: Get metadata
    let videoMeta = null;
    let audioAnalysis = null;
    let keyFrames = [];
    let frameBase64Array = [];

    if (isFFmpegAvailable()) {
      // Step 4: Extract frames & analyze audio in parallel
      console.log(`[review:${sessionId}] Extracting frames and analyzing audio`);
      const framesDir = path.join(workDir, 'frames');

      const [frames, audio, meta] = await Promise.all([
        extractKeyFrames(videoPath, framesDir, 8),
        analyzeAudio(videoPath),
        getVideoMetadata(videoPath),
      ]);

      keyFrames = frames;
      audioAnalysis = audio;
      videoMeta = meta;

      // Step 5: Convert frames to base64
      frameBase64Array = await Promise.all(keyFrames.map(frameToBase64));
      console.log(`[review:${sessionId}] ${frameBase64Array.length} frames ready`);
    } else {
      console.warn(`[review:${sessionId}] FFmpeg not available — proceeding without frames/audio`);
      audioAnalysis = { hasAudio: false, issues: ['FFmpeg not available — audio analysis skipped'] };
    }

    // Step 6: Score with Claude
    console.log(`[review:${sessionId}] Sending to Claude for scoring`);
    const scorecard = await scoreVideo(frameBase64Array, audioAnalysis, videoMeta, { model });

    // Attach metadata
    scorecard.meta = {
      sessionId,
      reviewUrl,
      assetName: asset.name,
      assetId: asset.id,
      duration: videoMeta?.duration,
      resolution: videoMeta ? `${videoMeta.width}x${videoMeta.height}` : null,
      fps: videoMeta?.fps,
      framesAnalyzed: frameBase64Array.length,
      processedAt: new Date().toISOString(),
    };

    res.json(scorecard);
  } catch (err) {
    next(err);
  } finally {
    // Cleanup temp directory
    fs.remove(workDir).catch(e => console.warn('[review] Cleanup error:', e.message));
  }
});

/**
 * POST /api/review/demo
 * Returns a mock scorecard without calling external APIs — for testing the UI.
 */
router.post('/demo', async (req, res) => {
  const demo = {
    scores: {
      pacing: 7,
      audio: 6,
      visual: 8,
      colorGrading: 7,
      narrative: 8,
      graphics: 6,
      overall: 7,
    },
    overallScore: 7.0,
    grade: 'B',
    summary: 'This is a solid production with strong visual storytelling and clean cinematography. Audio mixing needs attention — dialogue is occasionally buried under music. A few revision passes on graphics timing and audio levels will bring this to a deliverable standard.',
    feedback: {
      pacing: 'Overall cut rhythm is good. The intro sequence at 0:00–0:30 drags slightly — tighten by 5–8 seconds. Transitions are clean and purposeful throughout.',
      audio: 'Dialogue is clear in most sections but music bed swells too high at 1:45 and 3:20, obscuring spoken content. Integrated loudness reads around -19 LUFS, which is above broadcast standard — normalize to -23 LUFS.',
      visual: 'Footage is sharp and well-exposed. The exterior shots at ~2:00 have slight overexposure in highlights. Framing is consistently professional throughout.',
      colorGrading: 'The warm grade is appealing and consistent. Two shots around 2:45 show cooler color temperature, indicating a missed correction. Skin tones are natural and pleasing.',
      narrative: 'Story arc is clear and engaging. The call-to-action at the end feels abrupt — consider a 3–5 second bridge before the CTA card.',
      graphics: 'Lower thirds are readable and well-branded. The end card holds for only 2 seconds — increase to 5 seconds minimum. Motion graphics quality is polished.',
      overall: 'This piece is close to delivery-ready. Address the audio levels and end card timing and this can go to client review.',
    },
    strengths: [
      'Excellent cinematography with consistent, professional framing',
      'Strong narrative structure with clear beginning, middle, and end',
      'Clean, purposeful editing rhythm that serves the story',
    ],
    revisionChecklist: [
      { priority: 'high', item: 'Normalize audio to -23 LUFS integrated loudness', category: 'Audio Quality' },
      { priority: 'high', item: 'Duck music bed at 1:45 and 3:20 to allow dialogue clarity', category: 'Audio Quality' },
      { priority: 'medium', item: 'Correct color temperature on 2 shots at ~2:45', category: 'Color Grading' },
      { priority: 'medium', item: 'Extend end card hold from 2s to minimum 5s', category: 'Graphics & Text' },
      { priority: 'medium', item: 'Tighten intro sequence by 5–8 seconds', category: 'Pacing & Rhythm' },
      { priority: 'low', item: 'Add 3–5 second bridge before final CTA', category: 'Story & Narrative' },
      { priority: 'low', item: 'Recover highlights on exterior shots at ~2:00', category: 'Visual Quality' },
    ],
    deliveryRecommendation: 'minor_revisions',
    meta: {
      sessionId: 'demo-session',
      reviewUrl: req.body.reviewUrl || 'https://app.frame.io/reviews/demo',
      assetName: 'Demo Video — Brand Campaign v3.mp4',
      duration: 195,
      resolution: '3840x2160',
      fps: 23.976,
      framesAnalyzed: 8,
      processedAt: new Date().toISOString(),
    },
  };

  // Simulate processing time
  await new Promise(r => setTimeout(r, 2000));
  res.json(demo);
});

module.exports = router;
