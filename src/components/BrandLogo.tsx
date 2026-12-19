import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  light?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', light = false }) => {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="10" fill={light ? '#FFFFFF' : '#176B45'} />
        <circle
          cx="18"
          cy="18"
          r="8.5"
          stroke={light ? '#176B45' : '#FFFFFF'}
          strokeWidth="2.6"
        />
        <path
          d="M24.5 24.5L30.5 30.5"
          stroke={light ? '#28A66A' : '#B8E986'}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M14.5 18.5C14.5 15.8 16.5 14 19.2 14C20.5 14 21.4 14.4 21.8 14.9C21.3 17.5 19.5 20 16.4 20.8C15.4 21 14.5 20.4 14.5 18.5Z"
          fill={light ? '#28A66A' : '#B8E986'}
        />
      </svg>
      <span
        className={`font-display font-bold tracking-tight ${textSize} ${
          light ? 'text-white' : 'text-[#17251E]'
        }`}
      >
        LabelLens
      </span>
    </span>
  );
};
