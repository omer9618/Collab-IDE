/**
 * @fileoverview Collide Brand Mark Component (CollideLogo.jsx).
 *
 * Geometric orbital "C." mark reflecting Collide's brand identity across
 * Landing, Auth, Dashboard, and Workspace chrome.
 *
 * @module components/CollideLogo
 */

import React from 'react';

export default function CollideLogo({ size = 18, showText = true, className = '', orbColor = '#7B5CFF' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M16.8 6.4A7.6 7.6 0 1 0 16.8 17.6"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="17.8" cy="14.2" r="2.7" fill={orbColor} />
      </svg>
      {showText ? (
        <span className="font-semibold tracking-[0.18em] text-[12px] uppercase">
          COLLIDE
        </span>
      ) : null}
    </span>
  );
}
