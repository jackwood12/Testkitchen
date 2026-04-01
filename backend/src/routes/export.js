const express = require('express');
const { generateReviewPDF } = require('../services/pdf');

const router = express.Router();

/**
 * POST /api/export/pdf
 * Body: { scorecard: object, videoInfo?: object }
 * Returns: PDF file download
 */
router.post('/pdf', async (req, res, next) => {
  const { scorecard, videoInfo } = req.body;

  if (!scorecard || !scorecard.scores) {
    return res.status(400).json({ error: 'scorecard object is required' });
  }

  try {
    console.log('[export] Generating PDF review report');
    const pdfBuffer = await generateReviewPDF(scorecard, videoInfo || {});

    const filename = `content-haus-review-${Date.now()}.pdf`;

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdfBuffer.length,
    });

    res.send(pdfBuffer);
  } catch (err) {
    console.error('[export] PDF generation failed:', err.message);
    next(err);
  }
});

module.exports = router;
