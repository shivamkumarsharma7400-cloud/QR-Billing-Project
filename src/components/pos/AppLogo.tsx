import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom KartPOS geometric receipt + K monogram + barcode brand emblem.
 * Mirrors the exact Android home-screen adaptive launcher icon.
 */
export const AppLogo: React.FC<AppLogoProps> = ({ size = 34, className = '' }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="KartPOS logo"
    >
      <rect width="128" height="128" rx="30" fill="#3546FF" />
      <path
        d="M32 24C32 20.6863 34.6863 18 38 18H90C93.3137 18 96 20.6863 96 24V104L86 97.5L76 104L64 97.5L52 104L42 97.5L32 104V24Z"
        fill="#FFFFFF"
      />
      <path
        d="M46 37H54.5V56.5L72.5 37H83L64.5 56.8L84 81H73L58.4 62.6L54.5 66.8V81H46V37Z"
        fill="#3546FF"
      />
      <rect x="46" y="87" width="6" height="4" rx="1.5" fill="#B8BFFF" />
      <rect x="55" y="87" width="12" height="4" rx="1.5" fill="#B8BFFF" />
      <rect x="70" y="87" width="5" height="4" rx="1.5" fill="#B8BFFF" />
      <rect x="78" y="87" width="6" height="4" rx="1.5" fill="#B8BFFF" />
    </svg>
  );
};
