export default function LoadingState({ step }) {
  const steps = [
    { label: 'Connecting to Frame.io', icon: '🔗' },
    { label: 'Downloading video file', icon: '⬇️' },
    { label: 'Extracting key frames', icon: '🎬' },
    { label: 'Analyzing audio', icon: '🎵' },
    { label: 'Scoring with Claude AI', icon: '🤖' },
    { label: 'Building scorecard', icon: '📊' },
  ];

  const currentStepLabel = step?.replace('...', '') || '';
  const currentIdx = steps.findIndex(s => currentStepLabel.toLowerCase().includes(s.label.toLowerCase().split(' ')[0].toLowerCase()));

  return (
    <div className="max-w-lg mx-auto text-center">
      {/* Spinner */}
      <div className="relative w-24 h-24 mx-auto mb-8">
        <div className="absolute inset-0 rounded-full border-4 border-indigo-900/50"></div>
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-indigo-400 animate-spin"></div>
        <div className="absolute inset-3 rounded-full bg-indigo-900/50 flex items-center justify-center">
          <svg className="w-8 h-8 text-indigo-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.069A1 1 0 0121 8.82V15a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
        </div>
      </div>

      <h2 className="text-white text-2xl font-bold mb-2">Analyzing Your Video</h2>
      <p className="text-indigo-300 text-sm mb-8">This may take 30–90 seconds depending on video length</p>

      {/* Current step indicator */}
      <div className="bg-white/5 border border-white/10 rounded-xl p-4 mb-6">
        <div className="flex items-center justify-center gap-2 text-indigo-200">
          <div className="w-2 h-2 rounded-full bg-indigo-400 animate-pulse"></div>
          <span className="text-sm font-medium">{step || 'Initializing...'}</span>
        </div>
      </div>

      {/* Pipeline steps */}
      <div className="space-y-2">
        {steps.map((s, i) => {
          const isDone = currentIdx > i;
          const isActive = currentIdx === i;

          return (
            <div
              key={i}
              className={`flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm transition-all ${
                isActive
                  ? 'bg-indigo-500/20 border border-indigo-500/30 text-white'
                  : isDone
                  ? 'text-indigo-400'
                  : 'text-indigo-600'
              }`}
            >
              <span className="w-5 flex-shrink-0 text-center">
                {isDone ? (
                  <svg className="w-4 h-4 text-green-400 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                  </svg>
                ) : isActive ? (
                  <div className="w-3 h-3 rounded-full bg-indigo-400 animate-pulse mx-auto"></div>
                ) : (
                  <div className="w-3 h-3 rounded-full bg-indigo-900 border border-indigo-700 mx-auto"></div>
                )}
              </span>
              <span>{s.icon} {s.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
