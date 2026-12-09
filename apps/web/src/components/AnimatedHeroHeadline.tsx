import React from 'react';

interface AnimatedHeroHeadlineProps {
  className?: string;
}

const HEADLINE_STYLES = `
@keyframes vdRevealUp {
  0% {
    opacity: 0;
    transform: translateY(14px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes vdAccentSweep {
  0% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0% 50%;
  }
}

.vd-anim-line {
  opacity: 0;
  animation: vdRevealUp 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.vd-anim-delay-1 {
  animation-delay: 0.08s;
}

.vd-anim-delay-2 {
  animation-delay: 0.18s;
}

.vd-anim-delay-3 {
  animation-delay: 0.28s;
}

.vd-gradient-text {
  background: linear-gradient(90deg, #4f46e5, #7c3aed, #0ea5e9, #4f46e5);
  background-size: 220% 220%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: vdAccentSweep 6s ease-in-out infinite;
}

@media (prefers-reduced-motion: reduce) {
  .vd-anim-line {
    opacity: 1;
    transform: none;
    animation: none;
  }
  .vd-gradient-text {
    background: none;
    color: #4f46e5;
    animation: none;
  }
}
`;

export const AnimatedHeroHeadline: React.FC<AnimatedHeroHeadlineProps> = ({
  className = '',
}) => {
  return (
    <div className={className}>
      <style>{HEADLINE_STYLES}</style>
      <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.12] text-slate-900">
        <span className="block vd-anim-line vd-anim-delay-1">
          Counter Billing,
        </span>
        <span className="block vd-anim-line vd-anim-delay-2">
          Rack Tracking &amp;{' '}
          <span className="vd-gradient-text">WhatsApp Receipts</span>
        </span>
        <span className="block vd-anim-line vd-anim-delay-3 text-slate-800 mt-1">
          for Garment Care Stores
        </span>
      </h1>
    </div>
  );
};