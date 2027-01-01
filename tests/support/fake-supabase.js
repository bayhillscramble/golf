// Stands in for the Supabase library in tests: same calls, but everything lives in this browser.
// localStorage.docs: 'kind/id' -> value. localStorage.posts: the Clubhouse. localStorage.offline: every call fails.
(() => {
  const ME = '11111111-1111-4111-8111-111111111111';
  const read = (key, empty) => JSON.parse(localStorage[key] || empty);
  const write = (key, value) => (localStorage[key] = JSON.stringify(value));
  const OFFLINE = { data: null, error: { message: 'Failed to fetch', code: '' } };
  const answer = (run) =>
    new Promise((resolve) => setTimeout(() => resolve(localStorage.offline ? OFFLINE : run()), 5));
  const ok = (data = null) => ({ data, error: null });

  class Query {
    constructor(table) {
      Object.assign(this, { table, op: 'select', where: {} });
    }
    select() {
      return this;
    }
    order() {
      return this;
    }
    range(from) {
      this.from = from;
      return this;
    }
    eq(column, value) {
      this.where[column] = value;
      return this;
    }
    maybeSingle() {
      this.single = true;
      return this;
    }
    upsert(rows, options = {}) {
      return Object.assign(this, { op: 'upsert', rows: [rows].flat(), keep: options.ignoreDuplicates });
    }
    insert(rows) {
      return this.upsert(rows);
    }
    delete() {
      this.op = 'delete';
      return this;
    }
    run() {
      if (this.table !== 'docs') return ok(this.op === 'select' && !this.single ? [] : null);
      const docs = read('docs', '{}');
      if (this.op === 'upsert') {
        this.rows.forEach((r) => {
          const key = `${r.kind}/${r.id}`;
          if (!this.keep || !docs[key]) docs[key] = r.data;
        });
        write('docs', docs);
        return ok();
      }
      if (this.op === 'delete') {
        delete docs[`${this.where.kind}/${this.where.id}`];
        write('docs', docs);
        return ok();
      }
      const rows = Object.entries(docs).map(([key, data]) => {
        const [kind, id] = key.split('/');
        return { kind, id, data };
      });
      const found = rows.filter((r) => Object.entries(this.where).every(([k, v]) => r[k] === v));
      return ok(this.single ? found[0] || null : this.from ? [] : found);
    }
    then(resolve, reject) {
      return answer(() => this.run()).then(resolve, reject);
    }
  }

  const mine = (post) => post.by === ME;
  const club = {
    golfers: () => read('golfers', '[]'),
    open_rounds: () => read('rounds', '[]'),
    club_feed: ({ before, lim }) =>
      read('posts', '[]')
        .filter((p) => !p.hidden && (!before || p.created_at < before))
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .slice(0, lim)
        .map(({ by, round, ...post }) => ({ ...post, mine: by === ME, round: by === ME ? round : null })),
    club_mine: () =>
      read('posts', '[]')
        .filter(mine)
        .map((p) => p.round),
    club_post(round) {
      const posts = read('posts', '[]').filter((p) => !(mine(p) && p.round === round.round));
      const fresh = {
        id: crypto.randomUUID(),
        by: ME,
        cheers: 0,
        cheered: false,
        created_at: new Date().toISOString(),
      };
      write('posts', [...posts, { ...fresh, ...round }]);
    },
    club_unpost({ round }) {
      write(
        'posts',
        read('posts', '[]').filter((p) => !(mine(p) && p.round === round)),
      );
    },
    club_cheer({ post, yes }) {
      const posts = read('posts', '[]');
      const p = posts.find((x) => x.id === post);
      Object.assign(p, { cheered: yes, cheers: p.cheers + (yes ? 1 : -1) });
      write('posts', posts);
    },
    club_report({ post }) {
      const posts = read('posts', '[]');
      const { by } = posts.find((x) => x.id === post);
      write(
        'posts',
        posts.map((p) => (p.by === by ? { ...p, hidden: true } : p)),
      );
    },
  };

  const channel = {
    on: () => channel,
    subscribe: () => channel,
    track: () => {},
    presenceState: () => ({}),
  };
  const bucket = {
    upload: () => answer(() => ok({})),
    download: () => answer(() => ok()),
    remove: () => answer(() => ok([])),
  };

  window.calls = [];
  window.supabase = {
    createClient: () => ({
      from: (table) => new Query(table),
      rpc: (name, args) => {
        window.calls.push(name);
        return answer(() => ok(club[name]?.(args) ?? null));
      },
      channel: () => channel,
      removeChannel() {},
      storage: { from: () => bucket },
      auth: { onAuthStateChange() {}, signOut: async () => ok() },
    }),
  };
})();
