/* Service Worker —— 大乐透 PWA 离线缓存
 *
 * 缓存策略：
 *   app shell（html/js/css/manifest/图标）→ Cache First（离线优先，升级靠版本号）
 *   data.js（内嵌开奖数据）              → Cache First
 *   GitHub 数据源（联网更新）            → Network First，带超时降级
 *
 * 升级方式：改动 CACHE_VERSION 即可让旧缓存整体失效。
 */
"use strict";

var CACHE_VERSION = "dlt-tool-v4";
var SHELL_CACHE = CACHE_VERSION + "-shell";
var RUNTIME_CACHE = CACHE_VERSION + "-runtime";

// 预缓存：应用外壳（相对路径，兼容部署在子目录）
var PRECACHE_URLS = [
  "./",
  "./index.html",
  "./app.css",
  "./core.js",
  "./app.js",
  "./data.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png"
];

// 联网更新的数据源（Network First）
var DATA_HOSTS = ["raw.githubusercontent.com", "cdn.jsdelivr.net"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      // 逐个 add，单个失败不影响整体安装（避免因 404 导致 SW 装不上）
      return Promise.all(PRECACHE_URLS.map(function (url) {
        return cache.add(url).catch(function () { return null; });
      }));
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== SHELL_CACHE && key !== RUNTIME_CACHE) return caches.delete(key);
        return null;
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isDataRequest(url) {
  for (var i = 0; i < DATA_HOSTS.length; i++) {
    if (url.hostname === DATA_HOSTS[i]) return true;
  }
  return false;
}

// Network First：先网络，失败/超时回退缓存
function networkFirst(request) {
  return new Promise(function (resolve) {
    var timer = setTimeout(function () {
      caches.match(request).then(function (cached) {
        resolve(cached || Response.error());
      });
    }, 8000);

    fetch(request).then(function (resp) {
      clearTimeout(timer);
      if (resp && resp.ok) {
        var copy = resp.clone();
        caches.open(RUNTIME_CACHE).then(function (cache) { cache.put(request, copy); });
      }
      resolve(resp);
    }).catch(function () {
      clearTimeout(timer);
      caches.match(request).then(function (cached) {
        resolve(cached || Response.error());
      });
    });
  });
}

// Cache First：先缓存，未命中再网络并回填
function cacheFirst(request) {
  return caches.match(request).then(function (cached) {
    if (cached) return cached;
    return fetch(request).then(function (resp) {
      if (resp && resp.ok) {
        var copy = resp.clone();
        caches.open(SHELL_CACHE).then(function (cache) { cache.put(request, copy); });
      }
      return resp;
    });
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url;
  try {
    url = new URL(request.url);
  } catch (e) {
    return;
  }

  // 联网更新的数据源 → Network First
  if (isDataRequest(url)) {
    event.respondWith(networkFirst(request));
    return;
  }

  // 同源资源 → Cache First
  if (url.origin === self.location.origin) {
    event.respondWith(
      cacheFirst(request).catch(function () {
        // 导航请求离线兜底到 index.html
        if (request.mode === "navigate") return caches.match("./index.html");
        return Response.error();
      })
    );
  }
});

// 允许页面主动触发更新检查
self.addEventListener("message", function (event) {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
