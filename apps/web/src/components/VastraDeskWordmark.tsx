import React from 'react';

export const VastraDeskWordmark: React.FC<{
  className?: string;
  onDark?: boolean;
}> = ({ className = '', onDark = false }) => (
  <span className={`font-extrabold tracking-tight ${className}`}>
    <span className={onDark ? 'text-white' : 'text-[#301B6B] dark:text-white'}>
      Vastra
    </span>
    <span className={onDark ? 'text-[#8B6BFF]' : 'text-[#5E32EC] dark:text-[#8B6BFF]'}>
      Desk
    </span>
  </span>
);
