const PDFDocument = require('pdfkit');

const BRAND = {
  primary: '#4f46e5',    // indigo-600
  dark: '#1e1b4b',       // brand-950
  accent: '#818cf8',     // indigo-400
  green: '#22c55e',
  amber: '#f59e0b',
  red: '#ef4444',
  blue: '#3b82f6',
  gray: '#6b7280',
  lightGray: '#e5e7eb',
  white: '#ffffff',
  text: '#1f2937',
  textMuted: '#6b7280',
};

const CATEGORY_LABELS = {
  pacing: 'Pacing & Rhythm',
  audio: 'Audio Quality',
  visual: 'Visual Quality',
  colorGrading: 'Color Grading',
  narrative: 'Story & Narrative',
  graphics: 'Graphics & Text',
  overall: 'Overall Polish',
};

const DELIVERY_LABELS = {
  ready: 'Ready to Deliver',
  minor_revisions: 'Minor Revisions Needed',
  major_revisions: 'Major Revisions Required',
  reject: 'Requires Rework',
};

/**
 * Generate a PDF review report from scorecard data.
 * Returns a Promise<Buffer>.
 */
function generateReviewPDF(scorecard, videoInfo = {}) {
  return new Promise((resolve, reject) => {
    const {
      scores = {},
      overallScore,
      grade,
      summary,
      feedback = {},
      strengths = [],
      revisionChecklist = [],
      deliveryRecommendation,
      meta = {},
    } = scorecard;

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 50, bottom: 50, left: 50, right: 50 },
      info: {
        Title: 'Content Haus Review',
        Author: 'Content Haus AI',
        Subject: `Video Review: ${videoInfo.name || 'Untitled'}`,
      },
    });

    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - 100; // accounting for margins
    const reviewDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

    // ── HEADER ────────────────────────────────────────────────────────
    doc.rect(0, 0, doc.page.width, 80).fill(BRAND.dark);

    doc.fillColor(BRAND.white)
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('Content Haus Review', 50, 22);

    doc.fillColor(BRAND.accent)
      .font('Helvetica')
      .fontSize(11)
      .text('AI-Powered Video Quality Assessment', 50, 46);

    doc.fillColor(BRAND.accent)
      .font('Helvetica')
      .fontSize(9)
      .text(reviewDate, doc.page.width - 130, 46, { align: 'right', width: 80 });

    doc.y = 100;

    // ── HERO SECTION ──────────────────────────────────────────────────
    // Grade circle
    const gradeX = 70;
    const gradeY = doc.y + 10;
    const gradeColor = gradeToColor(grade);
    doc.circle(gradeX, gradeY + 28, 30).fill(gradeColor);
    doc.fillColor(BRAND.white)
      .font('Helvetica-Bold')
      .fontSize(grade?.length > 2 ? 16 : 20)
      .text(grade || 'B', gradeX - 20, gradeY + 12, { width: 40, align: 'center' });

    // Score & title
    const heroX = 115;
    doc.fillColor(BRAND.text)
      .font('Helvetica-Bold')
      .fontSize(28)
      .text(`${overallScore}`, heroX, gradeY);

    doc.fillColor(BRAND.textMuted)
      .font('Helvetica')
      .fontSize(14)
      .text('/10', heroX + 40, gradeY + 10, { continued: false });

    const assetName = videoInfo.name || meta.assetName || 'Video Review';
    doc.fillColor(BRAND.text)
      .font('Helvetica-Bold')
      .fontSize(13)
      .text(assetName, heroX, gradeY + 38, { width: pageWidth - 70 });

    // Delivery badge
    const deliveryLabel = DELIVERY_LABELS[deliveryRecommendation] || 'Review';
    const delivBgColor = deliveryBgColor(deliveryRecommendation);
    doc.roundedRect(heroX, gradeY + 56, 160, 18, 9).fill(delivBgColor);
    doc.fillColor(BRAND.white)
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(deliveryLabel, heroX, gradeY + 60, { width: 160, align: 'center' });

    // Meta info
    const metaItems = [
      meta.duration ? `Duration: ${formatDuration(meta.duration)}` : null,
      meta.resolution ? `Resolution: ${meta.resolution}` : null,
      meta.fps ? `FPS: ${parseFloat(meta.fps).toFixed(2)}` : null,
      meta.framesAnalyzed ? `Frames analyzed: ${meta.framesAnalyzed}` : null,
    ].filter(Boolean);

    if (metaItems.length > 0) {
      doc.fillColor(BRAND.textMuted)
        .font('Helvetica')
        .fontSize(9)
        .text(metaItems.join('  ·  '), heroX, gradeY + 82, { width: pageWidth - 70 });
    }

    doc.y = gradeY + 110;
    drawDivider(doc, pageWidth);

    // ── SUMMARY ───────────────────────────────────────────────────────
    if (summary) {
      doc.fillColor(BRAND.primary)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Executive Summary', 50, doc.y + 10);
      doc.moveDown(0.4);
      doc.fillColor(BRAND.text)
        .font('Helvetica')
        .fontSize(10)
        .text(summary, 50, doc.y, { width: pageWidth, lineGap: 3 });
      doc.moveDown(1);
      drawDivider(doc, pageWidth);
    }

    // ── SCORE BREAKDOWN ───────────────────────────────────────────────
    doc.fillColor(BRAND.primary)
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Score Breakdown', 50, doc.y + 10);
    doc.moveDown(0.6);

    const entries = Object.entries(scores);
    const colWidth = pageWidth / 2 - 10;
    let col = 0;
    let rowStartY = doc.y;

    entries.forEach(([key, val], i) => {
      const label = CATEGORY_LABELS[key] || key;
      const xPos = col === 0 ? 50 : 50 + colWidth + 20;
      const yPos = col === 0 ? doc.y : rowStartY;

      // Label
      doc.fillColor(BRAND.text)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(label, xPos, yPos, { width: colWidth });

      const barY = yPos + 14;
      // Bar background
      doc.rect(xPos, barY, colWidth - 40, 6).fill(BRAND.lightGray);
      // Bar fill
      const barFill = colWidth - 40;
      doc.rect(xPos, barY, (barFill * val) / 10, 6).fill(scoreBarColor(val));
      // Score label
      doc.fillColor(scoreBarColor(val))
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(`${val}`, xPos + colWidth - 32, barY - 3, { width: 30, align: 'right' });

      // Feedback
      const fb = feedback[key];
      if (fb) {
        doc.fillColor(BRAND.textMuted)
          .font('Helvetica')
          .fontSize(8)
          .text(fb, xPos, barY + 10, { width: colWidth, lineGap: 2 });
      }

      const itemHeight = fb ? 56 : 36;

      if (col === 0) {
        rowStartY = yPos;
        col = 1;
        doc.y = yPos + itemHeight;
      } else {
        col = 0;
        doc.y = Math.max(doc.y, rowStartY + itemHeight) + 10;
      }
    });

    if (col === 1) {
      doc.y = rowStartY + 56 + 10; // close last half-row
    }

    doc.moveDown(0.5);
    drawDivider(doc, pageWidth);

    // ── STRENGTHS ─────────────────────────────────────────────────────
    if (strengths.length > 0) {
      doc.fillColor(BRAND.primary)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Strengths', 50, doc.y + 10);
      doc.moveDown(0.4);

      strengths.forEach(s => {
        doc.fillColor(BRAND.green)
          .font('Helvetica-Bold')
          .fontSize(10)
          .text('✓', 50, doc.y, { continued: true })
          .fillColor(BRAND.text)
          .font('Helvetica')
          .fontSize(10)
          .text(` ${s}`, { width: pageWidth - 16, lineGap: 2 });
        doc.moveDown(0.3);
      });

      doc.moveDown(0.5);
      drawDivider(doc, pageWidth);
    }

    // ── REVISION CHECKLIST ────────────────────────────────────────────
    if (revisionChecklist.length > 0) {
      doc.fillColor(BRAND.primary)
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Revision Checklist', 50, doc.y + 10);
      doc.moveDown(0.6);

      // Column headers
      doc.fillColor(BRAND.textMuted)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text('PRIORITY', 50, doc.y, { width: 60 })
        .text('ACTION ITEM', 120, doc.y, { width: 300 })
        .text('CATEGORY', 430, doc.y, { width: 120 });
      doc.moveDown(0.3);
      doc.rect(50, doc.y, pageWidth, 0.5).fill(BRAND.lightGray);
      doc.moveDown(0.4);

      revisionChecklist.forEach((item, i) => {
        const priColor = priorityColor(item.priority);
        const rowY = doc.y;

        // Alternating row background
        if (i % 2 === 0) {
          doc.rect(45, rowY - 2, pageWidth + 10, 22).fill('#f8fafc');
        }

        doc.fillColor(priColor)
          .font('Helvetica-Bold')
          .fontSize(8)
          .text((item.priority || 'low').toUpperCase(), 50, rowY + 4, { width: 60 });

        doc.fillColor(BRAND.text)
          .font('Helvetica')
          .fontSize(9)
          .text(item.item || '', 120, rowY + 3, { width: 300, lineGap: 1 });

        doc.fillColor(BRAND.textMuted)
          .font('Helvetica')
          .fontSize(8)
          .text(item.category || '', 430, rowY + 4, { width: 120 });

        doc.y = rowY + 22;
      });
    }

    // ── FOOTER ────────────────────────────────────────────────────────
    const footerY = doc.page.height - 40;
    doc.rect(0, footerY - 10, doc.page.width, 50).fill(BRAND.dark);
    doc.fillColor(BRAND.accent)
      .font('Helvetica')
      .fontSize(8)
      .text(
        `Generated by Content Haus Review · Powered by Claude AI · ${reviewDate}`,
        50,
        footerY,
        { width: pageWidth, align: 'center' }
      );

    doc.end();
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function drawDivider(doc, pageWidth) {
  doc.rect(50, doc.y, pageWidth, 0.5).fill(BRAND.lightGray);
  doc.moveDown(0.6);
}

function gradeToColor(g) {
  if (!g) return BRAND.gray;
  if (g.startsWith('A')) return BRAND.green;
  if (g.startsWith('B')) return BRAND.blue;
  if (g.startsWith('C')) return BRAND.amber;
  return BRAND.red;
}

function scoreBarColor(s) {
  if (s >= 8) return BRAND.green;
  if (s >= 6) return BRAND.amber;
  return BRAND.red;
}

function deliveryBgColor(d) {
  if (d === 'ready') return BRAND.green;
  if (d === 'minor_revisions') return BRAND.blue;
  if (d === 'major_revisions') return BRAND.amber;
  return BRAND.red;
}

function priorityColor(p) {
  if (p === 'high') return BRAND.red;
  if (p === 'medium') return BRAND.amber;
  return BRAND.gray;
}

function formatDuration(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}

module.exports = { generateReviewPDF };
