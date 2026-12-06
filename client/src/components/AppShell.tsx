'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navbar from './Navbar';
import { useAuth } from '../context/useAuth';

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const isPublicPage = pathname === '/login' || pathname === '/register';

  useEffect(() => {
    if (!loading && !user && !isPublicPage) router.replace('/login');
    if (!loading && user && isPublicPage) router.replace('/');
  }, [isPublicPage, loading, router, user]);

  if (loading || (!user && !isPublicPage))
    return <div className="screen-center">Loading CodeSentryAI…</div>;
  return (
    <>
      {user && <Navbar />}
      <main className={user ? 'app-main' : ''}>{children}</main>
    </>
  );
}
