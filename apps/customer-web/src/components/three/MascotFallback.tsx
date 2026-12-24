export type MascotMood = 'idle' | 'loading' | 'empty' | 'celebrate' | 'promo';

/** Lightweight static SVG fallback matching the GrocDash 3D Mascot (for low-end devices, no-WebGL, or reduced motion). */
export function MascotFallback({
  className = 'w-40 h-40',
  size = 'md',
  mood = 'idle',
}: {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  mood?: MascotMood;
}) {
  const dim = size === 'sm' ? 104 : size === 'lg' ? 236 : 164;
  const isCelebrate = mood === 'celebrate';
  const isEmpty = mood === 'empty';

  return (
    <div className={`flex items-center justify-center ${className}`}>
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 220 210"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label={`GrocDash Mascot (${mood})`}
      >
        {/* Ground shadow */}
        <ellipse cx="105" cy="186" rx="64" ry="12" fill="#123C2A" fillOpacity="0.14" />

        {/* Celebration sparkles */}
        {isCelebrate && (
          <g>
            <circle cx="38" cy="48" r="6" fill="#FFB84D" />
            <circle cx="172" cy="36" r="5" fill="#A8E64C" />
            <circle cx="190" cy="78" r="4.5" fill="#FFB84D" />
            <path d="M56 26L59 35L68 38L59 41L56 50L53 41L44 38L53 35L56 26Z" fill="#FFB84D" />
            <path d="M150 22L152 28L158 30L152 32L150 38L148 32L142 30L148 28L150 22Z" fill="#A8E64C" />
          </g>
        )}

        {/* Little amber feet */}
        <rect x="66" y="160" width="24" height="16" rx="8" fill="#FFB84D" stroke="#123C2A" strokeWidth="2.5" />
        <rect x="112" y="160" width="24" height="16" rx="8" fill="#FFB84D" stroke="#123C2A" strokeWidth="2.5" />

        {/* Left waving yellow/amber arm */}
        <path
          d={isCelebrate ? 'M46 112C24 94 18 70 28 54' : 'M46 114C28 108 18 92 22 76'}
          stroke="#FFB84D"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle cx={isCelebrate ? 28 : 22} cy={isCelebrate ? 54 : 74} r="8.5" fill="#FFB84D" stroke="#123C2A" strokeWidth="2" />

        {/* Right arm holding a mini tote bag overflowing with produce */}
        <path d="M154 114C168 118 176 112 178 100" stroke="#FFB84D" strokeWidth="12" strokeLinecap="round" />

        {/* Mini carried grocery tote bag (overflowing with orange/snacks/greens) */}
        <g transform="translate(152, 92)">
          <circle cx="14" cy="4" r="9" fill="#FF8C24" />
          <circle cx="28" cy="2" r="8" fill="#E03E36" />
          <path d="M22 -4C25 -10 34 -9 34 -2" fill="#4C9F38" />
          <rect x="4" y="6" width="38" height="36" rx="9" fill="#FFE0A3" stroke="#123C2A" strokeWidth="2.5" />
          <path d="M12 6C12 -4 34 -4 34 6" stroke="#123C2A" strokeWidth="3" strokeLinecap="round" />
          <rect x="14" y="18" width="18" height="10" rx="4" fill="#123C2A" />
          <circle cx="23" cy="23" r="2.2" fill="#A8E64C" />
        </g>

        {/* Basket top curved rim handles */}
        <path d="M64 82C64 46 138 46 138 82" stroke="#123C2A" strokeWidth="9" strokeLinecap="round" />

        {/* Peeking fresh groceries from behind rim */}
        <circle cx="80" cy="76" r="13" fill="#E03E36" />
        <circle cx="104" cy="72" r="14" fill="#FFB84D" />
        <circle cx="126" cy="76" r="13" fill="#58B341" />

        {/* Anthropomorphic wide rounded green grocery basket body */}
        <rect x="38" y="76" width="126" height="90" rx="34" fill="#123C2A" />
        <rect x="46" y="84" width="110" height="74" rx="28" fill="#A8E64C" />

        {/* Cute basket slats at bottom */}
        <rect x="64" y="138" width="10" height="14" rx="5" fill="#123C2A" fillOpacity="0.16" />
        <rect x="86" y="138" width="10" height="14" rx="5" fill="#123C2A" fillOpacity="0.16" />
        <rect x="108" y="138" width="10" height="14" rx="5" fill="#123C2A" fillOpacity="0.16" />
        <rect x="130" y="138" width="10" height="14" rx="5" fill="#123C2A" fillOpacity="0.16" />

        {/* Expressive eyes */}
        <g transform={isEmpty ? 'rotate(-5 101 112)' : undefined}>
          <circle cx="81" cy="111" r="8.5" fill="#123C2A" />
          <circle cx="121" cy="111" r="8.5" fill="#123C2A" />
          <circle cx="84" cy="108" r="3" fill="#FFFFFF" />
          <circle cx="124" cy="108" r="3" fill="#FFFFFF" />

          {/* Rosy cheeks */}
          <ellipse cx="64" cy="121" rx="7" ry="4.5" fill="#FFB84D" fillOpacity="0.85" />
          <ellipse cx="138" cy="121" rx="7" ry="4.5" fill="#FFB84D" fillOpacity="0.85" />

          {/* Mouth */}
          {isCelebrate ? (
            <path d="M84 123C88 139 114 139 118 123H84Z" fill="#123C2A" />
          ) : isEmpty ? (
            <path d="M90 128C96 123 106 123 112 128" stroke="#123C2A" strokeWidth="4" strokeLinecap="round" />
          ) : (
            <path d="M84 123C92 135 110 135 118 123" stroke="#123C2A" strokeWidth="4.8" strokeLinecap="round" />
          )}
        </g>

        {/* Top lightning badge */}
        <circle cx="148" cy="54" r="14" fill="#FFB84D" />
        <path d="M149 46L144 55H149L146 62" stroke="#123C2A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
