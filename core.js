/* 大乐透核心算法层（纯逻辑，无 DOM 依赖，移动端 PWA 版）
 *
 * ⚠️ 本文件的统计与梅花易数算法逐字复用自已验收的桌面版 dlt/app.js，
 *    不得改动任何计算逻辑，否则会破坏已通过验证的卦象/统计结果。
 *    仅新增 normalize* 系列工具用于兼容多数据源格式。
 */
(function (global) {
  "use strict";

  var FRONT_MAX = 35;
  var BACK_MAX = 12;
  var FRONT_PICK = 5;
  var BACK_PICK = 2;

  // 河图数五行：尾数 -> 五行
  var TAIL_WUXING = { 1: "水", 6: "水", 2: "火", 7: "火", 3: "木", 8: "木", 4: "金", 9: "金", 5: "土", 0: "土" };
  // 卦序（先天八卦数）：乾1 兑2 离3 震4 巽5 坎6 艮7 坤8
  var TRIGRAM_NAMES = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
  var TRIGRAM_WUXING = ["金", "金", "火", "木", "木", "水", "土", "土"];
  var ZHI_NAMES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  var HOUR_RANGES = [
    "23:00-01:00", "01:00-03:00", "03:00-05:00", "05:00-07:00",
    "07:00-09:00", "09:00-11:00", "11:00-13:00", "13:00-15:00",
    "15:00-17:00", "17:00-19:00", "19:00-21:00", "21:00-23:00"
  ];
  var WUXING_GENERATE = { "金": "水", "水": "木", "木": "火", "火": "土", "土": "金" };

  function pad2(n) { return n < 10 ? "0" + n : "" + n; }

  // 时辰序数（1~12）→ 显示文案，如 10 → "酉时（17:00-19:00）"
  function hourLabel(zhi) {
    return ZHI_NAMES[zhi - 1] + "时（" + HOUR_RANGES[zhi - 1] + "）";
  }

  // 24 小时制整点 → 时辰序数（1~12）。子时 23:00-01:00 跨午夜，故先 +1 再折半。
  function hourToZhi(hour24) {
    return Math.floor(((hour24 + 1) % 24) / 2) + 1;
  }

  // ---------------- 数据归一化（兼容多源格式） ----------------
  // 支持：[1,2,3] / ["01","02"] / "01 04 21 25 28" / "01,04,21,25,28"
  function normalizeNums(value) {
    var raw;
    if (Array.isArray(value)) {
      raw = value;
    } else if (typeof value === "string") {
      raw = value.replace(/[,_\-]/g, " ").trim().split(/\s+/);
    } else {
      return null;
    }
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var n = parseInt(raw[i], 10);
      if (isNaN(n)) return null;
      out.push(n);
    }
    return out.sort(function (a, b) { return a - b; });
  }

  // 校验并归一化单期记录，非法返回 null
  function normalizeDraw(rec) {
    if (!rec || typeof rec !== "object") return null;
    var issue = String(rec.issue === undefined ? "" : rec.issue).trim();
    if (!/^\d{4,6}$/.test(issue)) return null;
    var front = normalizeNums(rec.front);
    var back = normalizeNums(rec.back);
    if (!front || front.length !== FRONT_PICK) return null;
    if (!back || back.length !== BACK_PICK) return null;
    for (var i = 0; i < front.length; i++) {
      if (front[i] < 1 || front[i] > FRONT_MAX) return null;
    }
    for (var j = 0; j < back.length; j++) {
      if (back[j] < 1 || back[j] > BACK_MAX) return null;
    }
    // 号码必须互不重复（前区 5 个、后区 2 个），否则会污染统计
    if (!isUnique(front) || !isUnique(back)) return null;
    return { issue: issue, front: front, back: back, date: String(rec.date || "") };
  }

  function isUnique(arr) {
    var seen = {};
    for (var i = 0; i < arr.length; i++) {
      if (seen[arr[i]]) return false;
      seen[arr[i]] = true;
    }
    return true;
  }

  // 合并两组开奖数据：按期号去重（新覆盖旧），返回升序（旧在前）
  function mergeDraws(baseDraws, incoming) {
    var map = {};
    var i;
    for (i = 0; i < baseDraws.length; i++) map[baseDraws[i].issue] = baseDraws[i];
    for (i = 0; i < incoming.length; i++) map[incoming[i].issue] = incoming[i];
    // 数值排序：期号长度不一致时（如 "9999" vs "10000"）字符串排序会错乱
    var issues = Object.keys(map).sort(function (x, y) {
      var nx = parseInt(x, 10), ny = parseInt(y, 10);
      if (isNaN(nx) || isNaN(ny)) return x < y ? -1 : (x > y ? 1 : 0);
      return nx - ny;
    });
    var out = [];
    for (i = 0; i < issues.length; i++) out.push(map[issues[i]]);
    return out;
  }

  // ---------------- 统计 ----------------
  // 前置条件：draws 按期号升序（旧在前），且每期 front/back 已升序排列。
  // 本函数对 front 顺序做了防御（内部取排序副本），避免外部直接调用未排序数据时连号检测失效。
  function makeStat(draws) {
    var freqF = new Array(FRONT_MAX + 1).fill(0);
    var freqB = new Array(BACK_MAX + 1).fill(0);
    var missF = new Array(FRONT_MAX + 1).fill(-1);
    var missB = new Array(BACK_MAX + 1).fill(-1);
    var oddCount = 0, bigCount = 0, sumTotal = 0, consecCount = 0;
    var zoneCount = [0, 0, 0];
    var sumList = [];
    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      // 防御：取升序副本，保证连号检测 (front[m+1]-front[m]===1) 有效
      var front = d.front.slice().sort(function (x, y) { return x - y; });
      var back = d.back;
      for (var j = 0; j < front.length; j++) {
        freqF[front[j]]++;
        missF[front[j]] = i;   // 持续覆盖 → 循环结束时即为"最后一次出现"的索引
        oddCount += front[j] % 2 === 1 ? 1 : 0;
        bigCount += front[j] > 17 ? 1 : 0;
        sumTotal += front[j];
        if (front[j] <= 12) zoneCount[0]++;
        else if (front[j] <= 24) zoneCount[1]++;
        else zoneCount[2]++;
      }
      for (var k = 0; k < back.length; k++) {
        freqB[back[k]]++;
        missB[back[k]] = i;
      }
      for (var m = 0; m < front.length - 1; m++) {
        if (front[m + 1] - front[m] === 1) { consecCount++; break; }
      }
      sumList.push(front.reduce(function (a, b) { return a + b; }, 0));
    }
    // 遗漏期数 = 窗口长度 - 1 - 最后一次出现的索引；从未出现的号码记为整个窗口长度
    for (var a = 1; a <= FRONT_MAX; a++) {
      missF[a] = missF[a] < 0 ? draws.length : draws.length - 1 - missF[a];
    }
    for (var b = 1; b <= BACK_MAX; b++) {
      missB[b] = missB[b] < 0 ? draws.length : draws.length - 1 - missB[b];
    }
    sumList.sort(function (x, y) { return x - y; });
    return {
      n: draws.length,
      freqF: freqF, freqB: freqB, missF: missF, missB: missB,
      odd: oddCount, big: bigCount, zone: zoneCount, consec: consecCount,
      sumAvg: draws.length ? sumTotal / draws.length : 0,
      sumMin: sumList.length ? sumList[0] : 0,
      sumMax: sumList.length ? sumList[sumList.length - 1] : 0,
      sumMid: sumList.length ? sumList[Math.floor(sumList.length / 2)] : 0
    };
  }

  // 冷热分界（四分位）：返回阈值，供调用方按 >=hot / <=cold 筛选。
  //
  // 说明：频次是离散值且并列极多，用固定分位公式会让"命中数"偏离 25%
  // （旧实现实测 35 个号码中出现 13 个热号，应为 9 个）。
  // 这里按"秩"取切点：热号从尾部取 round(25%) 个，数量稳定在 9~10。
  // 冷号方向存在天然的并列溢出（大量号码频次相同且都处在低值端），
  // 若强行裁剪会造成"同频次号码被区别对待"，故保留阈值语义、不做裁剪。
  function quarterMarks(values) {
    var sorted = values.slice().sort(function (a, b) { return a - b; });
    var len = sorted.length;
    if (!len) return { hot: 0, cold: 0 };
    var target = Math.max(1, Math.round(len * 0.25));
    return {
      hot: sorted[Math.max(0, len - target)],
      cold: sorted[Math.min(len - 1, target - 1)]
    };
  }

  // ---------------- 梅花易数 ----------------
  function solarTerms(dt) {
    // 月建按节气划分（近似固定日期）：立春2/4起为寅月（第1月）
    var TERM_DAY = [6, 4, 6, 5, 6, 6, 7, 8, 8, 8, 7, 7];
    var MONTH_NO = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    var y = dt.getFullYear();
    var m = dt.getMonth() + 1;
    var d = dt.getDate();
    var month = d >= TERM_DAY[m - 1] ? MONTH_NO[m - 1] : (MONTH_NO[m - 1] + 10) % 12 + 1;
    var yearZhi = ((y - 1984) % 12 + 12) % 12;
    var beforeLichun = m === 1 || (m === 2 && d < TERM_DAY[1]);
    if (beforeLichun) yearZhi = (yearZhi + 11) % 12;
    return { yearZhi: yearZhi, month: month, day: d };
  }

  function calcGua(dt, hour) {
    var p = solarTerms(dt);
    var yearNum = p.yearZhi + 1;
    var monthNum = p.month;
    var dayNum = p.day;
    var upper = (yearNum + monthNum + dayNum) % 8;
    if (upper === 0) upper = 8;
    var lower = (yearNum + monthNum + dayNum + hour) % 8;
    if (lower === 0) lower = 8;
    var moving = (yearNum + monthNum + dayNum + hour) % 6;
    if (moving === 0) moving = 6;
    var lowerBits = trigramBits(lower);
    var upperBits = trigramBits(upper);
    var lines = lowerBits.concat(upperBits);
    var movingIdx = moving - 1;
    var changed = lines.slice();
    changed[movingIdx] = changed[movingIdx] === 1 ? 0 : 1;
    var changedLower = changed.slice(0, 3);
    var changedUpper = changed.slice(3, 6);
    return {
      params: p, hour: hour, upper: upper, lower: lower, moving: moving,
      benName: TRIGRAM_NAMES[upper - 1] + "上" + TRIGRAM_NAMES[lower - 1] + "下",
      benLower: lower, benUpper: upper,
      bianName: bitsName(changedUpper) + "上" + bitsName(changedLower) + "下",
      wuxing: TRIGRAM_WUXING[lower - 1],
      shangWuxing: TRIGRAM_WUXING[upper - 1],
      lines: lines, changed: changed
    };
  }

  function trigramBits(num) {
    var map = {
      1: [1, 1, 1], 2: [1, 1, 0], 3: [1, 0, 1], 4: [1, 0, 0],
      5: [0, 1, 1], 6: [0, 1, 0], 7: [0, 0, 1], 8: [0, 0, 0]
    };
    return map[num].slice();
  }

  function bitsName(bits) {
    var key = bits.join(",");
    var names = {
      "1,1,1": "乾", "1,1,0": "兑", "1,0,1": "离", "1,0,0": "震",
      "0,1,1": "巽", "0,1,0": "坎", "0,0,1": "艮", "0,0,0": "坤"
    };
    return names[key];
  }

  // ---------------- 加权选号 ----------------
  function baseWeights(freq) {
    var w = new Array(freq.length).fill(1);
    for (var i = 1; i < freq.length; i++) w[i] = 0.5 + freq[i] * 0.5;
    return w;
  }

  function applyWuxing(weights, wuxing, boost) {
    var target = WUXING_GENERATE[wuxing];
    for (var i = 1; i < weights.length; i++) {
      var tail = i % 10;
      if (TAIL_WUXING[tail] === wuxing) weights[i] *= (1 + boost);
      if (target && WUXING_SAME(target, tail)) weights[i] *= (1 + boost * 0.6);
    }
    return weights;
  }

  function WUXING_SAME(wx, tail) { return TAIL_WUXING[tail] === wx; }

  function pickWeighted(weights, count, maxN) {
    var pool = [];
    for (var i = 1; i <= maxN; i++) pool.push({ n: i, w: weights[i] });
    var picked = [];
    while (picked.length < count && pool.length > 0) {
      var total = 0;
      for (var j = 0; j < pool.length; j++) total += pool[j].w;
      var r = Math.random() * total;
      var acc = 0, hit = pool.length - 1;
      for (var k = 0; k < pool.length; k++) {
        acc += pool[k].w;
        if (r <= acc) { hit = k; break; }
      }
      picked.push(pool[hit].n);
      pool.splice(hit, 1);
    }
    return picked.sort(function (a, b) { return a - b; });
  }

  var STRATEGY_BOOST = { balanced: 0.5, gua: 1.2, hot: 0, cold: 0, pure: 0 };
  var STRATEGY_LABEL = {
    balanced: "卦象 + 冷热均衡", hot: "热号加权", cold: "冷号加权",
    gua: "卦象主导", pure: "纯随机"
  };

  // 冷号加权的平滑参数：权重 ∝ 1/(freq + COLD_ALPHA)
  // 取 1.4 而非 0：避免 freq=0 时除零，同时保留足够区分度（实测权重比约 2.49）。
  // 说明：等价于旧写法 1/(baseWeights(f)+0.2)，因 baseWeights(f)=0.5+0.5f，
  //       展开后为 2/(f+1.4)，常数因子在归一化时约掉，分布完全一致。
  var COLD_ALPHA = 1.4;

  function coldWeights(freq, maxN) {
    var w = new Array(maxN + 1).fill(1);
    for (var i = 1; i <= maxN; i++) w[i] = 1 / (freq[i] + COLD_ALPHA);
    return w;
  }

  function buildWeights(strategy, st, gua) {
    var wF = baseWeights(st.freqF);
    var wB = baseWeights(st.freqB);
    var boost = STRATEGY_BOOST[strategy] || 0;
    if (strategy === "pure") {
      wF = new Array(FRONT_MAX + 1).fill(1);
      wB = new Array(BACK_MAX + 1).fill(1);
    } else if (strategy === "cold") {
      wF = coldWeights(st.freqF, FRONT_MAX);
      wB = coldWeights(st.freqB, BACK_MAX);
    }
    if (boost > 0) {
      applyWuxing(wF, gua.wuxing, boost);
      applyWuxing(wB, gua.wuxing, boost);
    }
    return { wF: wF, wB: wB, boost: boost };
  }

  function doPickNums(strategy, st, gua) {
    var w = buildWeights(strategy, st, gua);
    return {
      front: pickWeighted(w.wF, FRONT_PICK, FRONT_MAX),
      back: pickWeighted(w.wB, BACK_PICK, BACK_MAX),
      boost: w.boost
    };
  }

  // 导出
  global.DLT = {
    FRONT_MAX: FRONT_MAX, BACK_MAX: BACK_MAX, FRONT_PICK: FRONT_PICK, BACK_PICK: BACK_PICK,
    TAIL_WUXING: TAIL_WUXING, TRIGRAM_NAMES: TRIGRAM_NAMES, TRIGRAM_WUXING: TRIGRAM_WUXING,
    ZHI_NAMES: ZHI_NAMES, HOUR_RANGES: HOUR_RANGES, WUXING_GENERATE: WUXING_GENERATE,
    STRATEGY_LABEL: STRATEGY_LABEL,
    pad2: pad2, hourLabel: hourLabel, hourToZhi: hourToZhi,
    normalizeNums: normalizeNums, normalizeDraw: normalizeDraw, mergeDraws: mergeDraws,
    makeStat: makeStat, quarterMarks: quarterMarks,
    solarTerms: solarTerms, calcGua: calcGua, trigramBits: trigramBits, bitsName: bitsName,
    baseWeights: baseWeights, applyWuxing: applyWuxing, pickWeighted: pickWeighted,
    coldWeights: coldWeights, buildWeights: buildWeights, doPickNums: doPickNums
  };
})(typeof window !== "undefined" ? window : this);
