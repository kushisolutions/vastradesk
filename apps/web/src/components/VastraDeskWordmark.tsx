import React from 'react';

interface VastraDeskWordmarkProps {
  onDark?: boolean;
  spaced?: boolean;
}

export const VastraDeskWordmark: React.FC<VastraDeskWordmarkProps> = ({
  onDark = false,
  spaced = false,
}) => {
  return (
    <span className="inline-flex items-baseline font-extrabold tracking-tight">
      <span
        className={
          onDark ? 'text-white' : 'text-slate-900 dark:text-white'
        }
      >
        Vastra
      </span>
      <span
        className={`${spaced ? 'ml-1' : ''} text-[#4F46E5] dark:text-indigo-400`}
      >
        Desk
      </span>
    </span>
  );
};