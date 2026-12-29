'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import type { Job } from '@/server/claude';

const JobContext = createContext<Job | null>(null);

/** Чим зараз зайнятий Claude у цьому просторі. */
export const useJob = () => useContext(JobContext);

/**
 * Стежить за змінами, яких ця вкладка не робила: розбір від Claude або робота колеги.
 * Коли дані змінилися, сторінка тихо перечитує їх, не скидаючи прокрутку й фокус.
 */
export function PulseProvider({
  workspace,
  revision,
  job,
  children,
}: {
  workspace: string;
  revision: number;
  job: Job | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const seen = useRef(revision);
  const [current, setCurrent] = useState(job);

  useEffect(() => {
    seen.current = revision;
    setCurrent(job);
  }, [revision, job]);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.hidden) return;
      const response = await fetch(`/api/${workspace}/pulse`).catch(() => null);
      if (!response?.ok || stopped) return;
      const pulse: { revision: number; job: Job | null } = await response.json();
      setCurrent(pulse.job);
      if (pulse.revision !== seen.current) {
        seen.current = pulse.revision;
        router.refresh();
      }
    };
    const timer = setInterval(check, 3000);
    document.addEventListener('visibilitychange', check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [workspace, router]);

  return <JobContext value={current}>{children}</JobContext>;
}
