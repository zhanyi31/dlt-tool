/* 大乐透 PWA — 应用层（渲染 + 数据加载 + 联网更新）
 * 依赖：core.js（纯算法层，已回归验证）、data.js（内嵌兜底数据）
 */
(function () {
  "use strict";

  var D = window.DLT;

  // 联网数据源（primary 更快，fallback 走 CDN）
  var NET_SOURCES = [
    { name: "raw.githubusercontent.com", url: "https://raw.githubusercontent.com/terry2010/china-lottery-caipiao-data/main/data/dlt.json" },
    { name: "cdn.jsdelivr.net", url: "https://cdn.jsdelivr.net/gh/terry2010/china-lottery-caipiao-data@main/data/dlt.json" }
  ];
  var STORAGE_KEY = "dlt_draws_cache_v1";
  var NET_TIMEOUT = 20000;

  // ---------------- 状态 ----------------
  var draws = [];        // 升序（旧在前）
  var meta = {};
  var isDemo = false;
  var histShown = 20;

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // ---------------- 数据加载 ----------------
  function demoData() {
    var arr = [];
    for (var i = 1; i <= 60; i++) {
      var f = [], b = [];
      while (f.length < 5) { var n = 1 + Math.floor(Math.random() * 35); if (f.indexOf(n) < 0) f.push(n); }
      while (b.length < 2) { var m = 1 + Math.floor(Math.random() * 12); if (b.indexOf(m) < 0) b.push(m); }
      arr.push({ issue: "DEMO" + D.pad2(i), front: f.sort(function (x, y) { return x - y; }),
        back: b.sort(function (x, y) { return x - y; }), date: "示例" });
    }
    return arr;
  }

  function buildMeta(source) {
    var last = draws[draws.length - 1];
    return {
      source: source,
      total: draws.length,
      latestIssue: last ? last.issue : "",
      latestDate: last ? last.date : ""
    };
  }

  // 优先级 1：内嵌 data.js
  function loadEmbedded() {
    if (window.DLT_DATA && Array.isArray(window.DLT_DATA.draws) && window.DLT_DATA.draws.length) {
      draws = window.DLT_DATA.draws.slice();
      meta = window.DLT_DATA.meta || buildMeta("内嵌数据");
      meta = buildMeta("内置数据（打包于 " + (meta.builtAt || "构建时") + "）");
      isDemo = false;
      return true;
    }
    draws = demoData();
    meta = buildMeta("内置示例数据");
    isDemo = true;
    return false;
  }

  // 优先级 2：本地缓存（上次联网更新结果，免重复下载）
  function applyCache() {
    var raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return false;
    }
    if (!raw) return false;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.draws) || !parsed.draws.length) return false;
      draws = D.mergeDraws(draws, parsed.draws);
      meta = buildMeta("本地缓存 + 内置数据");
      meta.cachedAt = parsed.cachedAt || "";
      return true;
    } catch (e) {
      return false;
    }
  }

  function saveCache(netDraws) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cachedAt: new Date().toISOString(),
        draws: netDraws
      }));
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------------- 顶部信息 ----------------
  function renderHeader() {
    var parts = ["共 <b>" + meta.total + "</b> 期"];
    if (meta.latestIssue) {
      parts.push("最新 <b>" + esc(meta.latestIssue) + "</b> 期");
    }
    var line = parts.join(" · ");
    if (meta.latestDate) line += "（数据截至 " + esc(meta.latestDate) + "）";
    $("dataMeta").innerHTML = line;

    var detail = [
      "<div>数据源：<b>" + esc(meta.source || "内置") + "</b></div>",
      "<div>期数：" + meta.total + " 期（" + esc(draws[0] ? draws[0].issue : "") + " ~ " + esc(meta.latestIssue || "") + "）</div>",
      "<div>覆盖区间：" + esc(draws[0] ? draws[0].date : "") + " ~ " + esc(meta.latestDate || "") + "</div>"
    ];
    if (meta.cachedAt) detail.push("<div>上次联网更新：" + esc(meta.cachedAt.slice(0, 19).replace("T", " ")) + "</div>");
    $("dataDetail").innerHTML = detail.join("");
  }

  // ---------------- 统计页 ----------------
  function windowDraws() {
    var v = $("statWindow").value;
    if (v === "all") return draws;
    return draws.slice(Math.max(0, draws.length - parseInt(v, 10)));
  }

  // 热力网格：颜色深浅按出现次数映射
  function renderHeatGrid(elemId, freq, maxN, hue) {
    var max = 0, i;
    for (i = 1; i <= maxN; i++) if (freq[i] > max) max = freq[i];
    var html = "";
    for (i = 1; i <= maxN; i++) {
      var ratio = max ? freq[i] / max : 0;
      // 0.12~1 透明度映射，保证最小也可见
      var alpha = 0.12 + ratio * 0.88;
      var bg = "rgba(" + hue + "," + alpha.toFixed(2) + ")";
      var fg = ratio > 0.55 ? "#fff" : "#2c3345";
      html += '<div class="heat-cell" style="background:' + bg + ';color:' + fg + '">' +
        D.pad2(i) + '<span class="cnt">' + freq[i] + "次</span></div>";
    }
    $(elemId).innerHTML = html;
  }

  function renderStat() {
    var ws = windowDraws();
    if (!ws.length) return;
    var st = D.makeStat(ws);
    renderHeatGrid("heatFront", st.freqF, 35, "210,59,59");
    renderHeatGrid("heatBack", st.freqB, 12, "59,111,210");
    $("statRange").textContent = "统计范围：" + ws[0].issue + " ~ " + ws[ws.length - 1].issue + "（共 " + ws.length + " 期）";
    renderHotCold(st);
    renderShape(st);
  }

  function renderHotCold(st) {
    var fq = D.quarterMarks(st.freqF.slice(1));
    var bq = D.quarterMarks(st.freqB.slice(1));

    function list(freq, mark, maxN, isHot) {
      var out = [];
      for (var n = 1; n <= maxN; n++) {
        if (isHot && freq[n] >= mark.hot) out.push(D.pad2(n));
        if (!isHot && freq[n] <= mark.cold) out.push(D.pad2(n));
      }
      return out;
    }
    function topMiss(miss, maxN, top) {
      var arr = [];
      for (var n = 1; n <= maxN; n++) arr.push({ n: n, m: miss[n] });
      arr.sort(function (a, b) { return b.m - a.m; });
      return arr.slice(0, top);
    }
    function badges(arr, cls) {
      return arr.map(function (s) { return '<span class="badge ' + cls + '">' + s + "</span>"; }).join("");
    }

    var html = "";
    html += '<div class="stat-item"><div class="k">前区热号</div><div class="v">' +
      badges(list(st.freqF, fq, 35, true), "hot") + "</div></div>";
    html += '<div class="stat-item"><div class="k">前区冷号</div><div class="v">' +
      badges(list(st.freqF, fq, 35, false), "cold") + "</div></div>";
    html += '<div class="stat-item"><div class="k">后区热号</div><div class="v">' +
      badges(list(st.freqB, bq, 12, true), "hot") + "</div></div>";
    html += '<div class="stat-item"><div class="k">后区冷号</div><div class="v">' +
      badges(list(st.freqB, bq, 12, false), "cold") + "</div></div>";
    html += '<div class="stat-item"><div class="k">前区遗漏最久</div><div class="v">' +
      topMiss(st.missF, 35, 4).map(function (o) { return D.pad2(o.n) + "<small>(" + o.m + ")</small>"; }).join(" ") + "</div></div>";
    html += '<div class="stat-item"><div class="k">后区遗漏最久</div><div class="v">' +
      topMiss(st.missB, 12, 3).map(function (o) { return D.pad2(o.n) + "<small>(" + o.m + ")</small>"; }).join(" ") + "</div></div>";
    $("hotCold").innerHTML = html;
  }

  function renderShape(st) {
    var n = st.n || 1;
    var items = [
      ["平均奇偶比", Math.round(st.odd / n * 10) / 10 + ":" + Math.round((n * 5 - st.odd) / n * 10) / 10],
      ["平均大小比", Math.round(st.big / n * 10) / 10 + ":" + Math.round((n * 5 - st.big) / n * 10) / 10],
      ["和值 均值/中位", Math.round(st.sumAvg) + " / " + st.sumMid],
      ["和值范围", st.sumMin + "~" + st.sumMax],
      ["三区间均值", Math.round(st.zone[0] / n * 10) / 10 + "·" + Math.round(st.zone[1] / n * 10) / 10 + "·" + Math.round(st.zone[2] / n * 10) / 10],
      ["含连号占比", Math.round(st.consec / n * 100) + "%"]
    ];
    var html = "";
    items.forEach(function (it) {
      html += '<div class="stat-item"><div class="k">' + it[0] + '</div><div class="v">' + it[1] + "</div></div>";
    });
    $("shapeStats").innerHTML = html;
  }

  // ---------------- 历史页 ----------------
  function histItemHTML(d) {
    var f = d.front.map(function (x) { return D.pad2(x); }).join(" ");
    var b = d.back.map(function (x) { return D.pad2(x); }).join(" ");
    return '<div class="hist-item">' +
      '<div class="hist-meta"><div class="iss">' + esc(d.issue) + '</div><div class="dt">' + esc(d.date) + "</div></div>" +
      '<div class="hist-nums"><span class="numball front small">' + f.split(" ")[0] + "</span>" +
      '<span class="numball front small">' + f.split(" ")[1] + "</span>" +
      '<span class="numball front small">' + f.split(" ")[2] + "</span>" +
      '<span class="numball front small">' + f.split(" ")[3] + "</span>" +
      '<span class="numball front small">' + f.split(" ")[4] + "</span>" +
      '<span class="numball back small">' + b.split(" ")[0] + "</span>" +
      '<span class="numball back small">' + b.split(" ")[1] + "</span></div></div>";
  }

  function renderHistory(reset) {
    if (reset) histShown = parseInt($("histCount").value, 10);
    var reversed = draws.slice().reverse();
    var ws = reversed.slice(0, histShown);
    $("histList").innerHTML = ws.map(histItemHTML).join("");
    $("histSummary").textContent = "已显示 " + ws.length + " / " + draws.length + " 期";
    $("btnMore").classList.toggle("hidden", histShown >= draws.length);
  }

  // ---------------- 卦象与选号 ----------------
  function renderGua(gua) {
    function symbol(bits) {
      return bits.slice().reverse().map(function (b) { return b === 1 ? "▅▅▅" : "▅ ▅"; }).join("\n");
    }
    var gen = D.WUXING_GENERATE[gua.wuxing] || "";
    $("guaBox").innerHTML =
      '<div class="gua-symbol">本卦\n' + symbol(gua.lines) + "</div>" +
      '<div class="gua-symbol">变卦\n' + symbol(gua.changed) + "</div>" +
      '<div class="gua-info">' +
      '<div class="row">年支<b>' + D.ZHI_NAMES[gua.params.yearZhi] + "</b>（" + (gua.params.yearZhi + 1) + "）· 月 <b>" + gua.params.month + "</b> · 日 <b>" + gua.params.day + "</b></div>" +
      '<div class="row">时辰 <b>' + D.hourLabel(gua.hour) + "</b></div>" +
      '<div class="row">上卦 <b>' + D.TRIGRAM_NAMES[gua.upper - 1] + "</b>（" + D.TRIGRAM_WUXING[gua.upper - 1] + "）· 下卦 <b>" +
        D.TRIGRAM_NAMES[gua.lower - 1] + "</b>（" + D.TRIGRAM_WUXING[gua.lower - 1] + "）</div>" +
      '<div class="row">动爻 <b>第 ' + gua.moving + " 爻</b> · 本卦 <b>" + gua.benName + "</b> → <b>" + gua.bianName + "</b></div>" +
      '<div class="row">体卦五行 <b>' + gua.wuxing + "</b>" + (gen ? "，生 <b>" + gen + "</b>" : "") + "</div>" +
      "</div>";
  }

  function parseGuaDate() {
    var v = $("guaDate").value;
    if (v) {
      var p = v.split("-");
      var dt = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
      if (!isNaN(dt.getTime())) return dt;
    }
    return new Date();
  }

  function onPick() {
    var strategy = $("pickStrategy").value;
    var ws = windowDraws();
    if (!ws.length) return;
    var st = D.makeStat(ws);
    var gua = D.calcGua(parseGuaDate(), parseInt($("guaHour").value, 10));
    renderGua(gua);

    var res = D.doPickNums(strategy, st, gua);
    var note = res.boost > 0
      ? "卦象五行 <b>" + gua.wuxing + "</b> 及其所生 <b>" + (D.WUXING_GENERATE[gua.wuxing] || "—") +
        "</b> 对应尾数权重上浮 +" + Math.round(res.boost * 100) + "%"
      : "未使用卦象加权";
    var html = '<div class="result-title">选号结果（' + D.STRATEGY_LABEL[strategy] + "）</div><div class=\"result-nums\">";
    res.front.forEach(function (n) { html += '<span class="numball front">' + D.pad2(n) + "</span>"; });
    res.back.forEach(function (n) { html += '<span class="numball back">' + D.pad2(n) + "</span>"; });
    html += '</div><div class="result-note">依据：' + note +
      "；冷热权重来自当前统计窗口。<br>⚠️ 加权随机抽样生成，仅供娱乐，不改变实际中奖概率。</div>";
    $("pickResult").innerHTML = html;
  }

  // ---------------- 联网更新 ----------------
  function setStatus(el, msg, cls) {
    el.className = "status " + cls;
    el.innerHTML = msg;
  }

  function fetchWithTimeout(url, ms) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
    return fetch(url, { cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.json();
      })
      .catch(function (e) {
        clearTimeout(timer);
        throw e;
      });
  }

  // 从任意源结构提取 draw 数组
  function extractDraws(json) {
    var arr = Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : null);
    if (!arr) throw new Error("数据格式无法识别");
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var n = D.normalizeDraw(arr[i]);
      if (n) out.push(n);
    }
    if (!out.length) throw new Error("未解析到有效开奖记录");
    return out;
  }

  function trySources(idx, statusEl) {
    if (idx >= NET_SOURCES.length) {
      setStatus(statusEl, "❌ 所有数据源均不可用（已尝试 " + NET_SOURCES.length + " 个）。<br>" +
        "请检查网络后重试；当前仍可正常使用已内置的历史数据。", "err");
      return Promise.reject(new Error("all sources failed"));
    }
    var src = NET_SOURCES[idx];
    setStatus(statusEl, "⏳ 正在从 <b>" + src.name + "</b> 获取最新数据…", "info");
    return fetchWithTimeout(src.url, NET_TIMEOUT)
      .then(function (json) {
        return { draws: extractDraws(json), source: src.name };
      })
      .catch(function () {
        return trySources(idx + 1, statusEl);
      });
  }

  function onNetUpdate() {
    var btn = $("btnNetUpdate");
    var statusEl = $("updateStatus");
    var before = meta.latestIssue;
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span> 更新中…';

    trySources(0, statusEl)
      .then(function (res) {
        var merged = D.mergeDraws(draws, res.draws);
        var added = merged.length - draws.length;
        draws = merged;
        meta = buildMeta("联网更新（" + res.source + "）");
        meta.cachedAt = new Date().toISOString();
        var cached = saveCache(res.draws);

        renderHeader();
        renderStat();
        renderHistory(true);
        renderGua(D.calcGua(parseGuaDate(), parseInt($("guaHour").value, 10)));

        var msg = "✅ 更新成功：最新 <b>" + esc(meta.latestIssue) + "</b> 期（" + esc(meta.latestDate) + "），共 " +
          meta.total + " 期。";
        msg += added > 0 ? "新增 <b>" + added + "</b> 期。" : "（无新期次，数据已是最新）";
        if (before && before !== meta.latestIssue) msg += "<br>期号：" + esc(before) + " → " + esc(meta.latestIssue);
        if (!cached) msg += "<br><span class=\"small\">（本地缓存写入失败，本次更新仅当前会话有效）</span>";
        setStatus(statusEl, msg, "ok");
      })
      .catch(function () {
        // trySources 内已设置 err 状态；此处兜底
        if (!statusEl.className || statusEl.className.indexOf("err") < 0) {
          setStatus(statusEl, "❌ 更新失败，请检查网络。当前数据仍可正常使用。", "err");
        }
      })
      .then(function () {
        btn.disabled = false;
        btn.textContent = "联网更新数据";
      });
  }

  // ---------------- 手动导入 ----------------
  function onImport(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result);
      var json = null;
      try {
        json = JSON.parse(text);
      } catch (e) {
        var m = text.match(/window\.DLT_DATA\s*=\s*([\s\S]*?);?\s*$/);
        if (m) {
          try { json = JSON.parse(m[1]); } catch (e2) { json = null; }
        }
      }
      var statusEl = $("importStatus");
      if (!json) {
        setStatus(statusEl, "❌ 导入失败：无法解析文件，请确认是 data.json 或 data.js。", "err");
        return;
      }
      var incoming;
      try {
        incoming = extractDraws(json);
      } catch (e) {
        setStatus(statusEl, "❌ 导入失败：" + esc(e.message), "err");
        return;
      }
      var before = draws.length;
      draws = D.mergeDraws(draws, incoming);
      meta = buildMeta("手动导入");
      renderHeader();
      renderStat();
      renderHistory(true);
      refreshGua();
      setStatus(statusEl, "✅ 导入成功：解析 " + incoming.length + " 期，合并后共 " + draws.length +
        " 期（新增 " + (draws.length - before) + " 期），最新 " + esc(meta.latestIssue) + " 期。", "ok");
    };
    reader.readAsText(file, "utf-8");
  }

  // ---------------- 页面切换 ----------------
  var currentPage = "stat";

  function switchPage(name) {
    currentPage = name;
    ["stat", "pick", "history", "data"].forEach(function (p) {
      $("page-" + p).classList.toggle("hidden", p !== name);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".tabbar button"), function (b) {
      b.classList.toggle("active", b.getAttribute("data-page") === name);
    });
    if (name === "pick") refreshGua();
    if (name === "history") renderHistory(true);
    window.scrollTo(0, 0);
    if (history.replaceState) history.replaceState(null, "", "#" + name);
  }

  function refreshGua() {
    renderGua(D.calcGua(parseGuaDate(), parseInt($("guaHour").value, 10)));
  }

  // ---------------- PWA ----------------
  function registerSW() {
    if (!("serviceWorker" in navigator)) {
      $("pwaHint").textContent = "当前浏览器不支持 Service Worker，离线功能不可用。";
      return;
    }
    // SW 需要 https 或 localhost
    var secure = location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1";
    if (!secure) {
      $("pwaHint").innerHTML = "⚠️ 当前以 <b>" + location.protocol + "</b> 访问，Service Worker 不可用（需 HTTPS 或 localhost）。部署到 GitHub Pages 后即可离线使用。";
      return;
    }
    navigator.serviceWorker.register("./sw.js").then(function () {
      $("pwaHint").textContent = "✅ 已启用离线缓存，断网也能使用。";
    }).catch(function (e) {
      $("pwaHint").textContent = "离线缓存注册失败：" + e.message;
    });
  }

  // ---------------- 初始化 ----------------
  function init() {
    var ok = loadEmbedded();
    applyCache();
    if (ok) meta = buildMeta(meta.source);
    if (!isDemo) meta = buildMeta(meta.source);

    renderHeader();
    renderStat();
    renderHistory(true);

    // 时辰下拉
    var sel = $("guaHour");
    for (var h = 1; h <= 12; h++) {
      var o = document.createElement("option");
      o.value = String(h);
      o.textContent = D.hourLabel(h);
      sel.appendChild(o);
    }
    var now = new Date();
    sel.value = String(D.hourToZhi(now.getHours()));
    $("guaDate").value = now.getFullYear() + "-" + D.pad2(now.getMonth() + 1) + "-" + D.pad2(now.getDate());
    refreshGua();

    // 事件
    $("statWindow").addEventListener("change", renderStat);
    $("histCount").addEventListener("change", function () { renderHistory(true); });
    $("btnMore").addEventListener("click", function () {
      histShown += parseInt($("histCount").value, 10);
      renderHistory(false);
    });
    $("btnPick").addEventListener("click", onPick);
    $("guaDate").addEventListener("change", refreshGua);
    $("guaHour").addEventListener("change", refreshGua);
    $("btnNetUpdate").addEventListener("click", onNetUpdate);
    $("importFile").addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) onImport(e.target.files[0]);
    });
    Array.prototype.forEach.call(document.querySelectorAll(".tabbar button"), function (b) {
      b.addEventListener("click", function () { switchPage(b.getAttribute("data-page")); });
    });

    // 支持 shortcut / 深链
    var hash = (location.hash || "").replace("#", "");
    if (["stat", "pick", "history", "data"].indexOf(hash) >= 0) switchPage(hash);

    registerSW();

    if (isDemo) {
      $("dataMeta").innerHTML = "未找到 data.js，当前为内置示例数据";
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
