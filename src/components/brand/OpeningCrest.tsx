import { openingTraces } from "./opening-traces";

export function OpeningCrest({ draw = false }: { draw?: boolean }) {
  return (
    <svg aria-hidden="true" className="fk-opening-crest" data-draw={draw} viewBox="0 0 192 192" width="136" height="136">
      <g className="fk-opening-trace" fill="none" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
        {openingTraces.map(({ stroke, path }) => <path key={path} pathLength="1" stroke={stroke} d={path} />)}
      </g>
      <image className="fk-opening-crest-image" href="/pwa/icon-192.png" width="192" height="192" />
    </svg>
  );
}
