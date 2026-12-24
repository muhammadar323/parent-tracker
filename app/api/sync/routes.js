export const dynamic = 'force-dynamic';

import clientPromise from '@/lib/mongodb';

export async function POST(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.EXTENSION_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { deviceName } = await req.json();
    const name = deviceName || 'Unnamed Device';
    const client = await clientPromise;
    const db = client.db('home_tracker');

    await db.collection('devices').updateOne(
      { deviceName: name },
      { $set: { lastSeen: new Date() } },
      { upsert: true }
    );

    const message = await db.collection('messages').findOneAndUpdate(
      { deviceName: name, delivered: false },
      { $set: { delivered: true, deliveredAt: new Date() } },
      { sort: { createdAt: 1 } }
    );

    return Response.json({ message: message || null }, { status: 200 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
