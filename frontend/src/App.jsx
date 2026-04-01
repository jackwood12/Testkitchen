import { useState, useEffect } from 'react';
import ReviewForm from './components/ReviewForm';
import LoadingState from './components/LoadingState';
import Scorecard from './components/Scorecard';
import axios from 'axios';

const API_BASE = '/api';

export default function App() {
  const [phase, setPhase] = useState('idle'); // idle | loading | done | error
  const [scorecard, setScorecard] = useState(null);
  const [error, setError] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [loadingStep, setLoadingStep] = useState('');

  useEffect(() => {
    axios.get(`${API_BASE}/health`).then(res => {
      if (res.data.warnings?.length > 0) setWarnings(res.data.warnings);
    }).catch(() => {});
  }, []);

  const handleSubmit = async ({ reviewUrl, useDemo, model }) => {
    setPhase('loading');
    setError(null);
    setScorecard(null);

    const steps = useDemo
      ? ['Connecting to demo...', 'Preparing analysis...', 'Scoring with Claude AI...']
      : [
          'Connecting to Frame.io...',
          'Downloading video file...',
          'Extracting key frames...',
          'Analyzing audio...',
          'Scoring with Claude AI...',
          'Building scorecard...',
        ];

    let stepIdx = 0;
    setLoadingStep(steps[0]);

    const interval = setInterval(() => {
      stepIdx = Math.min(stepIdx + 1, steps.length - 1);
      setLoadingStep(steps[stepIdx]);
    }, useDemo ? 700 : 8000);

    try {
      const endpoint = useDemo ? `${API_BASE}/review/demo` : `${API_BASE}/review`;
      const { data } = await axios.post(endpoint, { reviewUrl, model }, { timeout: 600000 });
      clearInterval(interval);
      setScorecard(data);
      setPhase('done');
    } catch (err) {
      clearInterval(interval);
      const msg = err.response?.data?.error || err.message || 'Unexpected error occurred';
      setError(msg);
      setPhase('error');
    }
  };

  const handleReset = () => {
    setPhase('idle');
    setScorecard(null);
    setError(null);
  };

  const handleExportPDF = async () => {
    try {
      const response = await axios.post(
        `${API_BASE}/export/pdf`,
        {
          scorecard,
          videoInfo: {
            name: scorecard?.meta?.assetName,
            reviewUrl: scorecard?.meta?.reviewUrl,
          },
        },
        { responseType: 'blob', timeout: 60000 }
      );

      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `content-haus-review-${Date.now()}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert('PDF export failed: ' + (err.response?.data?.error || err.message));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-950 via-brand-900 to-indigo-800">
      {/* Header */}
      <header className="border-b border-white/10 bg-black/20 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-400 flex items-center justify-center font-black text-white text-sm">
              CH
            </div>
            <div>
              <h1 className="text-white font-bold text-lg leading-none">Content Haus Review</h1>
              <p className="text-indigo-300 text-xs mt-0.5">AI-Powered Video Quality Analysis</p>
            </div>
          </div>
          {phase === 'done' && (
            <div className="flex gap-2">
              <button
                onClick={handleExportPDF}
                className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-sm px-4 py-2 rounded-lg transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Export PDF
              </button>
              <button
                onClick={handleReset}
                className="bg-indigo-500 hover:bg-indigo-400 text-white text-sm px-4 py-2 rounded-lg transition-colors"
              >
                New Review
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {/* System warnings */}
        {warnings.length > 0 && (
          <div className="mb-6 bg-amber-500/10 border border-amber-500/30 rounded-xl p-4">
            <p className="text-amber-300 font-semibold text-sm mb-2">System Warnings</p>
            {warnings.map((w, i) => (
              <p key={i} className="text-amber-200 text-sm">• {w}</p>
            ))}
          </div>
        )}

        {phase === 'idle' && (
          <ReviewForm onSubmit={handleSubmit} />
        )}

        {phase === 'loading' && (
          <LoadingState step={loadingStep} />
        )}

        {phase === 'error' && (
          <div className="max-w-2xl mx-auto">
            <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-8 text-center">
              <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.193 2.5 1.732 2.5z" />
                </svg>
              </div>
              <h2 className="text-white text-xl font-bold mb-2">Review Failed</h2>
              <p className="text-red-300 mb-6">{error}</p>
              <button
                onClick={handleReset}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-6 py-2.5 rounded-lg font-medium transition-colors"
              >
                Try Again
              </button>
            </div>
          </div>
        )}

        {phase === 'done' && scorecard && (
          <Scorecard scorecard={scorecard} onExportPDF={handleExportPDF} onReset={handleReset} />
        )}
      </main>
    </div>
  );
}
