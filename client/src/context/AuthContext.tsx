'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../services/api';
import { AuthContext } from './auth-context';
import type { User } from '../types';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<{ user: User }>('/auth/me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string): Promise<User> {
    const data = await api<{ user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    setUser(data.user);
    return data.user;
  }

  async function register(name: string, email: string, password: string): Promise<User> {
    const data = await api<{ user: User }>('/auth/register', {
      method: 'POST',
      body: { name, email, password }
    });
    setUser(data.user);
    return data.user;
  }

  async function logout(): Promise<void> {
    await api('/auth/logout', { method: 'POST' });
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
