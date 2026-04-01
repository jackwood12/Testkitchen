require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { execSync } = require('child_process');
const reviewRouter = require('./src/routes/review');
const exportRouter = require('./src/routes/export');

const app = express();
const PORT = process.env.PORT || 3001;

// Startup checks
function checkDependencies() {
  const warnings = [];

  // Check FFmpeg
  try {
    execSync('ffmpeg -version', { stdio: 'pipe' });
    console.log('[startup] ✓ FFmpeg found');
  } catch {
    warnings.push('FFmpeg not found. Video processing will be unavailable. Install with: sudo apt-get install ffmpeg');
    console.warn('[startup] ✗ FFmpeg NOT found — video processing disabled');
  }

  // Check Anthropic API key
  if (!process.env.ANTHROPIC_API_KEY) {
    warnings.push('ANTHROPIC_API_KEY not set. AI scoring will be unavailable.');
    console.warn('[startup] ✗ ANTHROPIC_API_KEY not configured');
  } else {
    console.log('[startup] ✓ Anthropic API key configured');
  }

  // Check Frame.io token
  if (!process.env.FRAMEIO_API_TOKEN) {
    warnings.push('FRAMEIO_API_TOKEN not set. Frame.io video fetching will be unavailable.');
    console.warn('[startup] ✗ FRAMEIO_API_TOKEN not configured');
  } else {
    console.log('[startup] ✓ Frame.io API token configured');
  }

  return warnings;
}

const startupWarnings = checkDependencies();

// Middleware
app.use(cors({
  origin: ['http://localhost:5173', 'http://localhost:3000'],
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Expose startup warnings to frontend
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    warnings: startupWarnings,
    timestamp: new Date().toISOString(),
  });
});

// Routes
app.use('/api/review', reviewRouter);
app.use('/api/export', exportRouter);

// Global error handler
app.use((err, req, res, next) => {
  console.error('[error]', err.message, err.stack);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? err.stack : undefined,
  });
});

app.listen(PORT, () => {
  console.log(`[server] Content Haus Review backend running on port ${PORT}`);
  if (startupWarnings.length > 0) {
    console.warn('[server] Startup warnings:');
    startupWarnings.forEach(w => console.warn('  -', w));
  }
});

module.exports = app;
