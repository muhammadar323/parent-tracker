export const dynamic = 'force-dynamic';


import clientPromise from '@/lib/mongodb';

export async function POST(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.DASHBOARD_PASSWORD}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { action, deviceName, text } = await req.json();
    const client = await clientPromise;
    const db = client.db('home_tracker');

    if (action === 'sendMessage' && deviceName && text) {
      await db.collection('messages').insertOne({
        deviceName,
        text: text.trim(),
        delivered: false,
        createdAt: new Date(),
      });
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Invalid action' }, { status: 400 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
