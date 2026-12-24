export const dynamic = 'force-dynamic';

import clientPromise from '@/lib/mongodb';

export async function POST(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.EXTENSION_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();

    // Support both batched { logs: [...] } and a single log object
    const rawItems = Array.isArray(body.logs) ? body.logs : [body];
    const validItems = rawItems.filter((item) => item && item.url);

    if (validItems.length === 0) {
      return Response.json({ error: 'Missing URL' }, { status: 400 });
    }

    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      'unknown';

    const logDocs = validItems.map((item) => ({
      url: item.url,
      domain: item.domain || '',
      title: item.title || item.url,
      searchQuery: item.searchQuery || '',
      transitionType: item.transitionType || 'unknown',
      transitionQualifiers: Array.isArray(item.transitionQualifiers)
        ? item.transitionQualifiers
        : [],
      incognito: Boolean(item.incognito),
      deviceName: item.deviceName || 'Unnamed Device',
      os: item.os || 'unknown',
      browser: item.browser || 'Unknown',
      profileEmail: item.profileEmail || 'Not signed in',
      profileId: item.profileId || 'unknown',
      ip,
      createdAt: item.timestamp ? new Date(item.timestamp) : new Date(),
    }));

    const client = await clientPromise;
    const db = client.db('home_tracker');
    await db.collection('history_logs').insertMany(logDocs);

    // Optional: Discord webhook alert for flagged keywords across the whole batch
    const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
    const rawKeywords = process.env.FLAGGED_KEYWORDS || '';
    const keywords = rawKeywords
      .split(',')
      .map((k) => k.trim().toLowerCase())
      .filter(Boolean);

    if (webhookUrl && keywords.length > 0) {
      for (const logDoc of logDocs) {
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
          }).catch(() => { });
        }
      }
    }

    return Response.json({ success: true, saved: logDocs.length }, { status: 200 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
