import RevisionChecklist from './RevisionChecklist';

const CATEGORY_META = {
  pacing: { label: 'Pacing & Rhythm', icon: '⏱' },
  audio: { label: 'Audio Quality', icon: '🎵' },
  visual: { label: 'Visual Quality', icon: '📷' },
  colorGrading: { label: 'Color Grading', icon: '🎨' },
  narrative: { label: 'Story & Narrative', icon: '📖' },
  graphics: { label: 'Graphics & Text', icon: '✏️' },
  overall: { label: 'Overall Polish', icon: '✨' },
};

const DELIVERY_CONFIG = {
  ready: { label: 'Ready to Deliver', bg: 'bg-green-500/20', text: 'text-green-300', border: 'border-green-500/30', dot: 'bg-green-400' },
  minor_revisions: { label: 'Minor Revisions Needed', bg: 'bg-blue-500/20', text: 'text-blue-300', border: 'border-blue-500/30', dot: 'bg-blue-400' },
  major_revisions: { label: 'Major Revisions Required', bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-500/30', dot: 'bg-amber-400' },
  reject: { label: 'Requires Rework', bg: 'bg-red-500/20', text: 'text-red-300', border: 'border-red-500/30', dot: 'bg-red-400' },
};

function scoreColor(s) {
  if (s >= 8) return 'text-green-400';
  if (s >= 6) return 'text-amber-400';
  return 'text-red-400';
}

function scoreBarColor(s) {
  if (s >= 8) return 'bg-green-500';
  if (s >= 6) return 'bg-amber-500';
  return 'bg-red-500';
}

function gradeColor(g) {
  if (!g) return 'text-gray-400';
  if (g.startsWith('A')) return 'text-green-400';
  if (g.startsWith('B')) return 'text-blue-400';
  if (g.startsWith('C')) return 'text-amber-400';
  return 'text-red-400';
}

function ScoreBar({ value }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${scoreBarColor(value)}`}
          style={{ width: `${value * 10}%` }}
        />
      </div>
      <span className={`text-sm font-bold w-8 text-right tabular-nums ${scoreColor(value)}`}>
        {value}
      </span>
    </div>
  );
}

export default function Scorecard({ scorecard, onExportPDF, onReset }) {
  const { scores, overallScore, grade, summary, feedback, strengths, revisionChecklist, deliveryRecommendation, meta } = scorecard;
  const delivery = DELIVERY_CONFIG[deliveryRecommendation || 'minor_revisions'];

  const formatDuration = (s) => {
    if (!s) return null;
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Hero card */}
      <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-start gap-6">
          {/* Grade circle */}
          <div className="flex-shrink-0 w-24 h-24 rounded-full bg-white/5 border-2 border-white/20 flex items-center justify-center">
            <span className={`text-4xl font-black ${gradeColor(grade)}`}>{grade}</span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <h2 className="text-white text-2xl font-black">
                {overallScore}<span className="text-indigo-400 text-lg font-medium">/10</span>
              </h2>
              <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold border ${delivery.bg} ${delivery.text} ${delivery.border}`}>
                <span className={`w-2 h-2 rounded-full ${delivery.dot}`}></span>
                {delivery.label}
              </span>
            </div>

            {meta?.assetName && (
              <p className="text-indigo-300 text-sm font-medium mb-3 truncate">{meta.assetName}</p>
            )}

            {/* Meta chips */}
            <div className="flex flex-wrap gap-2">
              {meta?.duration && (
                <span className="text-xs text-indigo-400 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
                  ⏱ {formatDuration(meta.duration)}
                </span>
              )}
              {meta?.resolution && (
                <span className="text-xs text-indigo-400 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
                  📐 {meta.resolution}
                </span>
              )}
              {meta?.fps && (
                <span className="text-xs text-indigo-400 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
                  🎞 {meta.fps?.toFixed(2)} fps
                </span>
              )}
              {meta?.framesAnalyzed && (
                <span className="text-xs text-indigo-400 bg-white/5 border border-white/10 px-2.5 py-1 rounded-full">
                  🖼 {meta.framesAnalyzed} frames analyzed
                </span>
              )}
            </div>
          </div>
        </div>

        {summary && (
          <div className="mt-6 pt-6 border-t border-white/10">
            <p className="text-indigo-100 leading-relaxed">{summary}</p>
          </div>
        )}
      </div>

      {/* Score breakdown */}
      <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-6 sm:p-8">
        <h3 className="text-white font-bold text-lg mb-6">Score Breakdown</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {Object.entries(scores || {}).map(([key, val]) => {
            const meta = CATEGORY_META[key];
            if (!meta) return null;
            return (
              <div key={key} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-indigo-200">
                    {meta.icon} {meta.label}
                  </span>
                </div>
                <ScoreBar value={val} />
                {feedback?.[key] && (
                  <p className="text-xs text-indigo-400 leading-relaxed">{feedback[key]}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Two-col: strengths + checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Strengths */}
        {strengths && strengths.length > 0 && (
          <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-6">
            <h3 className="text-white font-bold text-lg mb-4">Strengths</h3>
            <ul className="space-y-3">
              {strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-2.5 text-sm text-indigo-200">
                  <svg className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Quick stats */}
        <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-6">
          <h3 className="text-white font-bold text-lg mb-4">At a Glance</h3>
          <div className="grid grid-cols-2 gap-3">
            {Object.entries(scores || {}).slice(0, 4).map(([key, val]) => {
              const m = CATEGORY_META[key];
              return (
                <div key={key} className="bg-white/5 rounded-xl p-3 text-center">
                  <div className={`text-2xl font-black ${scoreColor(val)}`}>{val}</div>
                  <div className="text-indigo-400 text-xs mt-1">{m?.label || key}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Revision checklist */}
      {revisionChecklist && revisionChecklist.length > 0 && (
        <RevisionChecklist items={revisionChecklist} />
      )}

      {/* Action buttons */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={onExportPDF}
          className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3.5 rounded-xl transition-colors shadow-lg shadow-indigo-900/30"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
          Export PDF Report
        </button>
        <button
          onClick={onReset}
          className="flex-1 flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/15 text-indigo-200 hover:text-white font-medium py-3.5 rounded-xl transition-colors"
        >
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          New Review
        </button>
      </div>
    </div>
  );
}
