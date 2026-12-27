/* Đăng nhập / Đăng ký / Quên mật khẩu */
(function () {
  if (!window.THP) return;
  const { validate, toast, esc, PAGE, qs } = THP;
  const DEMO_EMAIL = "student@tinhocportal.vn";
  const COLORS = ["#2451d8", "#157a4a", "#e04e1b", "#c81e6e", "#0e8fa3", "#6a3bd8", "#e8a020"];

  function afterLogin(u, chosenRole) {
    const role = ["student", "teacher", "admin"].includes(chosenRole) ? chosenRole : u.role;
    THP.login(u.id, role);
    toast(`Xin chào ${u.name}! Đang vào ${THP.ROLE_VN[role]}…`, "success");
    const next = qs("next");
    let dest = THP.ROOT + THP.DASH[role];
    if (next && /^[a-z0-9-]+\.html$/i.test(next) && next.startsWith(role)) dest = THP.ROOT + "pages/" + next;
    setTimeout(() => { location.href = dest; }, 500);
  }

  async function doLogin(email, password, role, btn) {
    const prevText = btn.textContent;
    btn.disabled = true; btn.textContent = "Đang kiểm tra…";
    const { items } = await API.list("users", { filter: { email } });
    const u = items[0];
    if (!u || u.password !== password) {
      toast("Email hoặc mật khẩu không đúng. Tài khoản demo dùng mật khẩu 123456.", "error");
      btn.disabled = false; btn.textContent = prevText;
      return;
    }
    if (u.status === "disabled") {
      toast("Tài khoản đã bị vô hiệu hóa. Liên hệ quản trị viên.", "error");
      btn.disabled = false; btn.textContent = prevText;
      return;
    }
    afterLogin(u, role);
  }

  function bindEmailCheck(form, extraCustom) {
    const emailEl = form?.elements?.email;
    if (!emailEl) return;
    const rule = {
      email: {
        required: true,
        email: true,
        ...(extraCustom ? { custom: extraCustom } : {})
      }
    };
    emailEl.addEventListener("blur", () => {
      if (emailEl.value.trim() || emailEl.closest(".field")?.classList.contains("invalid")) {
        validate(form, rule);
      }
    });
    emailEl.addEventListener("input", () => {
      if (emailEl.closest(".field")?.classList.contains("invalid")) {
        validate(form, rule);
      }
    });
  }

  if (PAGE === "login") {
    const form = document.getElementById("login-form");
    bindEmailCheck(form);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const data = validate(form, {
        email: { required: true, email: true },
        password: { required: true, min: 6 }
      });
      if (!data) return;
      const role = form.elements.role?.value || "student";
      doLogin(data.email.toLowerCase(), data.password, role, document.getElementById("login-btn"));
    });
    document.querySelectorAll("[data-demo]").forEach((b) =>
      b.addEventListener("click", () => {
        doLogin(DEMO_EMAIL, "123456", b.dataset.demo, b);
      }));
  }

  if (PAGE === "register") {
    const form = document.getElementById("register-form");
    const emailUnique = (v) => (API.snapshot().users || []).some((u) => u.email.toLowerCase() === v.toLowerCase()) ? "Email này đã được đăng ký." : "";
    bindEmailCheck(form, emailUnique);
    const terms = document.getElementById("terms");
    terms.addEventListener("change", () => terms.closest(".field").classList.toggle("invalid", !terms.checked));
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = validate(form, {
        name: { required: true, min: 3, max: 60 },
        email: { required: true, email: true, custom: emailUnique },
        password: { required: true, min: 6, msg: "Mật khẩu tối thiểu 6 ký tự." },
        confirm: { required: true, match: "password" }
      });
      const terms = document.getElementById("terms");
      const termsField = terms.closest(".field");
      termsField.classList.toggle("invalid", !terms.checked);
      if (!data || !terms.checked) return;
      const btn = document.getElementById("reg-btn");
      btn.disabled = true; btn.textContent = "Đang tạo tài khoản…";
      const u = await API.create("users", {
        name: data.name, email: data.email.toLowerCase(), password: data.password,
        role: "student", status: "active", color: COLORS[Math.floor(Math.random() * COLORS.length)]
      });
      await THP.notify(u.id, "Chào mừng bạn đến TinHocPortal! Bắt đầu từ bài giảng 'Làm quen giao diện Word'.", "info");
      afterLogin(u);
    });
  }

  if (PAGE === "forgot") {
    const form = document.getElementById("forgot-form");
    bindEmailCheck(form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const data = validate(form, { email: { required: true, email: true } });
      if (!data) return;
      const { items } = await API.list("users", { filter: { email: data.email.toLowerCase() } });
      const card = document.getElementById("forgot-card");
      if (!items.length) {
        toast("Không tìm thấy tài khoản với email này.", "error");
        return;
      }
      card.innerHTML = `
        <span class="eyebrow">Đã gửi (mô phỏng)</span>
        <div class="text-center mt-2">
          <div style="font-size:3rem">📬</div>
          <h2>Hộp thư của bạn có tin mới</h2>
          <p class="muted small">Hướng dẫn đặt lại mật khẩu đã được gửi tới <b>${esc(data.email)}</b>. Trong môi trường demo này, mật khẩu của bạn vẫn là <code class="kbd">123456</code>.</p>
          <div class="card card-pad-sm text-left" style="text-align:left;background:var(--paper-3)">
            <p class="small mb-1"><b>Từ:</b> no-reply@tinhocportal.vn</p>
            <p class="small mb-1"><b>Chủ đề:</b> Đặt lại mật khẩu TinHocPortal</p>
            <p class="small mb-0 muted">Xin chào ${esc(items[0].name)}, bấm vào liên kết trong email thật để đặt mật khẩu mới. Liên kết hết hạn sau 30 phút. Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>
          </div>
          <a class="btn btn-word btn-lg mt-3" href="login.html" style="width:100%">Quay lại đăng nhập</a>
        </div>`;
      toast("Đã gửi hướng dẫn (giả lập) tới " + data.email, "success");
    });
  }
})();