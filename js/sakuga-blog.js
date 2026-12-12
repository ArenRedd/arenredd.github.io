(function () {
  "use strict";

  if (window.__sakugaBlogLoaded) return;
  window.__sakugaBlogLoaded = true;

  const COMPONENTS = [
    "/js/sakuga-vfx/button.js",
    "/js/sakuga-vfx/copy.js",
    "/js/sakuga-vfx/toast.js",
    "/js/sakuga-vfx/segmented.js",
    "/js/sakuga-vfx/select.js",
    "/js/sakuga-vfx/progress.js",
    "/js/sakuga-vfx/tabs.js",
    "/js/sakuga-vfx/command.js",
    "/js/sakuga-vfx/divider.js",
  ];

  // Load CSS once
  if (!document.querySelector('link[href="/css/m-udar.css"]')) {
    const fontLink = document.createElement("link");
    fontLink.rel = "stylesheet";
    fontLink.href = "/css/m-udar.css";
    document.head.appendChild(fontLink);
  }
  if (!document.querySelector('link[href="/css/sakuga-blog.css"]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/css/sakuga-blog.css";
    document.head.appendChild(link);
  }

  const loadScript = (src) =>
    new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) {
        resolve();
        return;
      }
      const s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });

  // Load sequentially so button.js initializes window.SakugaFX cleanly first,
  // and subsequent scripts register their katakana words onto it.
  window.SakugaBlogReady = COMPONENTS.reduce(
    (chain, src) => chain.then(() => loadScript(src)),
    Promise.resolve()
  ).catch((err) => {
    console.error("[sakuga-blog]", err);
  });

  const navigateTo = (url) => {
    if (!url) return;
    if (/^https?:\/\//i.test(url) && !url.startsWith(window.location.origin)) {
      window.open(url, "_blank", "noopener");
      return;
    }
    if (window.pjax && typeof window.pjax.loadUrl === "function") {
      window.pjax.loadUrl(url);
    } else {
      window.location.href = url;
    }
  };

  const syncCanvasPalette = (isDark) => {
    const P = window.SakugaFX?.P;
    if (!P) return;
    if (isDark) {
      P.fill = "#272b30";
      P.shade = "#4e2b33";
      P.shadeDeep = "#7c3442";
      P.line = "#ff7c7c";
      P.ink = "#f1effa";
      P.accent = "#ff5252";
      P.sfx = ["#f1effa", "#272b30"];
    } else {
      P.fill = "#ffffff";
      P.shade = "#ffd0d0";
      P.shadeDeep = "#ff7c7c";
      P.line = "#d63b4e";
      P.ink = "#1d1a4a";
      P.accent = "#ff5252";
      P.sfx = ["#1d1a4a", "#ffffff"];
    }
  };

  let toastTimer = null;
  window.sakugaNotify = (message) => {
    const toast = document.getElementById("sakuga-global-toast");
    if (!toast || typeof toast.show !== "function") return;
    toast.classList.add("active");
    toast.show(message);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (!toast.open) toast.classList.remove("active");
    }, 3000);
  };

  let searchDataPromise = null;
  const getSearchData = () => {
    if (!searchDataPromise) {
      const baseUrl = window.REIMU_CONFIG?.relative || "/";
      searchDataPromise = fetch(`${baseUrl}search.json`)
        .then((r) => (r.ok ? r.json() : []))
        .catch(() => []);
    }
    return searchDataPromise;
  };

  const mountGlobalShell = () => {
    // 1. Global Toast
    if (!document.getElementById("sakuga-global-toast")) {
      const toast = document.createElement("sakuga-toast");
      toast.id = "sakuga-global-toast";
      toast.setAttribute("duration", "2.4");
      document.body.appendChild(toast);
    }

    // 2. Global Command Palette (⌘K)
    let cmd = document.getElementById("sakuga-blog-command");
    if (!cmd) {
      cmd = document.createElement("sakuga-command");
      cmd.id = "sakuga-blog-command";
      cmd.setAttribute("closed", "");
      cmd.setAttribute("hide-trigger", "");
      cmd.setAttribute("modal", "");
      cmd.setAttribute("placeholder", "Search posts, tags, or pages...");
      document.body.appendChild(cmd);

      const quickNav = [
        { id: "nav-home", label: "Home", meta: "Navigation", keywords: "home index posts", url: "/", activeText: "Going Home..." },
        { id: "nav-archives", label: "Archives & Tags", meta: "Navigation", keywords: "archives tags categories", url: "/archives/", activeText: "Opening Archives..." },
        { id: "nav-about", label: "About", meta: "Navigation", keywords: "about bio", url: "/about/", activeText: "Opening About..." },
        { id: "nav-portfolio", label: "Portfolio", meta: "External", keywords: "portfolio projects", url: "https://anandfolio.github.io/", activeText: "Opening Portfolio..." },
      ];
      cmd.setItems(quickNav);

      getSearchData().then((posts) => {
        const postItems = posts.map((p, idx) => ({
          id: `post-${idx}`,
          label: p.title,
          meta: [p.date, ...(p.tags || []).slice(0, 3)].filter(Boolean).join(" · "),
          keywords: `${(p.tags || []).join(" ")} ${(p.categories || []).join(" ")} ${p.content || ""}`,
          url: p.url,
          activeText: "Opening post...",
        }));
        cmd.setItems([...postItems, ...quickNav]);
      });

      cmd.addEventListener("execute", (e) => {
        const item = e.detail?.item;
        if (!item?.url) return;
        setTimeout(() => {
          cmd.close();
          navigateTo(item.url);
        }, 260);
      });
    }

    // 3. Header #sub-nav controls: ⌘K Trigger + 3-way Theme Segmented Bar
    const subNav = document.getElementById("sub-nav");
    if (subNav) {
      if (!subNav.querySelector(".sakuga-cmd-trigger")) {
        const trig = document.createElement("sakuga-button");
        trig.className = "sakuga-cmd-trigger";
        trig.setAttribute("variant", "secondary");
        trig.setAttribute("compact", "");
        trig.setAttribute("aria-label", "Search blog (Command K)");
        trig.innerHTML = '⌘K <span class="sakuga-cmd-label-long">Search</span>';
        trig.addEventListener("click", () => {
          const palette = document.getElementById("sakuga-blog-command");
          palette?.cutIn?.();
        });
        subNav.prepend(trig);
      }

      const oldThemeBtn = subNav.querySelector(".dark-mode-btn");
      if (oldThemeBtn) oldThemeBtn.style.display = "none";

      if (!subNav.querySelector(".sakuga-theme-seg")) {
        const modeToLabel = { auto: "Auto", false: "Light", true: "Dark" };
        const labelToMode = { Auto: "auto", Light: "false", Dark: "true" };
        const saved = localStorage.getItem("dark_mode") || document.documentElement.getAttribute("data-theme-mode") || "auto";

        const seg = document.createElement("sakuga-segmented");
        seg.className = "sakuga-theme-seg";
        seg.setAttribute("compact", "");
        seg.setAttribute("options", "Auto,Light,Dark");
        seg.setAttribute("value", modeToLabel[saved] || "Auto");
        seg.setAttribute("aria-label", "Color theme mode");
        seg.addEventListener("change", (e) => {
          const nextMode = labelToMode[e.detail?.value];
          if (nextMode && typeof window.reimuSetTheme === "function") {
            window.reimuSetTheme(nextMode);
          }
        });
        subNav.appendChild(seg);
      }
    }

    // 4. Back-to-top button
    const topWrap = document.querySelector(".sidebar-top");
    if (topWrap && !topWrap.classList.contains("sakuga-upgraded")) {
      topWrap.classList.add("sakuga-upgraded");
      const topBtn = document.createElement("sakuga-button");
      topBtn.setAttribute("round", "");
      topBtn.setAttribute("aria-label", "Back to top");
      topBtn.textContent = "↑";
      topBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
      topWrap.appendChild(topBtn);
    }

    // Sync current theme state
    const isDarkNow = document.documentElement.getAttribute("data-theme") === "dark";
    syncCanvasPalette(isDarkNow);

    if (!window.__sakugaThemeSyncBound) {
      window.__sakugaThemeSyncBound = true;
      document.body.addEventListener("reimu:theme-set", (e) => {
        syncCanvasPalette(!!e.detail?.isDark);
        const seg = document.querySelector(".sakuga-theme-seg");
        const modeToLabel = { auto: "Auto", false: "Light", true: "Dark" };
        const target = modeToLabel[e.detail?.mode];
        if (seg && target && seg.getAttribute("value") !== target) {
          seg.setAttribute("value", target);
        }
      });
    }
  };

  let cleanupProgress = null;

  const mountPerPageWidgets = () => {
    if (cleanupProgress) {
      cleanupProgress();
      cleanupProgress = null;
    }

    // 1. Sidebar TOC / Author Switcher on post pages
    document.querySelectorAll(".sidebar-btn-wrapper").forEach((wrapper) => {
      if (wrapper.classList.contains("sakuga-upgraded")) return;
      const tocBtn = wrapper.querySelector(".sidebar-toc-btn");
      const commonBtn = wrapper.querySelector(".sidebar-common-btn");
      if (!tocBtn || !commonBtn) return;

      wrapper.classList.add("sakuga-upgraded");
      tocBtn.style.display = "none";
      commonBtn.style.display = "none";

      const seg = document.createElement("sakuga-segmented");
      seg.setAttribute("compact", "");
      seg.setAttribute("options", "Contents,Author");
      seg.setAttribute("value", tocBtn.classList.contains("current") ? "Contents" : "Author");
      seg.addEventListener("change", (e) => {
        if (e.detail?.value === "Contents") tocBtn.click();
        else commonBtn.click();
      });
      wrapper.appendChild(seg);
    });

    // 2. Post Reading Progress Bar
    const articleEntry = document.querySelector(".article-entry");
    const articleInner = document.querySelector(".article-inner");
    if (articleEntry && articleInner && !articleInner.querySelector(".sakuga-reading-card")) {
      const card = document.createElement("div");
      card.className = "sakuga-reading-card";
      card.innerHTML = `<div class="sakuga-reading-title">Reading Progress</div>`;
      const prog = document.createElement("sakuga-progress");
      prog.setAttribute("label", "Article reading progress");
      card.appendChild(prog);

      const footer = articleInner.querySelector(".article-footer");
      if (footer) articleInner.insertBefore(card, footer);
      else articleInner.appendChild(card);

      let notified = false;
      prog.addEventListener("sakuga:done", () => {
        if (!notified) {
          notified = true;
          window.sakugaNotify("Finished reading!");
        }
      });

      let raf = 0;
      const updateProgress = () => {
        raf = 0;
        const rect = articleEntry.getBoundingClientRect();
        const total = Math.max(1, articleEntry.offsetHeight - window.innerHeight * 0.65);
        const passed = Math.max(0, window.innerHeight * 0.35 - rect.top);
        const ratio = Math.min(1, Math.max(0, passed / total));
        prog.set(ratio);
      };

      const onScroll = () => {
        if (!raf) raf = requestAnimationFrame(updateProgress);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      updateProgress();

      cleanupProgress = () => {
        window.removeEventListener("scroll", onScroll);
        if (raf) cancelAnimationFrame(raf);
      };
    }

    // 3. Archive / Tag / Category Filter Dropdown (<sakuga-select>)
    const archiveWrap = document.querySelector(".archives-outer-wrap");
    if (archiveWrap && !archiveWrap.querySelector(".sakuga-archive-bar")) {
      const bar = document.createElement("div");
      bar.className = "sakuga-archive-bar";

      const tagLinks = [...archiveWrap.querySelectorAll(".tag-wrap .archives-tag-list-link")];
      const buildSelect = (entries) => {
        if (bar.querySelector("sakuga-select")) return;
        const sel = document.createElement("sakuga-select");
        sel.setAttribute("placeholder", "Jump to tag or category...");
        entries.slice(0, 60).forEach(({ label, href }) => {
          const opt = document.createElement("option");
          opt.value = href;
          opt.textContent = label;
          sel.appendChild(opt);
        });
        sel.addEventListener("change", (e) => {
          if (e.detail?.value) navigateTo(e.detail.value);
        });
        bar.prepend(sel);
      };

      if (tagLinks.length) {
        const entries = tagLinks.map((a) => ({
          label: `#${a.textContent.trim()}`,
          href: a.getAttribute("href"),
        }));
        buildSelect(entries);
      } else {
        getSearchData().then((posts) => {
          const map = new Map();
          posts.forEach((p) => {
            (p.categories || []).forEach((c) => {
              if (!map.has(`cat:${c}`)) map.set(`cat:${c}`, { label: `Category: ${c}`, href: `/categories/${encodeURIComponent(c).replace(/%20/g, "-")}/` });
            });
            (p.tags || []).forEach((t) => {
              if (!map.has(`tag:${t}`)) map.set(`tag:${t}`, { label: `#${t}`, href: `/tags/${encodeURIComponent(t).replace(/%20/g, "-")}/` });
            });
          });
          buildSelect([...map.values()]);
        });
      }

      const actions = document.createElement("div");
      actions.className = "sakuga-archive-actions";
      const searchBtn = document.createElement("sakuga-button");
      searchBtn.setAttribute("variant", "secondary");
      searchBtn.setAttribute("compact", "");
      searchBtn.textContent = "⌘K Search all posts";
      searchBtn.addEventListener("click", () => {
        document.getElementById("sakuga-blog-command")?.cutIn?.();
      });
      actions.appendChild(searchBtn);
      bar.appendChild(actions);

      archiveWrap.prepend(bar);
    }

    // 4. Raw <pre><code> blocks (posts without figure.highlight)
    document.querySelectorAll(".article-entry pre > code, .post-content pre > code").forEach((codeEl) => {
      const pre = codeEl.parentElement;
      if (pre.closest("figure.highlight") || pre.dataset.sakugaCopyReady) return;
      pre.dataset.sakugaCopyReady = "true";
      const wrap = document.createElement("div");
      wrap.className = "code-figcaption";
      const left = document.createElement("div");
      left.className = "code-left-wrap";
      left.innerHTML = '<div class="code-decoration"></div><div class="code-lang">CODE</div>';
      const right = document.createElement("div");
      right.className = "code-right-wrap";
      const copyBtn = document.createElement("sakuga-copy");
      copyBtn.setAttribute("compact", "");
      copyBtn.setAttribute("label", "Copy");
      copyBtn.getText = () => codeEl.innerText || codeEl.textContent || "";
      copyBtn.addEventListener("copy", () => window.sakugaNotify("Copied to clipboard!"));
      right.appendChild(copyBtn);
      wrap.append(left, right);
      pre.parentNode.insertBefore(wrap, pre);
    });

    // 5. Procedural dry-brush ink dividers (<manga-divider>)
    document.querySelectorAll(".article-inner > .hr-line").forEach((el) => {
      if (el.dataset.mangaUpgraded) return;
      el.dataset.mangaUpgraded = "true";
      const div = document.createElement("manga-divider");
      div.className = "sakuga-article-hr";
      div.setAttribute("label", "ENTRY");
      el.replaceWith(div);
    });

    document.querySelectorAll(".article-entry hr, .post-content hr").forEach((hr) => {
      if (hr.dataset.mangaUpgraded) return;
      hr.dataset.mangaUpgraded = "true";
      const div = document.createElement("manga-divider");
      hr.replaceWith(div);
    });

    const footerLine = document.querySelector("#footer .footer-line");
    if (footerLine && !footerLine.dataset.mangaUpgraded) {
      footerLine.dataset.mangaUpgraded = "true";
      const div = document.createElement("manga-divider");
      footerLine.replaceWith(div);
    }

    // 6. Upgrade Crowd Footer buttons if present
    upgradeCrowdFooter();
  };

  const upgradeCrowdFooter = () => {
    const footer = document.getElementById("footer");
    if (!footer || !footer.classList.contains("crowd-footer") || footer.dataset.sakugaUpgraded) return;
    footer.dataset.sakugaUpgraded = "true";

    const pauseBtn = footer.querySelector(".crowd-footer__pause");
    if (pauseBtn) {
      pauseBtn.style.display = "none";
      const sakPause = document.createElement("sakuga-button");
      sakPause.className = "crowd-footer__pause sakuga-btn-host";
      sakPause.setAttribute("variant", "secondary");
      sakPause.setAttribute("compact", "");
      sakPause.textContent = pauseBtn.textContent.trim();
      sakPause.addEventListener("click", () => {
        pauseBtn.click();
        sakPause.textContent = pauseBtn.textContent.trim();
      });
      pauseBtn.parentNode.insertBefore(sakPause, pauseBtn.nextSibling);
    }

    const topBtn = footer.querySelector(".crowd-footer__top-link");
    if (topBtn) {
      topBtn.style.display = "none";
      const sakTop = document.createElement("sakuga-button");
      sakTop.className = "crowd-footer__top-link sakuga-btn-host";
      sakTop.setAttribute("variant", "secondary");
      sakTop.setAttribute("compact", "");
      sakTop.textContent = "Back to top ↑";
      sakTop.addEventListener("click", () => topBtn.click());
      topBtn.parentNode.insertBefore(sakTop, topBtn.nextSibling);
    }
  };

  // Observe footer creation since crowd-footer.js injects asynchronously
  const footerObserver = new MutationObserver(() => {
    const footer = document.getElementById("footer");
    if (footer && footer.classList.contains("crowd-footer")) {
      window.SakugaBlogReady.then(upgradeCrowdFooter);
      footerObserver.disconnect();
    }
  });
  if (document.body) {
    footerObserver.observe(document.body, { childList: true, subtree: true });
  }

  const init = () => {
    window.SakugaBlogReady.then(() => {
      mountGlobalShell();
      mountPerPageWidgets();
    });
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  window.addEventListener("pjax:complete", init);
})();
