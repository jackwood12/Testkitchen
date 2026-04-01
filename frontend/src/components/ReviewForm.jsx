import { useState } from 'react';

const MODELS = [
  { id: 'claude-sonnet-4-20250514', label: 'Sonnet 4 (Fast · Recommended)' },
  { id: 'claude-opus-4-5', label: 'Opus 4.5 (Thorough · Slower)' },
];

export default function ReviewForm({ onSubmit }) {
  const [reviewUrl, setReviewUrl] = useState('');
  const [model, setModel] = useState(MODELS[0].id);
  const [urlError, setUrlError] = useState('');

  const validateUrl = (url) => {
    if (!url) return 'Please enter a Frame.io review URL';
    try {
      const parsed = new URL(url);
      if (!parsed.hostname.includes('frame.io') && !parsed.hostname.includes('f.io')) {
        return 'URL must be a Frame.io review link (app.frame.io/reviews/...)';
      }
      if (!parsed.pathname.includes('reviews') && !parsed.pathname.includes('presentations')) {
        return 'URL must include a review path (e.g., /reviews/{token})';
      }
    } catch {
      return 'Please enter a valid URL';
    }
    return '';
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const err = validateUrl(reviewUrl.trim());
    if (err) { setUrlError(err); return; }
    setUrlError('');
    onSubmit({ reviewUrl: reviewUrl.trim(), model, useDemo: false });
  };

  const handleDemo = () => {
    onSubmit({ reviewUrl: 'https://app.frame.io/reviews/demo-session-12345', model, useDemo: true });
  };

  return (
    <div className="max-w-2xl mx-auto">
      {/* Hero */}
      <div className="text-center mb-10">
        <div className="inline-flex items-center gap-2 bg-indigo-500/20 border border-indigo-400/30 rounded-full px-4 py-1.5 mb-6">
          <span className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"></span>
          <span className="text-indigo-300 text-sm font-medium">AI Video Quality Scoring</span>
        </div>
        <h2 className="text-4xl font-black text-white mb-3 leading-tight">
          Review Any Video.<br />
          <span className="text-indigo-300">In Seconds.</span>
        </h2>
        <p className="text-indigo-200 text-lg max-w-lg mx-auto">
          Paste a Frame.io review link to get an instant AI-powered quality scorecard with actionable revision notes.
        </p>
      </div>

      {/* Form card */}
      <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-8">
        <form onSubmit={handleSubmit} className="space-y-5">
          {/* URL input */}
          <div>
            <label className="block text-sm font-semibold text-indigo-200 mb-2">
              Frame.io Review Link
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <svg className="w-5 h-5 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" />
                </svg>
              </div>
              <input
                type="text"
                value={reviewUrl}
                onChange={e => { setReviewUrl(e.target.value); setUrlError(''); }}
                placeholder="https://app.frame.io/reviews/abc123xyz"
                className={`w-full pl-12 pr-4 py-3.5 bg-white/10 border rounded-xl text-white placeholder-indigo-300/50 focus:outline-none focus:ring-2 transition-all ${
                  urlError
                    ? 'border-red-500/60 focus:ring-red-500/30'
                    : 'border-white/20 focus:border-indigo-400 focus:ring-indigo-400/30'
                }`}
              />
            </div>
            {urlError && (
              <p className="mt-1.5 text-sm text-red-400 flex items-center gap-1">
                <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
                {urlError}
              </p>
            )}
          </div>

          {/* Model selector */}
          <div>
            <label className="block text-sm font-semibold text-indigo-200 mb-2">
              AI Model
            </label>
            <select
              value={model}
              onChange={e => setModel(e.target.value)}
              className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-indigo-400/30 focus:border-indigo-400 appearance-none cursor-pointer transition-all"
            >
              {MODELS.map(m => (
                <option key={m.id} value={m.id} className="bg-gray-800 text-white">
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Submit */}
          <button
            type="submit"
            className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white font-bold rounded-xl transition-all shadow-lg shadow-indigo-900/50 flex items-center justify-center gap-2"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
            Analyze Video
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 my-5">
          <div className="flex-1 border-t border-white/10"></div>
          <span className="text-indigo-400 text-xs font-medium">OR</span>
          <div className="flex-1 border-t border-white/10"></div>
        </div>

        {/* Demo button */}
        <button
          onClick={handleDemo}
          className="w-full py-3 bg-white/5 hover:bg-white/10 border border-white/15 text-indigo-200 hover:text-white font-medium rounded-xl transition-all flex items-center justify-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Load Demo Review
        </button>
      </div>

      {/* Feature pills */}
      <div className="flex flex-wrap justify-center gap-3 mt-8">
        {[
          'Frame extraction',
          'Audio analysis',
          'Silence detection',
          'Loudness metering',
          'Claude AI scoring',
          'PDF export',
        ].map(f => (
          <span key={f} className="text-xs text-indigo-300 bg-indigo-500/10 border border-indigo-500/20 px-3 py-1 rounded-full">
            {f}
          </span>
        ))}
      </div>
    </div>
  );
}
