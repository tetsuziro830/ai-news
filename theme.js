/*
 * ダーク / ライトの切り替えと「ページの先頭へ」ボタン（全ページ共通）
 * - <head> で読み込む（色を描画前に決めて、チラつきを防ぐ）
 * - 最初は端末の設定（prefers-color-scheme）に合わせ、ボタンで選んだらブラウザに保存する
 */
(function () {
  var KEY = "news-theme";
  var root = document.documentElement;
  var lightQuery = window.matchMedia ? window.matchMedia("(prefers-color-scheme: light)") : null;

  function saved() {
    try {
      var v = localStorage.getItem(KEY);
      return v === "dark" || v === "light" ? v : null;
    } catch (e) {
      return null;
    }
  }

  function current() {
    return saved() || (lightQuery && lightQuery.matches ? "light" : "dark");
  }

  function apply(theme) {
    root.setAttribute("data-theme", theme);
    var btn = document.getElementById("theme-toggle");
    if (btn) {
      var label = theme === "dark" ? "ライトモードにする" : "ダークモードにする";
      btn.textContent = theme === "dark" ? "☀️" : "🌙"; // ☀️ / 🌙
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
  }

  apply(current());

  // 端末の設定が変わったら、ボタンで選んでいない場合だけ追従する
  if (lightQuery && lightQuery.addEventListener) {
    lightQuery.addEventListener("change", function () {
      if (!saved()) apply(current());
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.id = "theme-toggle";
    toggle.className = "theme-toggle";
    toggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      try {
        localStorage.setItem(KEY, next);
      } catch (e) {
        /* 保存できない環境では、このページを開いている間だけ切り替える */
      }
      apply(next);
    });
    document.body.appendChild(toggle);
    apply(root.getAttribute("data-theme") || current());

    var toTop = document.createElement("button");
    toTop.type = "button";
    toTop.className = "to-top";
    toTop.textContent = "↑"; // ↑
    toTop.setAttribute("aria-label", "ページの先頭へ");
    toTop.title = "ページの先頭へ";
    toTop.addEventListener("click", function () {
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    });
    document.body.appendChild(toTop);

    function onScroll() {
      toTop.classList.toggle("is-visible", window.scrollY > 400);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  });
})();
