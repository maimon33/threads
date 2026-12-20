// Your own patterns: threads watch --match 'deploy complete' --match '/ERROR \d+/i' -- ./deploy.sh
const toRegex = s => { const m = s.match(/^\/(.+)\/([a-z]*)$/); return m ? new RegExp(m[1], m[2]) : new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'); };

module.exports = {
  id: 'keywords',
  description: 'Rings when output contains text or a /regex/ you pass with --match.',
  create: ({ match = [] }) => {
    const rules = match.map(toRegex);
    return {
      onLine(line) {
        const hit = rules.find(r => r.test(line));
        if (hit) return [{ level: 'needs-you', message: `matched ${hit}: ${line.slice(0, 120)}` }];
      },
    };
  },
};
