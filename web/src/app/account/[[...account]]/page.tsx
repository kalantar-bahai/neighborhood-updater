import { UserProfile } from '@clerk/nextjs';
import AppHeader, { HeaderProvider } from '@/components/AppHeader';
import { getAdminClusters } from '@/lib/clusterNotebook';
import { lookupIsAdmin } from '@/lib/admin';

// Catch-all route ([[...account]]): <UserProfile /> with path routing needs its
// sub-pages (security, etc.) to resolve under /account/*. The app's one header on top, with Admin by Home's check.
export default async function AccountPage() {
  const isAdmin = await lookupIsAdmin(getAdminClusters);
  return (
    <HeaderProvider isAdmin={isAdmin}>
      <AppHeader title="My account" page="account" />
      <div className="picker-container" style={{ display: 'flex', justifyContent: 'center', paddingBottom: 40 }}>
        <UserProfile path="/account" />
      </div>
    </HeaderProvider>
  );
}
