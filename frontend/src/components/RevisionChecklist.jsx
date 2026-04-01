import { useState } from 'react';

const PRIORITY_CONFIG = {
  high: { label: 'High', bg: 'bg-red-500/20', text: 'text-red-300', border: 'border-red-500/30' },
  medium: { label: 'Medium', bg: 'bg-amber-500/20', text: 'text-amber-300', border: 'border-amber-500/30' },
  low: { label: 'Low', bg: 'bg-gray-500/20', text: 'text-gray-400', border: 'border-gray-500/30' },
};

export default function RevisionChecklist({ items }) {
  const [checked, setChecked] = useState(new Set());
  const [filter, setFilter] = useState('all');

  const toggle = (idx) => {
    setChecked(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const filtered = filter === 'all'
    ? items
    : items.filter(item => item.priority === filter);

  const completedCount = items.filter((_, i) => checked.has(i)).length;

  return (
    <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-2xl p-6 sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h3 className="text-white font-bold text-lg">Revision Checklist</h3>
          <p className="text-indigo-400 text-sm mt-0.5">
            {completedCount} of {items.length} completed
          </p>
        </div>

        {/* Progress bar */}
        <div className="sm:w-40">
          <div className="h-2 bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-indigo-500 rounded-full transition-all duration-300"
              style={{ width: `${(completedCount / items.length) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 mb-5">
        {['all', 'high', 'medium', 'low'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all capitalize ${
              filter === f
                ? 'bg-indigo-600 text-white'
                : 'bg-white/5 text-indigo-400 hover:bg-white/10 hover:text-white border border-white/10'
            }`}
          >
            {f === 'all' ? `All (${items.length})` : `${f.charAt(0).toUpperCase() + f.slice(1)} (${items.filter(i => i.priority === f).length})`}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="space-y-2">
        {filtered.map((item, rawIdx) => {
          const globalIdx = items.indexOf(item);
          const isChecked = checked.has(globalIdx);
          const priority = PRIORITY_CONFIG[item.priority] || PRIORITY_CONFIG.low;

          return (
            <div
              key={rawIdx}
              onClick={() => toggle(globalIdx)}
              className={`flex items-start gap-3 p-3.5 rounded-xl cursor-pointer transition-all select-none ${
                isChecked
                  ? 'bg-white/3 opacity-50'
                  : 'bg-white/5 hover:bg-white/10'
              }`}
            >
              {/* Checkbox */}
              <div className={`w-5 h-5 rounded flex-shrink-0 mt-0.5 flex items-center justify-center border-2 transition-all ${
                isChecked
                  ? 'bg-indigo-600 border-indigo-600'
                  : 'border-white/20 bg-transparent'
              }`}>
                {isChecked && (
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${priority.bg} ${priority.text} ${priority.border}`}>
                    {priority.label}
                  </span>
                  {item.category && (
                    <span className="text-xs text-indigo-500">{item.category}</span>
                  )}
                </div>
                <p className={`text-sm leading-relaxed ${isChecked ? 'line-through text-indigo-600' : 'text-indigo-100'}`}>
                  {item.item}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {filtered.length === 0 && (
        <p className="text-center text-indigo-500 text-sm py-6">No items in this category.</p>
      )}
    </div>
  );
}
