import { OpeningCrest } from "@/components/brand/OpeningCrest";
import { OpenFortalaka } from "@/components/pwa/OpenFortalaka";

export default function OpeningPage() {
  return (
    <main className="fk-opening-screen" aria-label="Racha Fortalaka">
      <OpeningCrest />
      <div className="fk-opening-action"><OpenFortalaka /></div>
    </main>
  );
}
