import AuthClient from './AuthClient';

export const dynamic = 'force-dynamic';

interface AuthPageProps {
  searchParams: Promise<{ error?: string | string[] }>;
}

export default async function AuthPage({ searchParams }: AuthPageProps) {
  const resolvedParams = await searchParams;
  const rawError = resolvedParams.error;
  const initialError = typeof rawError === 'string' ? rawError : Array.isArray(rawError) ? rawError[0] : null;

  return <AuthClient initialError={initialError} />;
}
