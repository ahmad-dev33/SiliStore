/**
 * المكافآت اليومية: سلسلة تسجيل الدخول، زيارة مساحة الراعي، ومحفظة الخصم.
 * الرصيد يُحسب على الخادم (worker/src/index.js) ولا يمكن تعديله من المتصفح.
 */
(function () {
  "use strict";

  const section = document.getElementById("rewards");
  if (!section) return;

  const walletEl = document.getElementById("walletBalance");
  const streakEl = document.getElementById("streakCount");
  const dotsEl = document.getElementById("streakDots");
  const freeEl = document.getElementById("freeDeliveryState");
  const checkinBtn = document.getElementById("checkinBtn");
  const adBtn = document.getElementById("adBtn");
  const msg = document.getElementById("rewardsMsg");
  const guest = document.getElementById("rewardsGuest");
  const guestLink = document.getElementById("rewardsLoginLink");

  const DOTS = 7;
  const AD_SECONDS = 10;
  let adTimer = null;
  let adReady = false;

  function money(value) {
    return `${Number(value || 0).toLocaleString("en-US")} ل.س`;
  }

  function profile() {
    return window.SiliAccount?.profile || null;
  }

  function setMsg(text, type = "") {
    if (!msg) return;
    msg.textContent = text;
    msg.className = `rewards-note ${type}`.trim();
  }

  function render() {
    const user = profile();
    const wallet = Number(user?.wallet || 0);
    const streak = Number(user?.streak || 0);

    if (walletEl) walletEl.textContent = money(wallet);
    if (streakEl) streakEl.textContent = String(streak);

    /* شارة السلسلة في الشريط العلوي: تظهر بعد تسجيل الدخول فقط. */
    const chip = document.getElementById("streakChip");
    const chipCount = document.getElementById("streakChipCount");
    if (chip) chip.classList.toggle("hidden", !user);
    if (chipCount) chipCount.textContent = String(streak);
    if (freeEl) freeEl.textContent = user?.freeDelivery ? "مفتوح ✓" : "لم يُفتح بعد";
    if (guest) guest.classList.toggle("hidden", Boolean(user));

    if (dotsEl) {
      if (!dotsEl.children.length) {
        dotsEl.innerHTML = Array.from({ length: DOTS }, () => "<i></i>").join("");
      }
      Array.from(dotsEl.children).forEach((dot, index) => {
        dot.classList.toggle("done", index < streak);
      });
    }

    if (checkinBtn) {
      if (!user) {
        checkinBtn.disabled = true;
        checkinBtn.textContent = "سجّل الدخول أولاً";
      } else if (user.checkedToday) {
        checkinBtn.disabled = true;
        checkinBtn.textContent = "استلمت مكافأة اليوم ✓";
      } else {
        checkinBtn.disabled = false;
        checkinBtn.textContent = `استلم ${money(user.nextReward || 0)}`;
      }
    }

    if (adBtn) {
      if (!user) {
        adBtn.disabled = true;
        adBtn.textContent = "سجّل الدخول أولاً";
      } else if (user.adDoneToday) {
        adBtn.disabled = true;
        adBtn.textContent = "استلمت مكافأة الراعي اليوم ✓";
      } else if (adReady) {
        adBtn.disabled = false;
        adBtn.textContent = "استلم +15 ل.س";
      } else {
        adBtn.disabled = false;
        adBtn.textContent = "افتح مساحة الراعي";
      }
    }
  }

  async function refresh() {
    try {
      await window.SiliAccount?.refreshProfile?.();
    } catch {
      /* تجاهل: تبقى القيم القديمة */
    }
    render();
  }

  async function claim(kind) {
    if (!profile()) {
      window.SiliAccount?.open("register");
      return;
    }
    const button = kind === "checkin" ? checkinBtn : adBtn;
    if (button) button.disabled = true;
    try {
      const data = kind === "checkin" ? await window.SiliApi.checkin() : await window.SiliApi.adReward();
      if (kind === "ad") adReady = false;
      setMsg(`أُضيف ${money(data.amount)} إلى محفظتك. ستُخصم تلقائياً من طلبك القادم.`, "ok");
      await refresh();
    } catch (error) {
      setMsg(error.message || "تعذر استلام المكافأة.", "error");
      render();
    }
  }

  checkinBtn?.addEventListener("click", () => claim("checkin"));

  adBtn?.addEventListener("click", () => {
    const user = profile();
    if (!user) {
      window.SiliAccount?.open("register");
      return;
    }
    if (user.adDoneToday) return;
    if (adReady) {
      claim("ad");
      return;
    }

    document.getElementById("adBanner")?.scrollIntoView({ behavior: "smooth", block: "center" });
    setMsg("ابقِ مساحة الراعي على الشاشة 10 ثوانٍ.", "");
    adBtn.disabled = true;

    let left = AD_SECONDS;
    adBtn.textContent = `تبقّى ${left} ث`;
    clearInterval(adTimer);
    adTimer = setInterval(() => {
      left -= 1;
      if (left > 0) {
        adBtn.textContent = `تبقّى ${left} ث`;
        return;
      }
      clearInterval(adTimer);
      adReady = true;
      setMsg("جاهز! استلم مكافأة الراعي الآن.", "");
      render();
    }, 1000);
  });

  guestLink?.addEventListener("click", (event) => {
    event.preventDefault();
    window.SiliAccount?.open("register");
  });

  window.addEventListener("sili-account-change", render);
  if (window.SiliAccount?.ready?.then) window.SiliAccount.ready.then(render);
  else render();
})();
