import { QueryClientProvider } from '@tanstack/react-query';
import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration } from 'react-router';
import { queryClient } from '@/lib/query-client';
import './app.css';

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><meta charSet="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><Meta /><Links /></head>
      <body>{children}<ScrollRestoration /><Scripts /></body>
    </html>
  );
}

export default function App() {
  return <QueryClientProvider client={queryClient}><Outlet /></QueryClientProvider>;
}

export function HydrateFallback() {
  return <p className="p-6">Loading...</p>;
}

export function ErrorBoundary({ error }: { error: unknown }) {
  return <p role="alert" className="p-6">{isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : 'Unexpected error'}</p>;
}
