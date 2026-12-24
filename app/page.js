'use client';

import { useState, useEffect, useCallback } from 'react';

function isOnline(lastSeen) {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 10 * 60 * 1000;
}

export default function DashboardPage() {
  const [password, setPassword] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [logs, setLogs] = useState([]);
  const [devices, setDevices] = useState([]);
  const [topDomains, setTopDomains] = useState([]);
  const [msgDevice, setMsgDevice] = useState('');
  const [msgText, setMsgText] = useState('');
  const [statusNote, setStatusNote] = useState('');

  const [filter, setFilter] = useState('all');
  const [selectedDevice, setSelectedDevice] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async (pwd, activeFilter, activeDevice, activeSearch) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        filter: activeFilter,
        device: activeDevice,
        search: activeSearch,
      });
      const res = await fetch(`/api/history?${params.toString()}`, {
        headers: { Authorization: `Bearer ${pwd}` },
      });

      if (res.status === 401) {
        setIsUnlocked(false);
        setError('Incorrect password.');
        return;
      }
      if (!res.ok) throw new Error('Failed to load history logs');

      const data = await res.json();
      setLogs(data.logs || []);
      setDevices(data.devices || []);
      setTopDomains(data.topDomains || []);
      if (!msgDevice && data.devices?.length > 0) {
        setMsgDevice(data.devices[0].deviceName);
      }
      setIsUnlocked(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [msgDevice]);

  useEffect(() => {
    const saved = sessionStorage.getItem('parent_dash_pwd');
    if (saved) {
      setPassword(saved);
      fetchLogs(saved, filter, selectedDevice, search);
    }
  }, [fetchLogs, filter, selectedDevice, search]);

  const handleLogin = (e) => {
    e.preventDefault();
    if (!password.trim()) return;
    sessionStorage.setItem('parent_dash_pwd', password);
    fetchLogs(password, filter, selectedDevice, search);
  };

  const handleLogout = () => {
    sessionStorage.removeItem('parent_dash_pwd');
    setPassword('');
    setLogs([]);
    setIsUnlocked(false);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!msgDevice || !msgText.trim()) return;
    setStatusNote('');
    const res = await fetch('/api/controls', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${password}`,
      },
      body: JSON.stringify({ action: 'sendMessage', deviceName: msgDevice, text: msgText }),
    });
    if (res.ok) {
      setMsgText('');
      setStatusNote(`Message queued for ${msgDevice} (delivers on next 5m sync).`);
    } else {
      setStatusNote('Failed to send message.');
    }
  };

  if (!isUnlocked) {
    return (
      <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl space-y-4"
        >
          <h1 className="text-xl font-semibold">Parent History Dashboard</h1>
          <p className="text-sm text-slate-400">Enter your dashboard password to continue.</p>
          <input
            type="password"
            placeholder="Dashboard password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          />
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-500 rounded-lg py-2 text-sm font-medium transition disabled:opacity-50"
          >
            {loading ? 'Checking...' : 'Unlock Dashboard'}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Browsing History</h1>
            <p className="text-sm text-slate-400">Showing latest {logs.length} visits</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchLogs(password, filter, selectedDevice, search)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm transition"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
            <button
              onClick={handleLogout}
              className="px-3 py-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-sm text-slate-300 transition"
            >
              Lock
            </button>
          </div>
        </div>

        {/* Devices Status & Top Domains */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Devices (Heartbeat)
            </h2>
            <div className="flex flex-wrap gap-2">
              {devices.length === 0 ? (
                <span className="text-xs text-slate-500">No devices synced yet</span>
              ) : (
                devices.map((d) => {
                  const online = isOnline(d.lastSeen);
                  return (
                    <span
                      key={d.deviceName}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs bg-slate-950 border border-slate-800"
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          online ? 'bg-emerald-400' : 'bg-slate-500'
                        }`}
                      />
                      <span className="font-medium text-slate-200">{d.deviceName}</span>
                      <span className="text-slate-500">
                        {d.lastSeen ? new Date(d.lastSeen).toLocaleTimeString() : '—'}
                      </span>
                    </span>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Top Domains
            </h2>
            <div className="flex flex-wrap gap-2">
              {topDomains.length === 0 ? (
                <span className="text-xs text-slate-500">No domain stats yet</span>
              ) : (
                topDomains.map((item) => (
                  <button
                    key={item._id}
                    onClick={() => setSearch(item._id)}
                    className="px-2.5 py-1 rounded-full text-xs bg-slate-950 border border-slate-800 hover:border-blue-500 transition"
                  >
                    {item._id} <span className="text-slate-400">({item.count})</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Send Notification Message */}
        <form
          onSubmit={handleSendMessage}
          className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-3"
        >
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Send Notification to Device
          </h2>
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={msgDevice}
              onChange={(e) => setMsgDevice(e.target.value)}
              className="rounded-lg bg-slate-950 border border-slate-700 px-2 py-1.5 text-sm"
            >
              {devices.map((d) => (
                <option key={d.deviceName} value={d.deviceName}>
                  {d.deviceName}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="e.g. Time for dinner!"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-sm font-medium"
            >
              Send
            </button>
          </div>
        </form>

        {statusNote && (
          <div className="text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-800/60 px-3 py-2 rounded-lg">
            {statusNote}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-col md:flex-row gap-3">
          <input
            type="text"
            placeholder="Search URL, domain, query, title, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-sm focus:outline-none focus:border-blue-500"
          />

          <select
            value={selectedDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            className="rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-sm"
          >
            <option value="all">All Devices</option>
            {devices.map((d) => (
              <option key={d.deviceName} value={d.deviceName}>
                {d.deviceName}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap gap-2">
            {['all', 'incognito', 'normal', 'searches'].map((mode) => (
              <button
                key={mode}
                onClick={() => setFilter(mode)}
                className={`px-3 py-2 rounded-lg text-sm capitalize transition ${
                  filter === mode
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-950 border border-red-800 text-red-300 text-sm">
            {error}
          </div>
        )}

        {/* Logs Table */}
        <div className="overflow-x-auto bg-slate-900 border border-slate-800 rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="p-3 font-medium">Time</th>
                <th className="p-3 font-medium">Device / Profile</th>
                <th className="p-3 font-medium">Flags</th>
                <th className="p-3 font-medium">Page, Query & Navigation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-6 text-center text-slate-500">
                    No history logs found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-800/50">
                    <td className="p-3 whitespace-nowrap text-slate-400 text-xs">
                      <div>{new Date(log.createdAt).toLocaleString()}</div>
                      {log.ip && log.ip !== 'unknown' && (
                        <div className="text-slate-500 mt-0.5">IP: {log.ip}</div>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="font-medium text-slate-200">{log.deviceName}</div>
                      <div className="text-xs text-slate-400">
                        {log.browser} · {log.os}
                      </div>
                      <div className="text-xs text-slate-500">
                        {log.profileEmail !== 'Not signed in'
                          ? log.profileEmail
                          : `Unsigned (${log.profileId})`}
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap space-y-1">
                      <div>
                        {log.incognito ? (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-purple-900/60 text-purple-300 border border-purple-700/50">
                            Incognito
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-300">
                            Normal
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="px-2 py-0.5 rounded-full text-[11px] bg-slate-950 text-slate-400 border border-slate-800">
                          {log.transitionType || 'unknown'}
                        </span>
                      </div>
                    </td>
                    <td className="p-3 max-w-md">
                      {log.searchQuery && (
                        <div className="text-xs text-amber-300 mb-1">
                          Search: <span className="font-semibold">{log.searchQuery}</span>
                        </div>
                      )}
                      <div className="font-medium text-slate-200 truncate">{log.title}</div>
                      <a
                        href={log.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-blue-400 hover:underline truncate block"
                      >
                        {log.url}
                      </a>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
