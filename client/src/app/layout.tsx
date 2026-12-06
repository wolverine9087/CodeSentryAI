import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from '../components/Providers';
import AppShell from '../components/AppShell';

export const metadata: Metadata = {
  title: 'CodeSentryAI',
  description: 'Review source code, inspect findings, and commit corrected files to GitHub.'
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <AppShell>{children}</AppShell>
        </Providers>
      </body>
    </html>
  );
}
