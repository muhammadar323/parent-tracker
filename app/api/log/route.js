export const dynamic = 'force-dynamic';

import clientPromise from '@/lib/mongodb';

export async function POST(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.EXTENSION_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    if (!body.url) {
      return Response.json({ error: 'Missing URL' }, { status: 400 });
    }

    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';

    const logDoc = {
      url: body.url,
      domain: body.domain || '',
      title: body.title || body.url,
      searchQuery: body.searchQuery || '',
      transitionType: body.transitionType || 'unknown',
      transitionQualifiers: Array.isArray(body.transitionQualifiers)
        ? body.transitionQualifiers
        : [],
      incognito: Boolean(body.incognito),
      deviceName: body.deviceName || 'Unnamed Device',
      os: body.os || 'unknown',
      browser: body.browser || 'Unknown',
      profileEmail: body.profileEmail || 'Not signed in',
      profileId: body.profileId || 'unknown',
      ip,
      createdAt: body.timestamp ? new Date(body.timestamp) : new Date(),
    };

    const client = await clientPromise;
    const db = client.db('home_tracker');
    await db.collection('history_logs').insertOne(logDoc);

    // Optional: Discord webhook alert for flagged keywords
    const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
    const rawKeywords = process.env.FLAGGED_KEYWORDS || '';
    const keywords = rawKeywords
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    if (webhookUrl && keywords.length > 0) {
      const haystack = `${logDoc.url} ${logDoc.title} ${logDoc.searchQuery}`.toLowerCase();
      const matched = keywords.find((k) => haystack.includes(k));
      if (matched) {
        const qualifiers =
          logDoc.transitionQualifiers.length > 0
            ? ` (${logDoc.transitionQualifiers.join(', ')})`
            : '';
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content:
              `**Alert (${logDoc.deviceName})**: Matched keyword \`${matched}\`\n` +
              `**Mode:** ${logDoc.incognito ? 'Incognito' : 'Normal'}\n` +
              `**How Reached:** ${logDoc.transitionType}${qualifiers}\n` +
              `**Title:** ${logDoc.title}\n` +
              `**URL:** ${logDoc.url}`,
          }),
        }).catch(() => {});
      }
    }

    return Response.json({ success: true }, { status: 200 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
