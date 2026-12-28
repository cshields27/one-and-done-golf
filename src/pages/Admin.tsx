import { useState } from 'react';
import { useLeague } from '../league';
import { AdminLeague } from './AdminLeague';
import { AdminRoster } from './AdminRoster';
import { AdminWeek } from './AdminWeek';

const TABS = { Week: AdminWeek, Roster: AdminRoster, 'Money and rules': AdminLeague };

export function AdminPage() {
  const { d } = useLeague();
  const [tab, setTab] = useState<keyof typeof TABS>('Week');
  if (!d.admin)
    return (
      <section>
        <h1>Commissioners only</h1>
      </section>
    );
  const View = TABS[tab];
  return (
    <>
      <section>
        <h1>Commissioner</h1>
        <div className="seg">
          {(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => (
            <button type="button" key={t} aria-pressed={t === tab} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
      </section>
      <View />
    </>
  );
}
