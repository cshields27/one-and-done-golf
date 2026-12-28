import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Api } from './data/api';
import type { League } from './domain/types';
import { Ctx } from './league';
import { AdminPage } from './pages/Admin';
import { Join } from './pages/Join';
import { PickPage } from './pages/PickPage';
import { RecordsPage } from './pages/Records';
import { RulesPage } from './pages/Rules';
import { StandingsPage } from './pages/Standings';
import { WeeksPage } from './pages/Weeks';

const PAGES = {
  pick: PickPage,
  standings: StandingsPage,
  weeks: WeeksPage,
  rules: RulesPage,
  records: RecordsPage,
  commissioner: AdminPage,
};
const LABELS = {
  pick: 'Pick',
  standings: 'Standings',
  weeks: 'Weeks',
  rules: 'Rules',
  records: 'Records',
  commissioner: 'Commissioner',
};
type Page = keyof typeof PAGES;
const here = (): Page => {
  const h = location.hash.slice(1);
  return h in PAGES ? (h as Page) : 'pick';
};

export function App({ api }: { api: Api }) {
  const [email, setEmail] = useState<string | null>();
  const [d, setD] = useState<League | null>();
  const [error, setError] = useState('');
  const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState<Page>(here);

  const boot = useCallback(async () => {
    setError('');
    try {
      const who = await api.email();
      setEmail(who);
      if (who) setD(await api.load());
    } catch (e) {
      setError((e as Error).message);
    }
  }, [api]);
  useEffect(() => {
    void boot();
    const go = () => {
      setPage(here());
      scrollTo(0, 0);
    };
    addEventListener('hashchange', go);
    return () => removeEventListener('hashchange', go);
  }, [boot]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.bad ? 7000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const ready = d != null; // the tabs only exist once the league has loaded
  useEffect(() => {
    document.querySelector('nav [aria-current]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [page, ready]);

  const run = useCallback(
    async (change: () => Promise<unknown>, done: string) => {
      setBusy(true);
      try {
        await change();
        setD(await api.load());
        setToast({ text: done, bad: false });
        return true;
      } catch (e) {
        setToast({ text: (e as Error).message, bad: true });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [api],
  );
  const ctx = useMemo(() => (d ? { d, api, run, busy } : null), [d, api, run, busy]);

  if (error)
    return (
      <Gate title="The league could not load">
        <p>{error}</p>
        <button type="button" className="main" onClick={boot}>
          Try again
        </button>
      </Gate>
    );
  if (email === null)
    return (
      <Gate title="PGA Golf League">
        <p>One-and-done pick ’em, 2027 season.</p>
        <button type="button" className="main" onClick={() => api.signIn().catch((e) => setError(e.message))}>
          Sign in with Google
        </button>
      </Gate>
    );
  if (email && d === null)
    return (
      <Gate title="Join the league">
        <Join api={api} email={email} onJoined={boot} />
      </Gate>
    );
  if (!ctx || !d) return <Gate title="Loading the league" />;

  const View = PAGES[page];
  return (
    <Ctx value={ctx}>
      <header className="top">
        <strong>
          {d.settings.league_name} {d.settings.season}
        </strong>
        {!api.demo && (
          <button type="button" className="link" onClick={() => api.signOut().then(() => location.reload())}>
            Sign out
          </button>
        )}
      </header>
      {api.demo && (
        <p className="demo">
          Practice league with made-up people and scores. Change anything you like. It resets when you
          refresh.
        </p>
      )}
      <nav aria-label="Pages">
        {(Object.keys(PAGES) as Page[])
          .filter((p) => p !== 'commissioner' || d.admin)
          .map((p) => (
            <a key={p} href={`#${p}`} aria-current={p === page ? 'page' : undefined}>
              {LABELS[p]}
            </a>
          ))}
      </nav>
      <main>
        <View />
      </main>
      <div role="status" className={toast ? `toast ${toast.bad ? 'bad' : ''}` : 'sr'}>
        {toast?.text}
      </div>
    </Ctx>
  );
}

function Gate({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="gate">
      <div>
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  );
}
