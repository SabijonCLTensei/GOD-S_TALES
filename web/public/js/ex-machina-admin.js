/**
 * Ex Machina AI — Admin Control Panel Controller (/admin/ex-machina.html)
 * Fail-closed Admin role verification via /api/ex-machina-personas/overview.
 */
(function () {
  var API_BASE = "/api/ex-machina-personas";
  var state = { token: "", data: null };

  function el(id) { return document.getElementById(id); }

  function showMsg(text, isError) {
    var box = el("toast");
    if (!box) return;
    box.textContent = text;
    box.className = "toast " + (isError ? "toast-err" : "toast-ok");
    box.hidden = false;
    clearTimeout(box._t);
    box._t = setTimeout(function () { box.hidden = true; }, 4200);
  }

  function getAuthHeaders() {
    var headers = { "Content-Type": "application/json" };
    if (state.token) headers["Authorization"] = "Bearer " + state.token;
    return headers;
  }

  async function apiFetch(path, options) {
    var opts = Object.assign({ credentials: "include", headers: getAuthHeaders() }, options || {});
    var res = await fetch(API_BASE + path, opts);
    var json = await res.json().catch(function () { return {}; });
    if (!res.ok) {
      var err = new Error(json.error || ("HTTP " + res.status));
      err.status = res.status;
      throw err;
    }
    return json;
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }

  async function loadOverview() {
    try {
      var data = await apiFetch("/overview");
      state.data = data;
      el("access-denied").hidden = true;
      el("admin-app").hidden = false;
      render();
    } catch (err) {
      el("admin-app").hidden = true;
      el("access-denied").hidden = false;
      el("access-reason").textContent = err.status === 401 || err.status === 403
        ? "403 Admin Only — Please sign in as GOD / Admin first."
        : ("Unable to reach API: " + err.message);
    }
  }

  function render() {
    var d = state.data;
    if (!d) return;
    var pauseBtn = el("pause-all-btn");
    pauseBtn.textContent = d.paused_all ? "RESUME ALL EX MACHINA" : "PAUSE ALL EX MACHINA";
    pauseBtn.className = "btn-pause " + (d.paused_all ? "is-paused" : "");
    el("pause-status").textContent = d.paused_all
      ? "🔴 PAUSED — All Ex Machina AI stopped instantly."
      : "🟢 ACTIVE — AI obeys rules & approval queue.";

    el("rule-posts").value = d.rules.max_posts_per_hour;
    el("rule-comments").value = d.rules.max_comments_per_hour;
    el("rule-start").value = d.rules.active_hour_start_ph;
    el("rule-end").value = d.rules.active_hour_end_ph;
    el("rule-words").value = (d.rules.forbidden_words || []).join(", ");

    var accWrap = el("accounts-list");
    var draftSel = el("draft-ai-select");
    var ctrlSel = el("control-ai-select");
    if (!d.accounts.length) {
      accWrap.innerHTML = "<p class=\"muted\">No AI accounts yet. Create one above.</p>";
      draftSel.innerHTML = "";
      ctrlSel.innerHTML = "";
    } else {
      accWrap.innerHTML = d.accounts.map(function (a) {
        return "<div class=\"row-card\">"
          + "<div><strong>" + esc(a.name) + "</strong> <span class=\"ai-badge\">🤖 AI</span> "
          + "<span class=\"pill\">" + esc(a.status) + "</span>"
          + "<div class=\"muted\">" + esc(a.personality) + "</div>"
          + "<div class=\"muted\">Posts/hr: " + Number(a.max_posts_per_hour).toLocaleString("en-PH")
          + " • Comments/hr: " + Number(a.max_comments_per_hour).toLocaleString("en-PH")
          + " • Auto-Approve: " + (a.auto_approve ? "ON" : "OFF")
          + " • Badge Locked: ✅</div></div>"
          + "<div class=\"btn-group\">"
          + "<button class=\"btn\" data-toggle-auto=\"" + esc(a.id) + "\" data-val=\"" + (!a.auto_approve) + "\">" + (a.auto_approve ? "Turn Auto-Approve OFF" : "Turn Auto-Approve ON") + "</button>"
          + "<button class=\"btn\" data-toggle-status=\"" + esc(a.id) + "\" data-val=\"" + (a.status === "active" ? "paused" : "active") + "\">" + (a.status === "active" ? "Pause AI" : "Resume AI") + "</button>"
          + "<button class=\"btn btn-danger\" data-disable=\"" + esc(a.id) + "\">Disable AI</button>"
          + "</div></div>";
      }).join("");
      var opts = d.accounts.map(function (a) {
        return "<option value=\"" + esc(a.id) + "\">" + esc(a.name) + " (" + esc(a.status) + ")</option>";
      }).join("");
      draftSel.innerHTML = opts;
      ctrlSel.innerHTML = opts;
    }

    var qWrap = el("queue-list");
    if (!d.queue.length) {
      qWrap.innerHTML = "<p class=\"muted\">No drafts in queue.</p>";
    } else {
      qWrap.innerHTML = d.queue.map(function (q) {
        return "<div class=\"row-card\">"
          + "<div><strong>" + esc(q.ai_name) + "</strong> <span class=\"ai-badge\">🤖 AI</span> "
          + "<span class=\"pill\">" + esc(q.action_type) + " · " + esc(q.status) + "</span>"
          + (q.title ? "<div><strong>" + esc(q.title) + "</strong></div>" : "")
          + "<div>" + esc(q.content) + "</div>"
          + "<div class=\"muted\">Posted by Ex Machina AI</div></div>"
          + (q.status === "PENDING"
            ? "<div class=\"btn-group\">"
              + "<button class=\"btn btn-gold\" data-approve=\"" + esc(q.draft_id) + "\">Approve</button>"
              + "<button class=\"btn btn-danger\" data-reject=\"" + esc(q.draft_id) + "\">Reject</button>"
              + "</div>"
            : "")
          + "</div>";
      }).join("");
    }

    el("audit-log").textContent = d.audit_logs.length
      ? d.audit_logs.map(window.ExMachinaOffline.formatAuditLine).join("\n")
      : "No audit events recorded yet.";
  }

  document.addEventListener("DOMContentLoaded", function () {
    el("login-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var r = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            godname: el("admin-godname").value.trim(),
            weakness: el("admin-password").value
          })
        });
        var j = await r.json();
        if (!r.ok) throw new Error(j.error || "Login failed");
        var role = String((j.god && j.god.role) || "USER").toUpperCase();
        if (!j.god || (!j.god.is_admin && role !== "GOD")) {
          throw new Error("Signed in as " + (j.god && j.god.godname ? j.god.godname : "user") + " (role: " + role + "). This Admin Panel requires the GOD / Admin account.");
        }
        state.token = j.token || "";
        await loadOverview();
      } catch (err) {
        showMsg(err.message, true);
      }
    });

    el("pause-all-btn").addEventListener("click", async function () {
      try {
        var next = !(state.data && state.data.paused_all);
        await apiFetch("/pause-all", { method: "POST", body: JSON.stringify({ paused_all: next }) });
        showMsg(next ? "All Ex Machina AI paused instantly." : "Ex Machina AI resumed.", false);
        await loadOverview();
      } catch (err) { showMsg(err.message, true); }
    });

    el("create-ai-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var payload = {
          name: el("new-name").value.trim(),
          avatar: el("new-avatar").value.trim(),
          personality: el("new-personality").value.trim(),
          bio: el("new-bio").value.trim(),
          max_posts_per_hour: Number(el("new-max-posts").value || 3),
          max_comments_per_hour: Number(el("new-max-comments").value || 5)
        };
        window.ExMachinaOffline.assertTransparencyAllowed(payload);
        await apiFetch("/accounts", { method: "POST", body: JSON.stringify(payload) });
        e.target.reset();
        showMsg("AI persona created with locked 🤖 AI badge.", false);
        await loadOverview();
      } catch (err) { showMsg(err.message, true); }
    });

    el("rules-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var words = el("rule-words").value.split(",").map(function (s) { return s.trim(); }).filter(Boolean);
        await apiFetch("/rules", {
          method: "PATCH",
          body: JSON.stringify({
            max_posts_per_hour: Number(el("rule-posts").value || 3),
            max_comments_per_hour: Number(el("rule-comments").value || 5),
            active_hour_start_ph: Number(el("rule-start").value || 8),
            active_hour_end_ph: Number(el("rule-end").value || 21),
            forbidden_words: words
          })
        });
        showMsg("Ex Machina rules saved.", false);
        await loadOverview();
      } catch (err) { showMsg(err.message, true); }
    });

    el("draft-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var r = await apiFetch("/drafts/generate", {
          method: "POST",
          body: JSON.stringify({
            ai_id: el("draft-ai-select").value,
            action_type: el("draft-action").value,
            topic: el("draft-topic").value.trim(),
            override_hours: el("draft-override-hours").checked
          })
        });
        showMsg(r.status === "PUBLISHED" ? "Auto-approved post published!" : "Draft added to Admin Queue.", false);
        await loadOverview();
      } catch (err) { showMsg(err.message, true); }
    });

    el("control-form").addEventListener("submit", async function (e) {
      e.preventDefault();
      try {
        var id = el("control-ai-select").value;
        var content = el("control-content").value.trim();
        window.ExMachinaOffline.assertTransparencyAllowed({ content: content });
        await apiFetch("/accounts/" + encodeURIComponent(id) + "/control", {
          method: "POST",
          body: JSON.stringify({
            action_type: "POST",
            title: el("control-title").value.trim(),
            content: content
          })
        });
        el("control-title").value = "";
        el("control-content").value = "";
        showMsg("Published with [Admin Controlled] label.", false);
        await loadOverview();
      } catch (err) { showMsg(err.message, true); }
    });

    el("test-transparency-btn").addEventListener("click", async function () {
      try {
        var first = state.data && state.data.accounts[0];
        if (!first) return showMsg("Create an AI account first.", true);
        await apiFetch("/accounts/" + encodeURIComponent(first.id), {
          method: "PATCH",
          body: JSON.stringify({ badge_locked: false })
        });
      } catch (err) {
        showMsg("BLOCKED: " + err.message, true);
        await loadOverview();
      }
    });

    document.body.addEventListener("click", async function (e) {
      var t = e.target;
      try {
        if (t.dataset.toggleAuto) {
          await apiFetch("/accounts/" + encodeURIComponent(t.dataset.toggleAuto), {
            method: "PATCH",
            body: JSON.stringify({ auto_approve: t.dataset.val === "true" })
          });
          await loadOverview();
        } else if (t.dataset.toggleStatus) {
          await apiFetch("/accounts/" + encodeURIComponent(t.dataset.toggleStatus), {
            method: "PATCH",
            body: JSON.stringify({ status: t.dataset.val })
          });
          await loadOverview();
        } else if (t.dataset.disable) {
          if (!confirm("Disable this AI account immediately?")) return;
          await apiFetch("/accounts/" + encodeURIComponent(t.dataset.disable), { method: "DELETE" });
          showMsg("AI account disabled instantly.", false);
          await loadOverview();
        } else if (t.dataset.approve) {
          await apiFetch("/drafts/" + encodeURIComponent(t.dataset.approve) + "/review", {
            method: "POST",
            body: JSON.stringify({ decision: "APPROVE" })
          });
          showMsg("Draft approved and published with 🤖 AI badge!", false);
          await loadOverview();
        } else if (t.dataset.reject) {
          await apiFetch("/drafts/" + encodeURIComponent(t.dataset.reject) + "/review", {
            method: "POST",
            body: JSON.stringify({ decision: "REJECT" })
          });
          showMsg("Draft rejected.", false);
          await loadOverview();
        }
      } catch (err) { showMsg(err.message, true); }
    });

    loadOverview();
  });
})();
