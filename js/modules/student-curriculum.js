/* Giáo trình sinh viên dạng danh sách chương gọn gàng theo mẫu */
(function () {
  if (!window.THP) return;
  const { esc, icon } = THP;

  function init() {
    const me = THP.user();
    const db = API.snapshot();
    const chapters = [...db.chapters].sort((a, b) => a.order - b.order);
    const doneIds = new Set(db.progress.filter((p) => p.userId === me.id && p.done).map((p) => p.lessonId));

    const pubChapters = chapters.filter((c) => c.status === "published");
    let doneChapterCount = 0;
    const rows = chapters.map((c, idx) => {
      const ls = db.lessons.filter((l) => l.chapterId === c.id && l.status === "published");
      const doneCount = ls.filter((l) => doneIds.has(l.id)).length;
      const pct = ls.length ? Math.round((doneCount / ls.length) * 100) : 0;
      const isDone = c.status === "published" && ls.length > 0 && doneCount === ls.length;
      if (isDone) doneChapterCount++;
      const nextLesson = ls.find((l) => !doneIds.has(l.id)) || ls[0];
      return { c, idx, ls, doneCount, pct, isDone, nextLesson };
    });

    const overallPct = pubChapters.length ? Math.round((doneChapterCount / pubChapters.length) * 100) : 0;
    const book = document.getElementById("sc-book");
    book.innerHTML = `
      <div class="flex-between mb-2" style="padding:18px 22px 6px;flex-wrap:wrap;gap:10px">
        <h2 class="mb-0" style="font-size:1.15rem">CSE122 — Tin học đại cương</h2>
        <div class="flex flex-wrap" style="gap:8px">
          <a class="btn btn-ghost btn-sm" href="student-lesson-view.html" style="border-radius:10px">🎓 Bài giảng &amp; Tương tác</a>
          <a class="btn btn-excel btn-sm" href="student-practice-do.html" style="border-radius:10px">⌨ Vào Thực hành</a>
          <a class="btn btn-ppt btn-sm" href="student-quiz.html" style="border-radius:10px">⚡ Vào Trắc nghiệm</a>
        </div>
      </div>
      <div style="border-top:1.5px solid var(--line)">
        <div class="curr-head">
          <div class="small muted mb-1" style="cursor:pointer" id="sc-toggle-book">▾</div>
          <div class="small muted mb-1">${icon("book", 18)}</div>
          <h3 class="mb-1" style="font-size:1.1rem">Giáo trình — Tin học đại cương &amp; Thực hành</h3>
          <div class="small muted">${chapters.length} mục · đã đọc xong ${doneChapterCount} / ${pubChapters.length} chương</div>
          <div class="progress mt-2" style="height:6px;max-width:340px">
            <span style="width:${overallPct}%"></span>
          </div>
        </div>
        <div id="sc-chapter-rows">
          ${rows.map((r) => {
            const locked = r.c.status !== "published" || !r.nextLesson;
            const chip = locked
              ? `<span class="chip chip-ink">🔒 Chưa mở</span>`
              : r.isDone
                ? `<span class="chip chip-ok">✓ Đã đọc xong</span>`
                : `<span class="chip chip-amber">Đang đọc · ${r.pct}%</span>`;
            const title = `Chương ${r.c.order}. ${r.c.title}`;
            if (locked) {
              return `<div class="curr-row locked">
                <div><div class="curr-title">${esc(title)}</div></div>
                ${chip}
              </div>`;
            }
            return `<a class="curr-row" href="student-lesson-view.html?lesson=${esc(r.nextLesson.id)}">
              <div><div class="curr-title">${esc(title)}</div></div>
              ${chip}
            </a>`;
          }).join("")}
        </div>
      </div>`;

    let expanded = true;
    const toggleBtn = document.getElementById("sc-toggle-book");
    const rowsEl = document.getElementById("sc-chapter-rows");
    toggleBtn?.addEventListener("click", () => {
      expanded = !expanded;
      toggleBtn.textContent = expanded ? "▾" : "▸";
      rowsEl.style.display = expanded ? "block" : "none";
    });
  }

  init();
})();
