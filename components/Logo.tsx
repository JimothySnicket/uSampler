import React from 'react';

interface LogoProps {
  className?: string;
  size?: number;
  color?: string;
}

export const Logo: React.FC<LogoProps> = ({ className = '', size = 22, color }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="128" height="128" rx="22" fill={color ? 'transparent' : 'var(--logo-bg)'} />
      <rect x="20" y="20" width="30" height="88" rx="4" fill={color || 'var(--logo-accent)'} />
      <rect x="78" y="20" width="30" height="88" rx="4" fill={color || 'var(--logo-accent)'} />
      <rect x="20" y="78" width="88" height="30" rx="4" fill={color || 'var(--logo-accent)'} />
    </svg>
  );
};
