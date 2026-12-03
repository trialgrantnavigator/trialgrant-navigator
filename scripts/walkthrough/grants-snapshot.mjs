// FREE: saves the live US travel-program list (Firestore `grants`, the same
// query as /api/grants/search) to data/grants.json for the recording.
//   node scripts/walkthrough/grants-snapshot.mjs   (Connor's Google Cloud login)
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
initializeApp({ credential: applicationDefault(), projectId: 'trialgrant-navigator' });
const snap = await getFirestore().collection('grants').where('eligible_countries', 'array-contains', 'United States').get();
const grants = snap.docs.map((d) => d.data());
writeFileSync(path.join(HERE, 'data/grants.json'), JSON.stringify({ grants }));
console.log(grants.length, 'programs saved');
