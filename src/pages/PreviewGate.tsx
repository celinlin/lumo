import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { Mascot } from '@/components/Mascot';
import { Button } from '@/components/ui';
import { BRAND } from '@shared/brand';

/**
 * Static preview (GitHub Pages) has no server: accounts, the agent and submissions can't run there.
 * Instead of faking them, we explain it and offer the full app via GitHub Codespaces.
 */
export const CODESPACES_URL = 'https://codespaces.new/celinlin/lumo?quickstart=1';

export default function PreviewGate() {
  const { locale } = useI18n();
  const fr = locale === 'fr';
  return (
    <main className="grid min-h-dvh place-items-center px-5 py-16">
      <div className="w-full max-w-md text-center">
        <Mascot pose="blocked" size={150} sticker className="mx-auto" />
        <p className="eyebrow mt-6">{fr ? 'Aperçu en ligne' : 'Online preview'}</p>
        <h1 className="mt-3 font-display text-[34px] font-extrabold leading-[1] tracking-[-0.005em]">
          {fr ? <>L'appli complète a besoin de <span className="font-serif font-medium italic text-accent-ink">son serveur</span>.</> : <>The full app needs <span className="font-serif font-medium italic text-accent-ink">its server</span>.</>}
        </h1>
        <p className="mt-4 text-[15.5px] leading-relaxed text-muted">
          {fr
            ? `Cette page est hébergée sur GitHub Pages, qui ne fait tourner aucun serveur. Les comptes, ${BRAND.agentName} et l'envoi des candidatures en ont besoin : ils ne sont donc pas simulés ici.`
            : `This page is hosted on GitHub Pages, which runs no server. Accounts, ${BRAND.agentName} and application sending need one, so they aren't simulated here.`}
        </p>
        <div className="mt-8 flex flex-col gap-3">
          <a href={CODESPACES_URL} target="_blank" rel="noreferrer">
            <Button size="lg" full>{fr ? 'Lancer l\'appli complète (Codespaces)' : 'Launch the full app (Codespaces)'}</Button>
          </a>
          <Link to="/"><Button size="lg" variant="secondary" full>{fr ? 'Revenir à la présentation' : 'Back to the overview'}</Button></Link>
        </div>
        <p className="mt-5 text-[13px] text-muted">{fr ? 'Lancement en 3 à 4 minutes sur ton compte GitHub, puis « Essayer la démo ».' : 'Starts in 3–4 minutes on your GitHub account, then "Try the demo".'}</p>
      </div>
    </main>
  );
}
