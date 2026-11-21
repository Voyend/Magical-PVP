import React from 'react';
import { RuneType } from '../game/types';
import { RUNE_META } from '../game/spells';

interface RuneIconProps {
  rune: RuneType;
  size?: number;
  className?: string;
}

export const RuneIcon: React.FC<RuneIconProps> = ({ rune, size = 18, className = '' }) => {
  const color = RUNE_META[rune].color;

  if (rune === 'ignis') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.5L17.5 11.2C18.8 13.3 18.6 16.4 16.7 18.5C15.4 20 13.8 20.8 12 21.2C10.2 20.8 8.6 20 7.3 18.5C5.4 16.4 5.2 13.3 6.5 11.2L12 2.5Z"
          stroke={color}
          strokeWidth="1.9"
          fill={color}
          fillOpacity="0.22"
        />
        <path d="M12 8.8L14.3 13.4C14.7 14.5 14.2 16 12 17.2C9.8 16 9.3 14.5 9.7 13.4L12 8.8Z" fill={color} />
      </svg>
    );
  }

  if (rune === 'glacies') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M12 2.5L18.5 7.5V16.5L12 21.5L5.5 16.5V7.5L12 2.5Z"
          stroke={color}
          strokeWidth="1.8"
          fill={color}
          fillOpacity="0.18"
        />
        <path d="M12 5.5V18.5M6.5 9L17.5 15M17.5 9L6.5 15" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }

  if (rune === 'fulgur') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M13.5 2.5L5.5 13H11.5L10 21.5L18.5 10.5H12.5L13.5 2.5Z"
          stroke={color}
          strokeWidth="1.8"
          strokeLinejoin="round"
          fill={color}
          fillOpacity="0.24"
        />
      </svg>
    );
  }

  if (rune === 'umbra') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M15.8 4.2A8.2 8.2 0 1 0 19.6 15.8A6.6 6.6 0 1 1 15.8 4.2Z"
          stroke={color}
          strokeWidth="1.8"
          fill={color}
          fillOpacity="0.22"
        />
        <circle cx="15" cy="11" r="2.2" fill={color} />
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 3L20.5 18.5H3.5L12 3Z"
        stroke={color}
        strokeWidth="1.9"
        strokeLinejoin="round"
        fill={color}
        fillOpacity="0.2"
      />
      <path d="M7.5 14.5H16.5M9.5 10.5H14.5" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
};
