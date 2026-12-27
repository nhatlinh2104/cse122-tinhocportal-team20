/* TinHocPortal — Mock API layer
   Ưu tiên localStorage (chạy được cả file://), seed từ window.SEED_DATA (db.json).
   Có thể thay bằng JSON Server thật: đổi API.base = 'http://localhost:3000'. */
(function () {
  const KEY = "tinhocportal_db_v1";
  const SEED_VERSION = "2026.12.v6";
  const SEED_VER_KEY = "tinhocportal_seed_ver";
  const LATENCY = () => 160 + Math.random() * 240;

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const db = JSON.parse(raw);
        let changed = false;
        if (Array.isArray(db.users) && window.SEED_DATA?.users) {
          for (const su of window.SEED_DATA.users) {
            const existing = db.users.find((u) => u.id === su.id || u.email.toLowerCase() === su.email.toLowerCase());
            if (!existing) { db.users.push(JSON.parse(JSON.stringify(su))); changed = true; }
          }
        }
        // Đồng bộ nâng cấp nội dung bài giảng & bài thực hành mẫu (không ghi đè bài tự tạo của giảng viên)
        const curVer = localStorage.getItem(SEED_VER_KEY);
        if (curVer !== SEED_VERSION) {
          const removedIds = new Set(["u1", "u2", "u3", "u9", "u10", "u11"]);
          if (Array.isArray(db.users)) {
            const before = db.users.length;
            db.users = db.users.filter((u) => !removedIds.has(u.id));
            if (db.users.length !== before) changed = true;
          }
          if (Array.isArray(db.notifications)) {
            const beforeN = db.notifications.length;
            db.notifications = db.notifications.filter((n) => !removedIds.has(n.userId));
            if (db.notifications.length !== beforeN) changed = true;
          }
          if (Array.isArray(db.lessons) && Array.isArray(window.SEED_DATA?.lessons)) {
            for (const sl of window.SEED_DATA.lessons) {
              const idx = db.lessons.findIndex((l) => l.id === sl.id);
              if (idx < 0) db.lessons.push(JSON.parse(JSON.stringify(sl)));
              else db.lessons[idx] = { ...db.lessons[idx], ...JSON.parse(JSON.stringify(sl)) };
              changed = true;
            }
          }
          if (Array.isArray(db.practices) && Array.isArray(window.SEED_DATA?.practices)) {
            for (const sp of window.SEED_DATA.practices) {
              const idx = db.practices.findIndex((p) => p.id === sp.id);
              if (idx < 0) db.practices.push(JSON.parse(JSON.stringify(sp)));
              else db.practices[idx] = { ...db.practices[idx], ...JSON.parse(JSON.stringify(sp)) };
              changed = true;
            }
          }
          if (Array.isArray(db.quizzes) && Array.isArray(window.SEED_DATA?.quizzes)) {
            for (const sq of window.SEED_DATA.quizzes) {
              const idx = db.quizzes.findIndex((q) => q.id === sq.id);
              if (idx < 0) db.quizzes.push(JSON.parse(JSON.stringify(sq)));
              else db.quizzes[idx] = { ...db.quizzes[idx], ...JSON.parse(JSON.stringify(sq)) };
              changed = true;
            }
          }
          localStorage.setItem(SEED_VER_KEY, SEED_VERSION);
        }
        if (changed) localStorage.setItem(KEY, JSON.stringify(db));
        return db;
      }
    } catch (e) { /* hỏng -> reseed */ }
    const seed = JSON.parse(JSON.stringify(window.SEED_DATA));
    localStorage.setItem(KEY, JSON.stringify(seed));
    localStorage.setItem(SEED_VER_KEY, SEED_VERSION);
    return seed;
  }
  function save(db) {
    localStorage.setItem(KEY, JSON.stringify(db));
    window.dispatchEvent(new CustomEvent("db:change"));
  }
  function wait(v) {
    return new Promise((res) => setTimeout(() => res(v), LATENCY()));
  }
  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }
  const now = () => new Date().toISOString();

  const API = {
    entities: ["users", "chapters", "lessons", "practices", "submissions", "quizzes", "softwaretitles", "quizAttempts", "feedbacks", "notifications", "progress"],

    async list(entity, opts = {}) {
      const db = load();
      let items = [...(db[entity] || [])];
      const { search, searchFields, filter, sort, page, pageSize } = opts;
      if (filter) {
        for (const [k, v] of Object.entries(filter)) {
          if (v !== "" && v != null && v !== "all") items = items.filter((it) => String(it[k]) === String(v));
        }
      }
      if (search) {
        const q = search.toLowerCase().trim();
        const fields = searchFields || ["title", "name", "email", "description"];
        items = items.filter((it) => fields.some((f) => String(it[f] || "").toLowerCase().includes(q)));
      }
      if (sort && sort.key) {
        const dir = sort.dir === "desc" ? -1 : 1;
        items.sort((a, b) => {
          const av = a[sort.key], bv = b[sort.key];
          if (av == null) return 1; if (bv == null) return -1;
          if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
          return String(av).localeCompare(String(bv), "vi", { numeric: true }) * dir;
        });
      }
      const total = items.length;
      if (page && pageSize) items = items.slice((page - 1) * pageSize, page * pageSize);
      return wait({ items, total });
    },

    async get(entity, id) {
      const db = load();
      const found = (db[entity] || []).find((it) => it.id === id);
      return wait(found ? JSON.parse(JSON.stringify(found)) : null);
    },

    async create(entity, data) {
      const db = load();
      const rec = { id: uid(entity.slice(0, 2)), ...data, createdAt: now(), updatedAt: now() };
      db[entity] = db[entity] || [];
      db[entity].unshift(rec);
      save(db);
      return wait(JSON.parse(JSON.stringify(rec)));
    },

    async update(entity, id, patch) {
      const db = load();
      const idx = (db[entity] || []).findIndex((it) => it.id === id);
      if (idx < 0) throw new Error("Không tìm thấy bản ghi " + id);
      db[entity][idx] = { ...db[entity][idx], ...patch, updatedAt: now() };
      save(db);
      return wait(JSON.parse(JSON.stringify(db[entity][idx])));
    },

    async remove(entity, id) {
      const db = load();
      db[entity] = (db[entity] || []).filter((it) => it.id !== id);
      save(db);
      return wait(true);
    },

    reset() {
      localStorage.removeItem(KEY);
      localStorage.removeItem(SEED_VER_KEY);
      load();
      window.dispatchEvent(new CustomEvent("db:change"));
    },

    snapshot() { return load(); }
  };

  window.API = API;
})();