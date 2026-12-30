import React from 'react';

// Original hand-crafted vector panoramic mural inspired by Nepali gouache & woodblock traditions.
// Zero external image dependency, razor-sharp at every screen size, subtle depth layering.
export default function HimalayaMural() {
  return (
    <svg
      viewBox="0 0 1440 380"
      preserveAspectRatio="xMidYMax slice"
      className="block h-[220px] w-full sm:h-[310px] lg:h-[370px]"
      role="img"
      aria-label="Illustrated Himalayan mountain landscape with terraced green hills and Nepali pagoda village"
    >
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#0d4378" />
          <stop offset="100%" stopColor="#125596" />
        </linearGradient>
        <linearGradient id="hillFar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2f6653" />
          <stop offset="100%" stopColor="#224c3d" />
        </linearGradient>
        <linearGradient id="hillMid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3c7a4e" />
          <stop offset="100%" stopColor="#225236" />
        </linearGradient>
        <linearGradient id="hillNear" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2c633b" />
          <stop offset="100%" stopColor="#173a25" />
        </linearGradient>
      </defs>

      {/* Deep Himalayan Indigo Sky */}
      <rect width="1440" height="380" fill="url(#sky)" />

      {/* Traditional Curling White Clouds */}
      {[
        'M110,95 c18,-22 52,-18 62,4 c24,-8 46,8 38,28 c12,4 16,22 2,30 h-112 c-16,-4 -18,-28 -2,-34 c-8,-12 0,-28 12,-28 z',
        'M420,122 c12,-18 40,-16 48,2 c18,-6 34,8 28,22 c8,4 10,16 0,20 h-84 c-12,-2 -12,-20 -2,-24 c-4,-10 2,-20 10,-20 z',
        'M1030,130 c16,-20 44,-14 52,6 c20,-6 38,6 32,22 c10,2 12,18 0,24 h-94 c-12,-4 -14,-22 0,-28 c-6,-10 0,-24 10,-24 z',
        'M1245,86 c18,-24 50,-16 58,4 c22,-4 44,12 36,30 c10,4 10,18 -2,22 c-20,6 -42,-4 -56,6 c-14,10 -44,6 -52,-8 c-12,-6 -10,-28 4,-32 c-2,-10 4,-22 12,-22 z',
      ].map((d, i) => (
        <g key={i}>
          <path d={d} fill="#f7f4ec" stroke="#0d4378" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      ))}

      {/* Back Snow Peaks (Machhapuchhre / Annapurna / Everest inspired) */}
      <g stroke="#295284" strokeWidth="1.6" strokeLinejoin="round">
        {/* Left range */}
        <polygon points="40,260 155,155 245,260" fill="#eef2f7" />
        <polygon points="155,155 188,205 245,260" fill="#c9d7e8" />
        <polygon points="190,265 305,132 415,265" fill="#f8fafc" />
        <polygon points="305,132 340,192 415,265" fill="#c4d3e6" />
        <path d="M305,132 L285,172 L262,195 M305,132 L322,165 L350,208" fill="none" stroke="#476c99" strokeWidth="1.2" />

        {/* Center Grand Twin Peaks */}
        <polygon points="370,275 590,82 770,275" fill="#ffffff" />
        <polygon points="590,82 628,155 770,275" fill="#bfd0e5" />
        <path d="M590,82 L555,138 L525,175 L475,215 M590,82 L612,132 L600,178 M590,82 L650,152 L705,218" fill="none" stroke="#3c6496" strokeWidth="1.4" />

        <polygon points="620,270 815,105 995,270" fill="#f9fbfe" />
        <polygon points="815,105 848,165 995,270" fill="#c6d5e8" />
        <path d="M815,105 L780,155 L745,205 M815,105 L842,158 L895,210" fill="none" stroke="#456b9c" strokeWidth="1.3" />

        {/* Right range */}
        <polygon points="940,268 1105,148 1265,268" fill="#f4f7fb" />
        <polygon points="1105,148 1142,202 1265,268" fill="#c7d5e7" />
        <polygon points="1180,265 1315,168 1460,265" fill="#eef3f8" />
        <polygon points="1315,168 1345,212 1460,265" fill="#c4d3e6" />
      </g>

      {/* Far Forested Foothills */}
      <path
        d="M0,260 Q140,210 290,248 T580,232 T900,245 T1220,226 T1440,252 L1440,380 L0,380 Z"
        fill="url(#hillFar)"
        stroke="#18382c"
        strokeWidth="1.5"
      />

      {/* Mid Hills + Terraced Rice Fields */}
      <path
        d="M0,290 Q180,240 370,278 T760,258 T1150,272 T1440,264 L1440,380 L0,380 Z"
        fill="url(#hillMid)"
        stroke="#143322"
        strokeWidth="1.5"
      />
      {/* Terraces */}
      <g fill="none" stroke="#a6c47e" strokeWidth="3.2" strokeLinecap="round" opacity="0.65">
        <path d="M620,296 Q705,280 785,296" />
        <path d="M635,308 Q708,292 778,308" />
        <path d="M652,320 Q712,306 768,320" />
        <path d="M1060,304 Q1135,292 1205,304" />
        <path d="M1076,316 Q1138,304 1192,316" />
      </g>

      {/* Traditional Nepali Pagoda Temple (Right Ridge) */}
      <g transform="translate(930, 224)">
        <rect x="16" y="42" width="46" height="28" fill="#a84a31" stroke="#3b1d14" strokeWidth="1.3" />
        <rect x="26" y="25" width="26" height="17" fill="#c2593b" stroke="#3b1d14" strokeWidth="1.2" />
        <polygon points="2,42 39,28 76,42" fill="#463529" stroke="#231912" strokeWidth="1.2" />
        <polygon points="14,26 39,13 64,26" fill="#463529" stroke="#231912" strokeWidth="1.2" />
        <polygon points="26,14 39,2 52,14" fill="#d9a441" stroke="#614412" strokeWidth="1" />
        <rect x="33" y="54" width="12" height="16" fill="#2d1b14" />
        {/* Side red-brick houses */}
        <rect x="-46" y="44" width="44" height="26" fill="#c76846" stroke="#3b1d14" strokeWidth="1.2" />
        <polygon points="-52,44 -24,30 4,44" fill="#544134" />
        <rect x="-36" y="52" width="8" height="8" fill="#f7f1e6" />
        <rect x="-18" y="52" width="8" height="8" fill="#f7f1e6" />
      </g>

      {/* Left Hilltop Stupa / Shrine */}
      <g transform="translate(175, 232)">
        <rect x="6" y="40" width="42" height="24" fill="#e9e0d2" stroke="#3a332a" strokeWidth="1.2" />
        <polygon points="0,40 27,26 54,40" fill="#5e493b" />
        <polygon points="10,27 27,15 44,27" fill="#4a382c" />
        <line x1="27" y1="15" x2="27" y2="5" stroke="#d9a441" strokeWidth="2.5" />
      </g>

      {/* Winding Stone Trail */}
      <path
        d="M415,380 C475,355 510,336 470,318 C435,302 520,285 600,280"
        fill="none"
        stroke="#ddd0b8"
        strokeWidth="12"
        strokeLinecap="round"
        opacity="0.7"
      />
      <path
        d="M415,380 C475,355 510,336 470,318 C435,302 520,285 600,280"
        fill="none"
        stroke="#8d7f6a"
        strokeWidth="2"
        strokeDasharray="4 7"
      />

      {/* Near Foreground Canopy & Hills */}
      <path
        d="M0,322 Q160,290 340,332 T720,316 T1100,336 T1440,308 L1440,380 L0,380 Z"
        fill="url(#hillNear)"
      />

      {/* Stylized Round Foliage Clusters + Red Rhododendron Accents */}
      {[
        [60, 336, 36, '#1c4d2e'], [115, 348, 30, '#2a6b3e'], [240, 344, 34, '#1b472b'],
        [320, 355, 28, '#29653c'], [840, 344, 36, '#1b472b'], [900, 356, 30, '#2f7242'],
        [1025, 348, 32, '#1e5030'], [1285, 338, 38, '#1b472b'], [1365, 350, 34, '#2a683e'],
      ].map(([cx, cy, r, fill], idx) => (
        <circle key={idx} cx={cx} cy={cy} r={r} fill={fill} stroke="#10291a" strokeWidth="1.2" />
      ))}
      {/* Rhododendron blossoms (Lali Gurans) */}
      {[
        [110, 340], [122, 346], [104, 349],
        [895, 346], [908, 352], [886, 356],
        [1355, 340], [1370, 346], [1348, 352],
      ].map(([x, y], i) => (
        <circle key={`f-${i}`} cx={x} cy={y} r="3.2" fill="#e0522b" />
      ))}

      {/* Subtle Tiny Mountain Village Cottages */}
      {[
        [295, 308], [335, 316], [790, 302], [1165, 306],
      ].map(([x, y], i) => (
        <g key={`h-${i}`} transform={`translate(${x},${y})`}>
          <rect x="0" y="8" width="26" height="16" fill="#ebe1cf" stroke="#3a332a" strokeWidth="1" />
          <polygon points="-3,8 13,-1 29,8" fill="#b44b2c" />
          <rect x="10" y="14" width="6" height="10" fill="#3b2820" />
        </g>
      ))}
    </svg>
  );
}
