import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import MergeClient from '@/components/admin/MergeClient';

// ?keep=<id>: from "Merge with…" on a person (Q191), who starts as the one to keep.
export default async function MergePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { userId } = await auth();

  if (!userId) {
    redirect('/sign-in');
  }

  const keep = (await searchParams).keep;
  return <MergeClient keepId={typeof keep === 'string' ? keep : null} />;
}
