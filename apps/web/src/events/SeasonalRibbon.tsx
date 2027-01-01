import React from 'react';
import { Sparkles, X } from 'lucide-react';
import type { ResolvedSeasonalEvent } from './types';

interface SeasonalRibbonProps {
  event: ResolvedSeasonalEvent;
  canReplay: boolean;
  onReplay: () => void;
  onDismiss: () => void;
}

export const SeasonalRibbon: React.FC<SeasonalRibbonProps> = ({
  event,
  canReplay,
  onReplay,
  onDismiss,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`relative print:hidden ${event.theme.ribbonClassName}`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 min-h-[38px] py-1.5 flex items-center justify-between gap-3 text-xs">
        <div className="flex-1 flex items-center justify-center gap-2 min-w-0 text-center">
          <Sparkles className={`w-3.5 h-3.5 shrink-0 ${event.theme.accentTextClassName}`} />
          <p className="truncate">
            <span className="font-bold tracking-tight">{event.greeting}</span>
            <span className="mx-1.5 opacity-50" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-white/85 font-normal">{event.message}</span>
            <span className="sm:hidden text-white/85 font-normal">{event.mobileMessage}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canReplay && (
            <button
              type="button"
              onClick={onReplay}
              title="Celebrate again"
              aria-label="Replay celebration confetti"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white/90 transition"
            >
              <Sparkles className={`w-3 h-3 ${event.theme.accentTextClassName}`} />
              <span className="hidden sm:inline">Celebrate</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label={`Dismiss ${event.name} banner`}
            className="p-1 rounded-full text-white/65 hover:text-white hover:bg-white/15 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
