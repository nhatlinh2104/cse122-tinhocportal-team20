/* Theo dõi quy trình vận hành 7 bước + Theo dõi tiến độ từng sinh viên (Giảng viên & Quản trị) */
(function () {
  if (!window.THP) return;
  const { esc, icon, toast, statusBadge, timeAgo, emptyHtml } = THP;
  const OPS_KEY = "thp_ops_workflow_log";

  const me = THP.user();
  if (!me || (me.role !== "teacher" && me.role !== "admin")) {
    location.replace(THP.ROOT + "pages/403.html");
    return;
  }

  const isAdmin = me.role === "admin";
  const dashHref = isAdmin ? "admin-dashboard.html" : "teacher-dashboard.html";

  function getLog() {
    try {
      const all = JSON.parse(localStorage.getItem(OPS_KEY) || "{}");
      return Array.isArray(all[me.id]) ? all[me.id] : [];
    } catch (e) { return []; }
  }
  function saveLogItem(item) {
    try {
      const all = JSON.parse(localStorage.getItem(OPS_KEY) || "{}");
      const list = Array.isArray(all[me.id]) ? all[me.id] : [];
      list.unshift({ ...item, id: "op_" + Date.now().toString(36), at: new Date().toISOString() });
      all[me.id] = list.slice(0, 15);
      localStorage.setItem(OPS_KEY, JSON.stringify(all));
      return all[me.id];
    } catch (e) { return []; }
  }
  function updateLogStatus(id, status) {
    try {
      const all = JSON.parse(localStorage.getItem(OPS_KEY) || "{}");
      all[me.id] = (all[me.id] || []).map((x) => x.id === id ? { ...x, status } : x);
      localStorage.setItem(OPS_KEY, JSON.stringify(all));
    } catch (e) { /* ignore */ }
  }

  function renderStudents(db) {
    const q = (document.getElementById("wt-st-search")?.value || "").toLowerCase().trim();
    const flt = document.getElementById("wt-st-filter")?.value || "all";
    const chapters = [...db.chapters].filter((c) => c.status === "published").sort((a, b) => a.order - b.order);
    const pubLessons = db.lessons.filter((l) => chapters.some((c) => c.id === l.chapterId));
    let timeMap = {};
    try { timeMap = JSON.parse(localStorage.getItem("thp_study_time") || "{}"); } catch (e) { /* ignore */ }

    const rows = db.users
      .filter((u) => u.role === "student")
      .map((st) => {
        const doneIds = new Set(db.progress.filter((p) => p.userId === st.id && p.done).map((p) => p.lessonId));
        const pct = pubLessons.length ? Math.round((pubLessons.filter((l) => doneIds.has(l.id)).length / pubLessons.length) * 100) : 0;
        const doneChapters = [], undoneChapters = [];
        chapters.forEach((c) => {
          const ls = pubLessons.filter((l) => l.chapterId === c.id);
          const d = ls.filter((l) => doneIds.has(l.id)).length;
          if (ls.length > 0 && d === ls.length) doneChapters.push(c);
          else undoneChapters.push({ ...c, done: d, total: ls.length });
        });
        const myAttempts = db.quizAttempts.filter((a) => a.userId === st.id);
        const avgQuiz = myAttempts.length ? (myAttempts.reduce((t, a) => t + a.score, 0) / myAttempts.length).toFixed(1) : "—";
        const mySubs = db.submissions.filter((s) => s.studentId === st.id);
        let totalMin = 0;
        pubLessons.forEach((l) => {
          const sec = Number(timeMap[`${st.id}_${l.id}`] || 0);
          if (sec > 0) totalMin += Math.round(sec / 60);
          else if (doneIds.has(l.id)) totalMin += l.duration || 0;
        });
        return { st, pct, doneCount: doneIds.size, doneChapters, undoneChapters, avgQuiz, subsCount: mySubs.length, totalMin };
      })
      .filter((r) => {
        if (q && !r.st.name.toLowerCase().includes(q) && !r.st.email.toLowerCase().includes(q)) return false;
        if (flt === "active" && r.st.status !== "active") return false;
        if (flt === "low" && r.pct >= 50) return false;
        return true;
      });

    const holder = document.getElementById("wt-students");
    if (!rows.length) {
      holder.innerHTML = emptyHtml("Không tìm thấy sinh viên phù hợp", "", "👨‍🎓");
      return;
    }
    holder.innerHTML = `
      <div class="table-wrap" style="box-shadow:none">
        <table class="table">
          <thead>
            <tr>
              <th>Sinh viên</th>
              <th>Mức độ học</th>
              <th>Chương đã học</th>
              <th>Chương chưa học</th>
              <th>Quiz / Thực hành</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>
                <td>
                  <div class="flex">${THP.avatarHtml(r.st)}<div><b class="small">${esc(r.st.name)}</b><br><span class="small muted">${esc(r.st.email)}</span></div></div>
                </td>
                <td style="min-width:150px">
                  <div class="flex-between small mb-1"><b>${r.pct}%</b><span class="muted">${r.totalMin} phút</span></div>
                  <div class="progress" style="height:7px"><span style="width:${r.pct}%"></span></div>
                </td>
                <td>
                  <div class="flex flex-wrap" style="gap:4px">
                    ${r.doneChapters.length ? r.doneChapters.map((c) => `<span class="chip chip-ok" title="${esc(c.title)}">${esc(c.code)}</span>`).join("") : '<span class="small muted">Chưa xong chương nào</span>'}
                  </div>
                </td>
                <td>
                  <div class="flex flex-wrap" style="gap:4px">
                    ${r.undoneChapters.length ? r.undoneChapters.map((c) => `<span class="chip ${c.done > 0 ? "chip-amber" : "chip-ink"}" title="${esc(c.title)}">${esc(c.code)} (${c.done}/${c.total})</span>`).join("") : '<span class="chip chip-ok">Đã xong hết</span>'}
                  </div>
                </td>
                <td class="small mono">Quiz: <b>${r.avgQuiz}</b><br>Nộp: <b>${r.subsCount}</b> bài</td>
                <td class="row-actions"><button type="button" class="btn btn-ghost btn-sm" data-st-detail="${r.st.id}">Chi tiết</button></td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>`;

    holder.querySelectorAll("[data-st-detail]").forEach((b) => {
      b.onclick = () => {
        const row = rows.find((x) => x.st.id === b.dataset.stDetail);
        if (!row) return;
        const doneIds = new Set(db.progress.filter((p) => p.userId === row.st.id && p.done).map((p) => p.lessonId));
        THP.openModal(`
          <div class="modal-head">
            <h3>👨‍🎓 Chi tiết học tập: ${esc(row.st.name)}</h3>
            <button type="button" class="btn btn-ghost btn-icon btn-sm" data-x aria-label="Đóng">${icon("x", 16)}</button>
          </div>
          <div class="modal-body">
            <div class="grid grid-3 small mb-2">
              <div class="card card-pad-sm"><b class="mono" style="font-size:1.1rem">${row.pct}%</b><br><span class="muted">Tiến độ lý thuyết</span></div>
              <div class="card card-pad-sm"><b class="mono" style="font-size:1.1rem">${row.totalMin} phút</b><br><span class="muted">Thời gian đã học</span></div>
              <div class="card card-pad-sm"><b class="mono" style="font-size:1.1rem">${row.avgQuiz}</b><br><span class="muted">Điểm quiz TB</span></div>
            </div>
            ${chapters.map((c) => {
              const ls = pubLessons.filter((l) => l.chapterId === c.id);
              const d = ls.filter((l) => doneIds.has(l.id)).length;
              const badge = ls.length && d === ls.length ? '<span class="chip chip-ok">Đã học xong</span>' : d > 0 ? '<span class="chip chip-amber">Đang học</span>' : '<span class="chip chip-ink">Chưa học</span>';
              return `<div class="card card-pad-sm mb-1">
                <div class="flex-between mb-1"><b class="small">${esc(c.code)} · ${esc(c.title)}</b>${badge}</div>
                ${ls.map((l) => `<div class="small muted">${doneIds.has(l.id) ? "✅" : "○"} ${esc(l.title)} (${l.duration} phút)</div>`).join("")}
              </div>`;
            }).join("")}
          </div>
          <div class="modal-foot"><button type="button" class="btn btn-word" data-x>Đóng</button></div>`);
        document.querySelectorAll("[data-x]").forEach((x) => x.onclick = THP.closeModal);
      };
    });
  }

  function renderAll() {
    const db = API.snapshot();
    const logs = getLog();
    const pendingSubs = db.submissions.filter((s) => s.status === "pending");
    const newFbs = db.feedbacks.filter((f) => f.status === "new");
    const draftChapters = db.chapters.filter((c) => c.status === "draft");
    const disabledUsers = db.users.filter((u) => u.status === "disabled");
    const hasAiLog = logs.length > 0;
    const hasApprovedLog = logs.some((l) => l.status === "done");

    document.getElementById("wt-role-crumb").textContent = THP.ROLE_VN[me.role];
    document.getElementById("wt-role-badge").textContent = `${THP.ROLE_VN[me.role]} · ${me.name}`;
    document.getElementById("wt-dash-link").href = dashHref;

    const stats = isAdmin ? [
      ["Người dùng hệ thống", db.users.length, `${disabledUsers.length} đang vô hiệu hóa`, "var(--violet-soft)", "var(--violet)", "users"],
      ["Chương / Nội dung", db.chapters.length + db.lessons.length, `${draftChapters.length} chương bản nháp`, "var(--word-soft)", "var(--word)", "book"],
      ["Góp ý chờ xem xét", newFbs.length, `${db.feedbacks.length} tổng góp ý`, "var(--amber-soft)", "var(--warn)", "bell"],
      ["Quyết định đã lưu", logs.length, `${logs.filter((l) => l.status === "done").length} đã hoàn tất`, "var(--excel-soft)", "var(--excel)", "check"]
    ] : [
      ["Bài nộp chờ chấm", pendingSubs.length, `${db.submissions.length} tổng bài nộp`, "var(--amber-soft)", "var(--warn)", "clock"],
      ["Bài đã chấm", db.submissions.filter((s) => s.status === "graded").length, `${db.submissions.filter((s) => s.status === "rejected").length} bị từ chối`, "var(--excel-soft)", "var(--excel)", "filecheck"],
      ["Góp ý học viên", newFbs.length, "cần xem xét phản hồi", "var(--cyan-soft)", "var(--cyan)", "bell"],
      ["Quyết định đã lưu", logs.length, `${logs.filter((l) => l.status === "done").length} đã hoàn tất`, "var(--violet-soft)", "var(--violet)", "check"]
    ];
    document.getElementById("wt-stats").innerHTML = stats.map(([k, v, sub, bg, fg, ic]) => `
      <div class="card card-pad-sm stat">
        <span class="stat-label"><span class="stat-ico" style="background:${bg};color:${fg}">${icon(ic, 16)}</span>${k}</span>
        <span class="stat-value" style="color:${fg}">${v}</span><span class="stat-sub">${sub}</span>
      </div>`).join("");

    const steps = [
      { n: 1, title: "Khám phá / Đăng nhập", done: true, detail: `Đã xác thực tài khoản cá nhân ${me.email} (${THP.ROLE_VN[me.role]}).`, href: "profile.html", btn: "Hồ sơ cá nhân" },
      { n: 2, title: "Thực hiện nghiệp vụ chính theo vai trò", done: true, detail: isAdmin ? "Quản trị tài khoản người dùng, cấu hình chương trình học & danh mục phần mềm." : "Soạn bài giảng/bài thực hành và chấm điểm bài nộp của sinh viên.", href: isAdmin ? "admin-user-management.html" : "teacher-grading.html", btn: isAdmin ? "Quản lý người dùng" : "Vào chấm bài" },
      { n: 3, title: "Xem trạng thái / Dữ liệu / Phản hồi", done: true, detail: isAdmin ? `${db.users.length} tài khoản · ${draftChapters.length} chương nháp · ${newFbs.length} góp ý mới.` : `${pendingSubs.length} bài chờ chấm · ${db.quizAttempts.length} lượt quiz · ${newFbs.length} góp ý mới.`, href: isAdmin ? "admin-curriculum-config.html" : "teacher-analysis.html", btn: isAdmin ? "Xem chương trình" : "Phân tích lớp" },
      { n: 4, title: "(Tùy chọn) AI hỗ trợ phân tích, gợi ý hoặc tạo nội dung", done: hasAiLog, detail: "Dùng AI bên dưới để tổng hợp tình hình lớp/hệ thống hoặc gợi ý nội dung xử lý.", href: "#wt-ai-topic", btn: "Chạy AI phân tích" },
      { n: 5, title: "Người dùng Chấp nhận / Sửa / Từ chối / Lưu", done: hasAiLog, detail: "Kiểm soát hoàn toàn kết quả AI trước khi lưu vào nhật ký vận hành.", href: "#wt-ai-out", btn: "Xem kết quả" },
      { n: 6, title: "Vai trò vận hành duyệt / xử lý", done: hasApprovedLog || (isAdmin ? newFbs.length === 0 : pendingSubs.length === 0), detail: isAdmin ? `${newFbs.length} góp ý mới & ${draftChapters.length} chương nháp đang chờ duyệt.` : `${pendingSubs.length} bài thực hành & ${newFbs.length} góp ý đang chờ xử lý.`, href: "#wt-queue", btn: "Xử lý ngay" },
      { n: 7, title: "Bảng điều khiển / Báo cáo / Hoàn tất", done: hasApprovedLog, detail: "Xuất báo cáo vận hành hoặc quay về bảng điều khiển tổng quan.", href: dashHref, btn: "Mở bảng điều khiển" }
    ];

    const doneCount = steps.filter((s) => s.done).length;
    document.getElementById("wt-progress-lbl").textContent = `${doneCount}/7 bước đã kích hoạt`;
    document.getElementById("wt-progress-bar").style.width = Math.round((doneCount / 7) * 100) + "%";

    document.getElementById("wt-pipeline").innerHTML = steps.map((s) => `
      <div class="step-item ${s.done ? "done" : "current"}" style="justify-content:space-between;align-items:center;flex-wrap:wrap;border-bottom:1px dashed var(--line);border-radius:0">
        <div class="flex" style="flex:1;min-width:240px">
          <span class="step-n">${s.done ? "✓" : s.n}</span>
          <div>
            <div class="step-txt"><b>Bước ${s.n}:</b> ${esc(s.title)}</div>
            <div class="small muted">${esc(s.detail)}</div>
          </div>
        </div>
        <a class="btn btn-ghost btn-sm" href="${s.href}">${esc(s.btn)} →</a>
      </div>`).join("");

    const topics = isAdmin ? [
      ["health", "Phân tích sức khỏe dữ liệu & phân bố tài khoản"],
      ["curriculum", "Gợi ý duyệt chương nháp & phản hồi chủ đề mới"],
      ["security", "Rà soát tài khoản vô hiệu hóa & bảo mật truy cập"]
    ] : [
      ["class", "Phân tích điểm yếu của lớp qua quiz & bài thực hành"],
      ["grading", "Gợi ý nhận xét chuẩn cho bài nộp chờ chấm"],
      ["content", "Đề xuất bài giảng/thực hành mới từ góp ý sinh viên"]
    ];
    const sel = document.getElementById("wt-ai-topic");
    if (!sel.options.length) {
      sel.innerHTML = topics.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("");
    }

    const qEl = document.getElementById("wt-queue");
    const items = [];
    if (isAdmin) {
      newFbs.forEach((f) => items.push({ title: `Góp ý: "${f.topic}"`, sub: `${f.name} · ${f.software}`, btn: "Duyệt góp ý", act: async () => { await API.update("feedbacks", f.id, { status: "reviewed" }); toast("Đã duyệt góp ý.", "success"); renderAll(); } }));
      draftChapters.forEach((c) => items.push({ title: `Chương nháp: ${c.code} · ${c.title}`, sub: c.branch, btn: "Xuất bản", act: async () => { await API.update("chapters", c.id, { status: "published" }); toast("Đã xuất bản chương.", "success"); renderAll(); } }));
    } else {
      pendingSubs.forEach((s) => {
        const st = db.users.find((u) => u.id === s.studentId);
        const pr = db.practices.find((p) => p.id === s.practiceId);
        items.push({ title: `${st?.name || "?"} nộp "${pr?.title || "?"}"`, sub: timeAgo(s.submittedAt), href: `teacher-grading.html?focus=${s.id}`, btn: "Chấm bài" });
      });
      newFbs.forEach((f) => items.push({ title: `Góp ý: "${f.topic}"`, sub: `${f.name} · ${f.software}`, btn: "Đã xem xét", act: async () => { await API.update("feedbacks", f.id, { status: "reviewed" }); toast("Đã đánh dấu xem xét.", "success"); renderAll(); } }));
    }

    qEl.innerHTML = items.length ? items.map((it, idx) => `
      <div class="flex-between" style="padding:8px 0;border-bottom:1px dashed var(--line)">
        <div><b class="small">${esc(it.title)}</b><br><span class="small muted">${esc(it.sub)}</span></div>
        ${it.href
          ? `<a class="btn btn-word btn-sm" href="${it.href}">${esc(it.btn)}</a>`
          : `<button type="button" class="btn btn-excel btn-sm" data-qact="${idx}">${esc(it.btn)}</button>`}
      </div>`).join("") : emptyHtml("Không có mục chờ duyệt", "Mọi tác vụ vận hành đều đã được xử lý.", "✨");

    qEl.querySelectorAll("[data-qact]").forEach((b) => {
      b.onclick = () => items[Number(b.dataset.qact)]?.act?.();
    });

    const logEl = document.getElementById("wt-log");
    logEl.innerHTML = logs.length ? logs.map((l) => `
      <div class="card card-pad-sm mb-1" style="background:var(--paper)">
        <div class="flex-between"><b class="small">${esc(l.title)}</b>${statusBadge(l.status)}</div>
        <p class="small muted mb-1 mt-1" style="white-space:pre-wrap">${esc(l.content)}</p>
        <div class="flex-between">
          <span class="small muted">${timeAgo(l.at)}</span>
          ${l.status !== "done" ? `<button type="button" class="btn btn-excel btn-sm" data-done-log="${l.id}">✓ Hoàn tất xử lý</button>` : ""}
        </div>
      </div>`).join("") : `<p class="small muted mb-0">Chưa có quyết định nào được lưu từ bước 5.</p>`;

    logEl.querySelectorAll("[data-done-log]").forEach((b) => {
      b.onclick = () => {
        updateLogStatus(b.dataset.doneLog, "done");
        toast("Đã đánh dấu hoàn tất xử lý!", "success");
        renderAll();
      };
    });

    renderStudents(db);
  }

  document.getElementById("wt-ai-run").onclick = () => {
    const db = API.snapshot();
    const topic = document.getElementById("wt-ai-topic").value;
    const out = document.getElementById("wt-ai-out");
    out.innerHTML = `<div class="small muted mt-2">⏳ AI đang phân tích dữ liệu vận hành…</div>`;

    setTimeout(() => {
      let title = "", content = "", explain = "";
      if (topic === "health") {
        title = "Báo cáo sức khỏe dữ liệu hệ thống";
        content = `1. Tổng tài khoản: ${db.users.length} (${db.users.filter((u) => u.status === "disabled").length} bị vô hiệu hóa).\n2. Nội dung: ${db.chapters.length} chương, ${db.lessons.length} bài giảng, ${db.practices.length} bài thực hành.\n3. Đề xuất: Rà soát các chương bản nháp để xuất bản kịp tiến độ.`;
        explain = "AI tổng hợp trực tiếp số lượng bản ghi từ Mock API để phát hiện các mục chưa xuất bản hoặc tài khoản bị khóa.";
      } else if (topic === "curriculum") {
        const drafts = db.chapters.filter((c) => c.status === "draft").map((c) => c.title).join(", ") || "Không có";
        title = "Đề xuất duyệt chương & góp ý chủ đề";
        content = `1. Chương đang ở trạng thái nháp: ${drafts}.\n2. Góp ý mới chờ xem xét: ${db.feedbacks.filter((f) => f.status === "new").length} mục.\n3. Đề xuất: Ưu tiên duyệt góp ý Word/Excel để giảng viên bổ sung bài mới.`;
        explain = "Kết nối trực tiếp danh sách chương nháp và phản hồi mới từ khách/sinh viên.";
      } else if (topic === "security") {
        title = "Kiểm tra bảo mật & phân quyền";
        content = `1. Số tài khoản quản trị: ${db.users.filter((u) => u.role === "admin").length}, giảng viên: ${db.users.filter((u) => u.role === "teacher").length}.\n2. Tài khoản bị vô hiệu hóa: ${db.users.filter((u) => u.status === "disabled").length}.\n3. Khuyến nghị: Đổi mật khẩu mặc định định kỳ và chỉ cấp quyền giảng viên cho tài khoản xác thực.`;
        explain = "Kiểm tra phân bố vai trò và trạng thái hoạt động của toàn bộ tài khoản.";
      } else if (topic === "class") {
        const avgQ = db.quizAttempts.length ? (db.quizAttempts.reduce((t, a) => t + a.score, 0) / db.quizAttempts.length).toFixed(1) : "—";
        title = "Phân tích năng lực lớp học";
        content = `1. Điểm trắc nghiệm trung bình toàn lớp: ${avgQ}/10 (${db.quizAttempts.length} lượt).\n2. Bài nộp đang chờ chấm: ${db.submissions.filter((s) => s.status === "pending").length} bài.\n3. Gợi ý: Nhắc sinh viên có điểm quiz < 8 ôn lại phần công thức Excel và phím tắt Word.`;
        explain = "AI tính trung bình điểm các lượt làm bài thực tế để gợi ý trọng tâm ôn tập cho lớp.";
      } else if (topic === "grading") {
        title = "Mẫu nhận xét nhanh cho bài thực hành";
        content = "1. Mức tốt (9-10đ): Thao tác chính xác trình tự, tốc độ ổn định. Khuyến khích dùng thêm phím tắt.\n2. Mức đạt (7-8đ): Hoàn thành đủ bước nhưng còn bấm nhầm/dùng gợi ý.\n3. Cần làm lại: Thiếu bước cốt lõi, hãy xem lại hướng dẫn từng bước.";
        explain = "Chuẩn hóa nhận xét giúp giảng viên chấm nhanh và phản hồi rõ ràng cho sinh viên.";
      } else {
        const fbs = db.feedbacks.filter((f) => f.status === "new").map((f) => f.topic).join("; ") || "Chưa có góp ý mới";
        title = "Đề xuất nội dung mới từ góp ý";
        content = `1. Chủ đề được quan tâm: ${fbs}.\n2. Đề xuất: Tạo 1 bài thực hành mô phỏng ngắn 4 bước kèm 3 câu trắc nghiệm giải thích.`;
        explain = "Tổng hợp trực tiếp từ bảng feedbacks để gắn nội dung giảng dạy với nhu cầu thực tế.";
      }

      let editing = false;
      function drawDecision() {
        out.innerHTML = `
          <div class="card card-pad-sm mt-2" style="background:var(--paper)">
            <div class="flex-between mb-1"><span class="chip chip-violet">🤖 AI Gợi ý</span></div>
            <b class="small">${esc(title)}</b>
            ${editing
              ? `<textarea class="textarea mt-1" id="wt-ai-edit" rows="4">${esc(content)}</textarea>`
              : `<pre class="small mb-2 mt-1" style="white-space:pre-wrap;font-family:var(--font)">${esc(content)}</pre>`}
            <div class="explain" style="margin:8px 0 10px"><b>💡 Giải thích:</b> ${esc(explain)}</div>
            <div class="flex flex-wrap" style="gap:8px">
              ${editing
                ? `<button type="button" class="btn btn-excel btn-sm" id="wt-save-edit">💾 Lưu bản đã sửa</button>
                   <button type="button" class="btn btn-ghost btn-sm" id="wt-cancel-edit">Hủy</button>`
                : `<button type="button" class="btn btn-excel btn-sm" id="wt-accept">✓ Chấp nhận & Lưu</button>
                   <button type="button" class="btn btn-ghost btn-sm" id="wt-edit">✎ Sửa</button>
                   <button type="button" class="btn btn-ghost btn-sm" id="wt-reject" style="color:var(--danger)">✕ Từ chối</button>`}
            </div>
          </div>`;

        out.querySelector("#wt-edit")?.addEventListener("click", () => { editing = true; drawDecision(); });
        out.querySelector("#wt-cancel-edit")?.addEventListener("click", () => { editing = false; drawDecision(); });
        out.querySelector("#wt-reject")?.addEventListener("click", () => {
          out.innerHTML = `<p class="small muted mt-2 mb-0">Đã từ chối gợi ý AI.</p>`;
          toast("Đã từ chối gợi ý.", "info");
        });
        const saveIt = () => {
          const ed = out.querySelector("#wt-ai-edit");
          if (ed) content = ed.value.trim() || content;
          saveLogItem({ title, content, status: "pending" });
          out.innerHTML = `<div class="chip chip-ok mt-2">✓ Đã lưu vào Nhật ký quyết định (Bước 5 hoàn tất)</div>`;
          toast("Đã lưu quyết định vào mục theo dõi!", "success");
          renderAll();
        };
        out.querySelector("#wt-accept")?.addEventListener("click", saveIt);
        out.querySelector("#wt-save-edit")?.addEventListener("click", saveIt);
      }
      drawDecision();
    }, 350);
  };

  document.getElementById("wt-export").onclick = () => {
    const report = {
      generatedAt: new Date().toISOString(),
      operator: { id: me.id, name: me.name, role: me.role, email: me.email },
      decisions: getLog()
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `workflow-report-${me.role}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Đã xuất báo cáo theo dõi quy trình.", "success");
  };

  document.getElementById("wt-st-search")?.addEventListener("input", () => renderStudents(API.snapshot()));
  document.getElementById("wt-st-filter")?.addEventListener("change", () => renderStudents(API.snapshot()));

  renderAll();
})();
