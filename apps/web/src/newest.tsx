import { useEffect, useState } from 'react';

const EVERY_MS = 5 * 60_000;

/** The files a page is made of. Another build has other names for them. */
export const filesOf = (html: string): string => [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]).sort().join();
/** What this page came with. Nothing in development, where there are no builds. */
const mine = typeof document === 'undefined' ? '' : filesOf(document.documentElement.outerHTML);

/** Whether the server has another build than `have`. Without an answer it says no: the game works as it is. */
export async function isOutdated(have: string): Promise<boolean> {
  try {
    const answer = await fetch('/', { cache: 'no-store' }), there = answer.ok ? filesOf(await answer.text()) : '';
    return there !== '' && there !== have;
  } catch { return false; }
}

/** Only when there is a newer version. Not during a match: it loads the page again. A room is entered again by itself. */
export function NewVersion({ before }: { before?: () => void }) {
  const [is, setIs] = useState(false);
  useEffect(() => {
    if (!mine || is) return;
    let gone = false;
    const look = () => { if (!document.hidden) void isOutdated(mine).then((outdated) => { if (!gone && outdated) setIs(true); }); };
    look();
    // On a home screen the game stays open for days.
    document.addEventListener('visibilitychange', look);
    const timer = setInterval(look, EVERY_MS);
    return () => { gone = true; document.removeEventListener('visibilitychange', look); clearInterval(timer); };
  }, [is]);
  return <div className="news" role="status">{is && <button type="button" onClick={() => { before?.(); location.reload(); }}><span>Tem uma versão nova</span><b>Atualizar</b></button>}</div>;
}
