'use client';

import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

type Range = 'this_week' | 'this_month' | 'this_year' | 'all_time';

const RANGES: { value: Range; label: string }[] = [
  { value: 'this_week', label: 'This week' },
  { value: 'this_month', label: 'This month' },
  { value: 'this_year', label: 'This year' },
  { value: 'all_time', label: 'All time' },
];

type Track = {
  name: string;
  artist: string;
  album: string | null;
  url: string;
  image: string | null;
};

type RecentListen = Track & { listenedAt: number | null };

type RecentResponse = {
  totalListens: number | null;
  firstListenAt: number | null;
  listens: RecentListen[];
};

type StatsEntry = Track & { count: number };

type StatsResponse = {
  range: Range;
  lastUpdated: number | null;
  listenCount: number | null;
  previousListenCount: number | null;
  artistCount: number | null;
  albumCount: number | null;
  trackCount: number | null;
  artists: StatsEntry[] | null;
  albums: StatsEntry[] | null;
  tracks: StatsEntry[] | null;
};

const fmt = new Intl.NumberFormat('en-US');

function count(n: number | null | undefined): string {
  return typeof n === 'number' ? fmt.format(n) : '—';
}

function dateTime(seconds: number | null): string {
  if (!seconds) return 'Playing now';
  return new Date(seconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

const thumbStyle: CSSProperties = {
  width: 40,
  height: 40,
  objectFit: 'cover',
  borderRadius: 4,
  display: 'block',
};

function Thumb({ src, round = false }: { src: string | null; round?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div
        aria-hidden
        style={{
          ...thumbStyle,
          borderRadius: round ? '50%' : 4,
          background: 'var(--theme-elevation-100)',
          display: 'grid',
          placeItems: 'center',
          color: 'var(--theme-elevation-500)',
        }}
      >
        ♪
      </div>
    );
  }
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      style={{ ...thumbStyle, borderRadius: round ? '50%' : 4 }}
    />
  );
}

function StatCard({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div
      style={{
        padding: '16px 20px',
        border: '1px solid var(--theme-elevation-150)',
        borderRadius: 'var(--style-radius-m, 6px)',
        background: 'var(--theme-elevation-50)',
        minWidth: 0,
      }}
    >
      <div className="field-label unstyled" style={{ marginBottom: 4 }}>
        {label}
      </div>
      <div style={{ fontSize: 28, fontWeight: 600, lineHeight: 1.1 }}>{value}</div>
      {note ? (
        <div style={{ marginTop: 4, fontSize: 12, color: 'var(--theme-elevation-600)' }}>
          {note}
        </div>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 32 }}>
      <h3 style={{ marginBottom: 12 }}>{title}</h3>
      {children}
    </section>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="table-wrap" style={{ overflowX: 'auto' }}>
      <div className="table">
        <table cellPadding="0" cellSpacing="0">
          <thead>
            <tr>
              {head.map((h) => (
                <th key={h}>
                  <span className="field-label unstyled">{h}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  );
}

function TopTable({
  entries,
  kind,
}: {
  entries: StatsEntry[] | null;
  kind: 'artist' | 'album' | 'track';
}) {
  if (!entries) {
    return (
      <p style={{ color: 'var(--theme-elevation-600)' }}>
        ListenBrainz hasn’t calculated this range yet.
      </p>
    );
  }
  if (!entries.length) return <p>No listens in this range.</p>;
  const head =
    kind === 'artist'
      ? ['#', '', 'Artist', 'Plays']
      : ['#', '', kind === 'album' ? 'Album' : 'Track', 'Artist', 'Plays'];
  return (
    <Table head={head}>
      {entries.map((e, i) => (
        <tr key={`${e.artist}-${e.name}`} className={`row-${i + 1}`}>
          <td style={{ width: 32 }}>{i + 1}</td>
          <td style={{ width: 56 }}>
            <Thumb src={e.image} round={kind === 'artist'} />
          </td>
          <td>
            <a href={e.url} target="_blank" rel="noreferrer">
              {e.name}
            </a>
          </td>
          {kind === 'artist' ? null : <td>{e.artist}</td>}
          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{count(e.count)}</td>
        </tr>
      ))}
    </Table>
  );
}

export function ListeningView() {
  const [recent, setRecent] = useState<RecentResponse | null>(null);
  const [recentError, setRecentError] = useState(false);
  const [range, setRange] = useState<Range>('this_month');
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [statsState, setStatsState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    fetch('/api/listenbrainz/recent?count=50')
      .then((res) =>
        res.ok ? (res.json() as Promise<RecentResponse>) : Promise.reject(res.status),
      )
      .then((data) => !cancelled && setRecent(data))
      .catch(() => !cancelled && setRecentError(true));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatsState('loading');
    fetch(`/api/listenbrainz/stats?range=${range}`)
      .then((res) => (res.ok ? (res.json() as Promise<StatsResponse>) : Promise.reject(res.status)))
      .then((data) => {
        if (cancelled) return;
        setStats(data);
        setStatsState('ready');
      })
      .catch(() => !cancelled && setStatsState('error'));
    return () => {
      cancelled = true;
    };
  }, [range]);

  const since = recent?.firstListenAt
    ? `since ${new Date(recent.firstListenAt * 1000).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`
    : undefined;
  const rangeLabel = RANGES.find((r) => r.value === range)?.label ?? '';
  const change =
    stats?.listenCount != null && stats.previousListenCount != null
      ? `${fmt.format(stats.previousListenCount)} the period before`
      : undefined;

  return (
    <div style={{ paddingBottom: 48 }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 16,
          marginTop: 8,
        }}
      >
        <StatCard
          label="Total listens"
          value={recentError ? '—' : count(recent?.totalListens)}
          note={since}
        />
        <StatCard
          label={`Listens · ${rangeLabel}`}
          value={count(stats?.listenCount)}
          note={change}
        />
        <StatCard label={`Artists · ${rangeLabel}`} value={count(stats?.artistCount)} />
        <StatCard label={`Albums · ${rangeLabel}`} value={count(stats?.albumCount)} />
        <StatCard label={`Tracks · ${rangeLabel}`} value={count(stats?.trackCount)} />
      </div>

      <div
        role="group"
        aria-label="Stats range"
        style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 24, alignItems: 'center' }}
      >
        {RANGES.map((r) => (
          <button
            key={r.value}
            type="button"
            className={`btn btn--size-small ${range === r.value ? 'btn--style-primary' : 'btn--style-secondary'}`}
            aria-pressed={range === r.value}
            onClick={() => setRange(r.value)}
            style={{ margin: 0 }}
          >
            {r.label}
          </button>
        ))}
        <span style={{ fontSize: 12, color: 'var(--theme-elevation-600)', marginLeft: 8 }}>
          {statsState === 'loading'
            ? 'Loading…'
            : statsState === 'error'
              ? 'Could not load stats from ListenBrainz.'
              : stats?.lastUpdated
                ? `ListenBrainz updated these ${new Date(stats.lastUpdated * 1000).toLocaleString()}`
                : null}
        </span>
      </div>

      {statsState === 'ready' && stats ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))',
            columnGap: 32,
          }}
        >
          <Section title="Top artists">
            <TopTable entries={stats.artists} kind="artist" />
          </Section>
          <Section title="Top albums">
            <TopTable entries={stats.albums} kind="album" />
          </Section>
          <Section title="Top tracks">
            <TopTable entries={stats.tracks} kind="track" />
          </Section>
        </div>
      ) : null}

      <Section title="Recent plays">
        {recentError ? (
          <p>Could not load recent listens from ListenBrainz.</p>
        ) : !recent ? (
          <p>Loading…</p>
        ) : !recent.listens.length ? (
          <p>No listens yet.</p>
        ) : (
          <Table head={['', 'Track', 'Artist', 'Album', 'Played']}>
            {recent.listens.map((l, i) => (
              <tr key={`${l.listenedAt}-${l.name}`} className={`row-${i + 1}`}>
                <td style={{ width: 56 }}>
                  <Thumb src={l.image} />
                </td>
                <td>
                  <a href={l.url} target="_blank" rel="noreferrer">
                    {l.name}
                  </a>
                </td>
                <td>{l.artist}</td>
                <td>{l.album ?? '—'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{dateTime(l.listenedAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Section>
    </div>
  );
}
