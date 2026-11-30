import { OpeningCrest } from "@/components/brand/OpeningCrest";

export default function Loading() {
  return (
    <main className="fk-opening-screen" aria-label="Racha Fortalaka">
      <OpeningCrest />
      <p role="status" className="sr-only">Carregando o Fortalaka</p>
    </main>
  );
}
