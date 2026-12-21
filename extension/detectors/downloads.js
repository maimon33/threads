// Any download that takes over 10s becomes its own thread: done, failed, or stalled for a minute.
const SLOW_MS = 10_000, STALL_MS = 60_000;
const seen = new Map();

export default {
  id: 'downloads',
  description: 'Downloads over 10s: finished, failed, or stalled for a minute.',
  setup(api) {
    const send = (item, level, message, state) => api.post({
      key: `download:${item.id}`, title: `Download ${item.filename?.split(/[\\/]/).pop() || item.url}`,
      source: 'browser', kind: 'download', level, message, state, create: true,
    });
    chrome.downloads.onChanged.addListener(async d => {
      if (!d.state) return;
      const [item] = await chrome.downloads.search({ id: d.id });
      const took = Date.parse(item.endTime || new Date()) - Date.parse(item.startTime);
      if (d.state.current === 'complete' && took > SLOW_MS) send(item, 'done', 'download finished', 'done');
      if (d.state.current === 'interrupted') send(item, 'failed', `download failed: ${item.error || 'interrupted'}`, 'waiting');
      seen.delete(d.id);
    });
    chrome.alarms.create('threads-downloads', { periodInMinutes: 0.5 });
    chrome.alarms.onAlarm.addListener(async a => {
      if (a.name !== 'threads-downloads') return;
      for (const item of await chrome.downloads.search({ state: 'in_progress' })) {
        if (item.paused) continue;
        const s = seen.get(item.id) || (seen.set(item.id, { bytes: item.bytesReceived, at: Date.now(), stalled: false }), seen.get(item.id));
        if (item.bytesReceived !== s.bytes) Object.assign(s, { bytes: item.bytesReceived, at: Date.now(), stalled: false });
        else if (!s.stalled && Date.now() - s.at > STALL_MS) { s.stalled = true; send(item, 'needs-you', 'download stalled'); }
      }
    });
  },
};
