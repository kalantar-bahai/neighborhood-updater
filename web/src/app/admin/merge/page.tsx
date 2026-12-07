import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import MergeClient from '@/components/admin/MergeClient';

export default async function MergePage() {
  const { userId } = await auth();

  if (!userId) {
    redirect('/sign-in');
  }

  return <MergeClient />;
}
