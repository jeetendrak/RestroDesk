import { doc, getDocFromServer } from 'firebase/firestore';
import { db } from './config';

let connectionChecked = false;

export async function testConnection(): Promise<boolean> {
  if (connectionChecked) return true;
  connectionChecked = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore appears offline. Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}
