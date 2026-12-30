import { redirect } from 'next/navigation';
// The login page sends people who are signed in to the first page for their role.
export default function Home(){ redirect('/login'); }
