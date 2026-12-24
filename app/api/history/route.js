export const dynamic = 'force-dynamic';

import clientPromise from '@/lib/mongodb';

export async function GET(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.DASHBOARD_PASSWORD}`) {
    return Response.json({ error: 'Invalid password' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const filter = searchParams.get('filter') || 'all'; // all | incognito | normal | searches
    const device = searchParams.get('device') || 'all';
    const search = (searchParams.get('search') || '').trim();

    const query = {};
    if (filter === 'incognito') query.incognito = true;
    if (filter === 'normal') query.incognito = false;
    if (filter === 'searches') query.searchQuery = { $ne: '' };
    if (device !== 'all') query.deviceName = device;

    if (search) {
      query.$or = [
        { url: { $regex: search, $options: 'i' } },
        { title: { $regex: search, $options: 'i' } },
        { domain: { $regex: search, $options: 'i' } },
        { searchQuery: { $regex: search, $options: 'i' } },
        { profileEmail: { $regex: search, $options: 'i' } },
      ];
    }

    const client = await clientPromise;
    const db = client.db('home_tracker');
    const historyCol = db.collection('history_logs');

    const [logs, deviceDocs, topDomains] = await Promise.all([
      historyCol.find(query).sort({ createdAt: -1 }).limit(200).toArray(),
      db.collection('devices').find({}).sort({ lastSeen: -1 }).toArray(),
      historyCol
        .aggregate([
          { $match: { domain: { $ne: '' } } },
          { $group: { _id: '$domain', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
          { $limit: 5 },
        ])
        .toArray(),
    ]);

    return Response.json(
      { logs, devices: deviceDocs, topDomains },
      { status: 200 }
    );
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
