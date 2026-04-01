const axios = require('axios');
const fs = require('fs-extra');
const path = require('path');

const FRAMEIO_API_BASE = 'https://api.frame.io/v2';

/**
 * Parse a Frame.io review link and extract the review token.
 * Supports:
 *   https://app.frame.io/reviews/{token}
 *   https://f.io/{token}
 *   https://app.frame.io/presentations/{token}
 */
function parseReviewToken(url) {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);

    // Handles /reviews/{token} and /presentations/{token}
    const idx = segments.findIndex(s => ['reviews', 'presentations', 'r'].includes(s));
    if (idx !== -1 && segments[idx + 1]) {
      return { token: segments[idx + 1], type: segments[idx] };
    }

    // Fallback: last path segment
    const last = segments[segments.length - 1];
    if (last && last.length > 8) {
      return { token: last, type: 'reviews' };
    }

    throw new Error('Could not extract review token from URL');
  } catch (err) {
    if (err.message.includes('Could not extract')) throw err;
    throw new Error(`Invalid URL format: ${url}`);
  }
}

/**
 * Fetch review link details from Frame.io API.
 * Returns the first video asset found in the review.
 */
async function fetchReviewAsset(reviewUrl, apiToken) {
  const { token } = parseReviewToken(reviewUrl);
  const headers = { Authorization: `Bearer ${apiToken}` };

  let assetId;

  try {
    // Try review_links endpoint
    const reviewRes = await axios.get(`${FRAMEIO_API_BASE}/review_links/${token}`, { headers });
    const reviewData = reviewRes.data;

    if (reviewData.items && reviewData.items.length > 0) {
      assetId = reviewData.items[0].asset_id || reviewData.items[0].id;
    } else if (reviewData.asset_id) {
      assetId = reviewData.asset_id;
    }
  } catch (err) {
    if (err.response?.status === 404) {
      // Try as a direct asset ID
      assetId = token;
    } else {
      throw new Error(`Frame.io API error: ${err.response?.data?.message || err.message}`);
    }
  }

  if (!assetId) {
    throw new Error('No video asset found in this review link');
  }

  // Fetch asset details
  const assetRes = await axios.get(`${FRAMEIO_API_BASE}/assets/${assetId}`, { headers });
  const asset = assetRes.data;

  if (!asset.original || asset.type !== 'file') {
    // Try to find a downloadable child asset
    const childRes = await axios.get(`${FRAMEIO_API_BASE}/assets/${assetId}/children`, { headers });
    const children = childRes.data;
    const videoAsset = children.find(c => c.type === 'file' && c.original);
    if (!videoAsset) {
      throw new Error('No downloadable video file found in this review');
    }
    return videoAsset;
  }

  return asset;
}

/**
 * Download a Frame.io asset to a local file path.
 * Returns the local file path.
 */
async function downloadAsset(asset, destPath) {
  const downloadUrl = asset.original || asset.download_url;
  if (!downloadUrl) {
    throw new Error('Asset has no download URL');
  }

  console.log(`[frameio] Downloading asset: ${asset.name} (${formatBytes(asset.filesize || 0)})`);

  const response = await axios({
    method: 'GET',
    url: downloadUrl,
    responseType: 'stream',
    timeout: 300000, // 5 min
  });

  const writer = fs.createWriteStream(destPath);

  return new Promise((resolve, reject) => {
    response.data.pipe(writer);
    writer.on('finish', () => {
      console.log(`[frameio] Download complete: ${destPath}`);
      resolve(destPath);
    });
    writer.on('error', reject);
    response.data.on('error', reject);
  });
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

module.exports = { fetchReviewAsset, downloadAsset, parseReviewToken };
