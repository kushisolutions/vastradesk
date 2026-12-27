import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';

interface PickupDropSectionProps {
  onRequestDemo?: (e: React.MouseEvent) => void;
  onOpenPickup?: (e: React.MouseEvent) => void;
}

const STEPS = [
  { num: '01', title: 'Request Pickup', desc: 'Customer enters pincode or opens your store link.' },
  { num: '02', title: 'Store Approves', desc: 'Alert hits your dashboard; 1-tap slot confirmation.' },
  { num: '03', title: 'Doorstep Pickup', desc: 'Rider collects the bag right from the customer.' },
  { num: '04', title: 'Wash & Final Bill', desc: 'Weigh, inspect stains & send bill on WhatsApp.' },
  { num: '05', title: 'Drop & Pay', desc: 'Deliver clean clothes & collect via UPI QR or Cash.' },
];

// Percentage coordinates (0–100) matching the 4 connectors in pickup-drop-journey.jpg
const FLOW_PATHS = [
  { id: '1-2', d: 'M 20.5 64.5 L 25.0 59.0' }, // Step 1 -> 2
  { id: '2-3', d: 'M 38.0 58.0 L 42.5 63.0' }, // Step 2 -> 3
  { id: '3-4', d: 'M 55.5 61.5 L 60.5 55.5' }, // Step 3 -> 4
  { id: '4-5', d: 'M 73.5 54.0 L 78.5 61.0' }, // Step 4 -> 5
];

export const PickupDropSection: React.FC<PickupDropSectionProps> = ({
  onRequestDemo,
  onOpenPickup,
}) => {
  const [activeLeg, setActiveLeg] = useState<number | null>(null);

  return (
    <section
      id="pickup-drop"
      className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 bg-white border-t border-neutral-100"
    >
      <style>{`
        @keyframes vdFlowDash {
          to {
            stroke-dashoffset: -6;
          }
        }
        .vd-flow-line {
          stroke-dasharray: 1.1 1.9;
          animation: vdFlowDash 0.9s linear infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .vd-flow-line {
            animation: none;
          }
          .vd-moving-arrow {
            display: none;
          }
        }
      `}</style>

      <div className="max-w-6xl mx-auto">
        {/* Heading */}
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase border border-neutral-200 text-[var(--vd-accent)] mb-3">
            Doorstep Workflow
          </span>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-neutral-950">
            Turn WhatsApp Calls Into Scheduled Pickups
          </h2>
          <p className="mt-3 text-base text-neutral-600">
            No extra app for your customers. ₹0 commission cuts. They book a slot online,
            you approve in one tap, and payment lands directly in your store UPI.
          </p>
        </div>

        {/* 3D Isometric Diagram with Thin Moving Dotted Lines & Gliding Arrows */}
        <div className="rounded-3xl bg-neutral-50/70 p-2 sm:p-4 border border-neutral-200/80 shadow-sm overflow-hidden">
          <div className="relative w-full overflow-hidden rounded-2xl">
            <img
              src="/images/pickup-drop-journey.jpg"
              alt="VastraDesk 5-step doorstep pickup and drop journey from request to delivery and UPI payment"
              className="block w-full h-auto select-none"
              loading="lazy"
            />

            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full"
              aria-hidden="true"
            >
              {FLOW_PATHS.map((path, idx) => {
                const highlighted = activeLeg === null || activeLeg === idx || activeLeg === idx + 1;
                return (
                  <g key={path.id} opacity={highlighted ? 1 : 0.25}>
                    {/* Thin animated dotted line */}
                    <path
                      d={path.d}
                      fill="none"
                      stroke="var(--vd-accent, #4f46e5)"
                      strokeWidth="0.35"
                      strokeLinecap="round"
                      className="vd-flow-line"
                    />
                    {/* Small arrow gliding along the path */}
                    <polygon
                      points="-0.9,-0.75 0.9,0 -0.9,0.75"
                      fill="var(--vd-accent, #4f46e5)"
                      className="vd-moving-arrow"
                    >
                      <animateMotion
                        dur="1.4s"
                        repeatCount="indefinite"
                        rotate="auto"
                        path={path.d}
                      />
                    </polygon>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Scannable 5-step summary */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {STEPS.map((step, idx) => (
            <div
              key={step.num}
              onMouseEnter={() => setActiveLeg(idx)}
              onMouseLeave={() => setActiveLeg(null)}
              className="rounded-2xl bg-neutral-50/60 border border-neutral-200/70 p-4 transition-colors hover:border-[var(--vd-accent)]"
            >
              <span className="text-[11px] font-bold tracking-wider text-[var(--vd-accent)]">
                STEP {step.num}
              </span>
              <h3 className="text-sm font-semibold text-neutral-950 mt-1">
                {step.title}
              </h3>
              <p className="text-xs text-neutral-600 mt-1 leading-relaxed">
                {step.desc}
              </p>
            </div>
          ))}
        </div>

        {/* CTAs */}
        <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3">
          <a
            href="/pickup"
            onClick={onOpenPickup}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 hover:bg-neutral-800 text-white text-sm font-semibold transition"
          >
            Book Doorstep Pickup
            <ArrowRight className="w-4 h-4" />
          </a>
          {onRequestDemo && (
            <button
              type="button"
              onClick={onRequestDemo}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white border border-neutral-200 hover:border-neutral-300 text-neutral-900 text-sm font-semibold transition"
            >
              See It in Action
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </section>
  );
};