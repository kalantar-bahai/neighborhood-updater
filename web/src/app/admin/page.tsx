import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { signInUrl } from '@/lib/signInRecovery';
import AdminClient from '@/components/admin/AdminClient';

export default async function AdminPage() {
  const { userId } = await auth();

  if (!userId) {
    redirect(signInUrl('/admin'));
  }

  return <AdminClient />;
}
