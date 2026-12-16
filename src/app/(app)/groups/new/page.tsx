import type { Metadata } from 'next';
import { NewGroupForm } from './new-group-form';

export const metadata: Metadata = { title: 'New group' };

export default function NewGroupPage() {
  return <NewGroupForm />;
}
