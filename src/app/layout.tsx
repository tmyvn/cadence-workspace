import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Cadence — Personal Workspace',
  description:
    'Minimal local-first personal workspace built around Projects -> Tasks, Kanban, Timeline, Google Calendar, and Pomodoro Focus Mode.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-[#FAF9F7] dark:bg-stone-950 text-stone-900 dark:text-stone-100 antialiased">
        {children}
      </body>
    </html>
  );
}
