'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';

type Digest = { id: string; text: string; prCount: number; createdAt: string };

export default function DigestsPage() {
  const { repoId } = useParams<{ repoId: string }>();
  const [digests, setDigests] = useState<Digest[]>([]);
  const [loading, setLoading] = useState(true);
  const PAGE_SIZE = 20;

  useEffect(() => {
    fetch(`http://127.0.0.1:3001/api/repos/${repoId}/digests?limit=${PAGE_SIZE}`)
      .then((r) => r.json())
      .then((data) => {
        setDigests(data);
        setLoading(false);
      });
  }, [repoId]);

  const formatAge = (iso: string) => {
    const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
    return days === 0 ? 'today' : `${days}d ago`;
  };

  if (loading) return <p>Loading digests…</p>;
  if (digests.length === 0) return <p>No digests yet</p>;

  return (
    <div>
      <h1>Weekly digests</h1>
      <ul>
        {digests.map((d) => (
          <li key={d.id}>
            <strong>{formatAge(d.createdAt)}</strong> — {d.prCount} PRs
            <p>{d.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
