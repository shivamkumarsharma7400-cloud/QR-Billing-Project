import React from 'react';

interface AppLogoProps {
  size?: number;
  className?: string;
}

/**
 * Official KartPOS brand logo rendered from the 1024x1024 PNG asset (/kartpos-logo.png),
 * matching the Android home-screen adaptive launcher icon.
 */
export const AppLogo: React.FC<AppLogoProps> = ({ size = 34, className = '' }) => {
  return (
    <img
      src="/kartpos-logo.png"
      alt="KartPOS logo"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 object-contain select-none ${className}`}
      draggable={false}
    />
  );
};
