'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '../context/useAuth';

export default function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const [error, setError] = useState('');
  async function signOut() {
    try {
      await logout();
      router.push('/login');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign out.');
    }
  }
  return (
    <header className="navbar">
      <Link className="brand" href="/">
        <span className="brand-mark">&lt;/&gt;</span>
        <span>
          CodeSentry<span className="text-green">AI</span>
        </span>
      </Link>
      <div className="nav-right">
        <Link className="nav-link" href="/">
          Projects
        </Link>
        <Link className="nav-link" href="/history">
          History
        </Link>
        <span className="user-chip">
          <span className="avatar">{user?.name[0]?.toUpperCase()}</span>
          <span className="user-name">{user?.name}</span>
        </span>
        <button className="quiet-btn" onClick={signOut}>
          Sign out
        </button>
      </div>
      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
    </header>
  );
}
