export function OpeningCrest({ draw = false }: { draw?: boolean }) {
  return (
    <svg aria-hidden="true" className="fk-opening-crest" data-draw={draw} viewBox="0 0 192 192" width="136" height="136">
      <g className="fk-opening-trace" fill="none" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        <path pathLength="1" stroke="#fafafa" d="M96 12a84 84 0 1 1 0 168 84 84 0 1 1 0-168Z" />
        <path pathLength="1" stroke="#f45a65" d="M119 29a70 70 0 0 1 43 118" />
        <path pathLength="1" stroke="#fafafa" d="M68 69c10-4 19-12 29-16 8-4 17-6 24-1" />
        <path pathLength="1" stroke="#fafafa" d="M128 48c11 4 17 14 14 25-4 14-15 23-26 22-12-1-14-9-19-17-4-6-8-8-12-5" />
        <path pathLength="1" stroke="#fafafa" d="m67 77-9 12 6 3-5 4 5 4-5 5 7 5c4 1 9-1 11-5 2-3 0-6 3-9l6-2-3-9 9 9 9 1 14 10-7 4 7 7-10 3c-3-4-6-9-12-9-5 0-6 6-11 14l10-1" />
        <path pathLength="1" stroke="#f45a65" d="M31 136a71 71 0 0 0 71 33" />
        <path pathLength="1" stroke="#fafafa" d="M44 117c9 3 14 6 23 13" />
        <path pathLength="1" stroke="#fafafa" d="M94 136c4-8 7-16 13-15 5 2 2 9 5 13l5-8 5-2 5 6 5-3" />
        <path pathLength="1" stroke="#fafafa" d="M129 118c6-2 10-2 15 1" />
      </g>
      <image className="fk-opening-crest-image" href="/pwa/icon-192.png" width="192" height="192" />
    </svg>
  );
}
