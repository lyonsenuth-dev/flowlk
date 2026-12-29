import React from "react";

interface AppLogoProps {
  size?: "sm" | "md" | "lg" | "xl";
  showText?: boolean;
  animate?: boolean;
}

export default function AppLogo({
  size = "md",
  showText = true,
  animate = true
}: AppLogoProps) {
  // Sizing definitions
  const dimensions = {
    sm: { card: "w-8 h-8 rounded-lg", icon: "w-5 h-5", text: "text-xs tracking-widest mt-1" },
    md: { card: "w-11 h-11 rounded-xl", icon: "w-7 h-7", text: "text-[14px] tracking-[0.25em] mt-2" },
    lg: { card: "w-16 h-16 rounded-2xl", icon: "w-10 h-10", text: "text-lg tracking-[0.3em] mt-3" },
    xl: { card: "w-28 h-28 rounded-[2rem]", icon: "w-18 h-18", text: "text-xl tracking-[0.35em] mt-4" }
  }[size];

  return (
    <div className={`flex flex-col items-center justify-center ${animate ? "hover:scale-105 transition-transform duration-300" : ""}`}>
      {/* Icon Card matching the exact dusty Sage Green background from the image */}
      <div 
        id="app-logo-card" 
        className={`${dimensions.card} bg-[#a1b7a4] flex items-center justify-center shadow-lg shadow-black/10 border border-white/10`}
      >
        {/* Custom Handcraft Clipboard SVG mirroring the image precisely */}
        <svg 
          viewBox="0 0 100 100" 
          className={`${dimensions.icon} text-white fill-none stroke-white`}
          style={{ strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" }}
        >
          {/* Clipboard Main Body Outer Frame */}
          <rect x="22" y="24" width="56" height="60" rx="9" />
          
          {/* Top Metallic Hold Clip */}
          <path d="M40 24 v-5 a4 4 0 0 1 4 -4 h12 a4 4 0 0 1 4 4 v5" />
          
          {/* Pencil Slanted Element writing/drawing */}
          <path 
            d="M62 48 l12 -12 l4 4 l-12 12 l-4 1 z" 
            className={`${animate ? "animate-pulse" : ""}`}
            style={{ fill: "white", fillOpacity: 0.15 }} 
          />
          <path d="M70 40 l4 4" /> {/* Pencil detail line */}
          
          {/* Checkmark Item 1 */}
          <path d="M30 42 l3 3 l6 -6" style={{ strokeWidth: 8 }} />
          <line x1="48" y1="38" x2="62" y2="38" />
          <line x1="48" y1="45" x2="56" y2="45" />

          {/* Unchecked Square Box Item 2 */}
          <rect x="30" y="55" width="10" height="10" rx="1.5" />
          <line x1="48" y1="58" x2="70" y2="58" />
          <line x1="48" y1="65" x2="65" y2="65" />

          {/* Unchecked Square Box Item 3 */}
          <rect x="30" y="71" width="10" height="10" rx="1.5" />
          <line x1="48" y1="74" x2="70" y2="74" />
          <line x1="48" y1="81" x2="60" y2="81" />
        </svg>
      </div>

      {/* Elegant Light-weighted tracked "FLOW" typography from original screenshot */}
      {showText && (
        <span 
          className={`${dimensions.text} uppercase font-extrabold text-white text-center font-sans tracking-[0.3em]`}
          style={{ textShadow: "0 2px 10px rgba(0,0,0,0.15)" }}
        >
          FLOW
        </span>
      )}
    </div>
  );
}
