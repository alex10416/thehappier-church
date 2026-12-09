/* 더행복한교회 — 유튜브 최근 방송
   - 첫 화면: 가장 최근 라이브 방송을 크게, 그 이전 라이브 방송 4개를 옆에 목록으로 보여 줍니다.
   - 주일 설교 페이지: 가장 최근 라이브 방송을 보여 줍니다.
   js/config.js 에 유튜브 API 키가 있어야 목록을 읽어 올 수 있습니다. (SETUP-YOUTUBE.md 참고)
   키가 없으면 채널의 라이브 방송 재생목록을 그대로 보여 주고, 목록 대신 채널 바로가기를 표시합니다. */
(function () {
  "use strict";

  var RECENT_COUNT = 4;                 // 옆에 보여 줄 방송 수
  var INCLUDE_FEATURED = false;         // true: 가장 최근 방송부터 4개 / false: 큰 영상으로 나온 방송은 빼고 그다음 4개
  var CACHE_MINUTES = 10;               // 같은 방문자가 다시 열 때 목록을 다시 받지 않는 시간
  var SCAN = 25;                        // 최근 업로드 중 몇 개를 살펴볼지 (라이브가 아닌 영상은 건너뜀)

  var cfg = window.YOUTUBE_CONFIG || {};
  var S = window.SITE || {};
  var C = S.church || {};
  var sermon = S.sermon || {};
  var API = "https://www.googleapis.com/youtube/v3/";

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) {
    return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var fmtDate = function (iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.getFullYear() + "." + pad(d.getMonth() + 1) + "." + pad(d.getDate());
  };
  var channelUrl = String(C.youtube || "").replace(/^http:/, "https:");
  var watchUrl = function (id) { return "https://www.youtube.com/watch?v=" + encodeURIComponent(id); };
  var embedUrl = function (id, autoplay) {
    return "https://www.youtube.com/embed/" + encodeURIComponent(id) + "?rel=0" + (autoplay ? "&autoplay=1" : "");
  };
  // 키가 없을 때: 채널의 라이브 방송 재생목록 (가장 최근 방송이 맨 앞)
  var liveListEmbed = "https://www.youtube.com/embed/videoseries?list=UULV" + String(C.youtubeChannelId || "").slice(2);

  var homePlayer = $("home-player"), recentBox = $("recent-lives"), sermonVideo = $("sermon-video");
  if (!homePlayer && !recentBox && !sermonVideo) return;

  /* ---------- 저장해 둔 목록 (브라우저마다 10분) ---------- */
  function cacheGet(key, minutes) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || "null");
      if (v && Date.now() - v.t < minutes * 60000) return v.d;
    } catch (e) { /* 저장 공간을 못 쓰는 브라우저는 매번 새로 받음 */ }
    return null;
  }
  function cacheSet(key, data) {
    try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: data })); } catch (e) { /* 무시 */ }
  }

  function api(path, params) {
    params.key = cfg.apiKey;
    var q = Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    // 전체 페이지 주소를 함께 보내야 API 키의 웹사이트 제한(예: https://아이디.github.io/*)에 맞습니다.
    return fetch(API + path + "?" + q, { referrerPolicy: "no-referrer-when-downgrade" }).then(function (r) {
      return r.json().then(function (j) {
        if (!r.ok || j.error) throw new Error((j.error && j.error.message) || ("HTTP " + r.status));
        return j;
      });
    });
  }

  // 채널의 업로드 재생목록 ID (하루 동안 저장)
  function uploadsPlaylist() {
    if (/^UC[\w-]{22}$/.test(C.youtubeChannelId || "")) return Promise.resolve("UU" + C.youtubeChannelId.slice(2));
    var handle = String(C.youtubeHandle || "").replace(/^@/, "");
    var key = "yt-uploads-" + handle;
    var hit = cacheGet(key, 24 * 60);
    if (hit) return Promise.resolve(hit);
    return api("channels", { part: "contentDetails", forHandle: handle }).then(function (j) {
      var id = j.items && j.items[0] && j.items[0].contentDetails.relatedPlaylists.uploads;
      if (!id) throw new Error("채널을 찾을 수 없습니다: @" + handle);
      cacheSet(key, id);
      return id;
    });
  }

  // 최근 라이브 방송 목록 [{ id, title, start, live }]  (최신순, 예정된 방송은 제외)
  function recentLives() {
    if (!cfg.apiKey) return Promise.reject(new Error("no-key"));
    var key = "yt-lives-v2-" + String(C.youtubeChannelId || C.youtubeHandle || "");
    var hit = cacheGet(key, CACHE_MINUTES);
    if (hit) return Promise.resolve(hit);
    return uploadsPlaylist()
      .then(function (pl) { return api("playlistItems", { part: "contentDetails", playlistId: pl, maxResults: SCAN }); })
      .then(function (j) {
        var ids = (j.items || []).map(function (it) { return it.contentDetails.videoId; });
        if (!ids.length) return { items: [] };
        return api("videos", { part: "snippet,liveStreamingDetails", id: ids.join(",") });
      })
      .then(function (j) {
        var list = (j.items || [])
          .filter(function (v) {
            var l = v.liveStreamingDetails;
            return l && l.actualStartTime && v.snippet.liveBroadcastContent !== "upcoming";
          })
          .map(function (v) {
            return { id: v.id, title: v.snippet.title, start: v.liveStreamingDetails.actualStartTime, live: v.snippet.liveBroadcastContent === "live" };
          })
          .sort(function (a, b) { return a.start < b.start ? 1 : -1; });
        cacheSet(key, list);
        return list;
      });
  }

  /* ---------- 화면 그리기 ---------- */
  function renderHome(featured) {
    if (!homePlayer) return;
    var title = sermon.title || (featured && featured.title) || "";
    // 설교 정보: 제목·본문은 data/content.js 에서, 방송 날짜는 유튜브에서
    setText("home-sermon-date", featured && featured.start ? fmtDate(featured.start) + " 방송" : (sermon.date || ""));
    setText("home-sermon-title", title);
    var meta = [sermon.scripture, sermon.preacher].filter(Boolean);
    setText("home-sermon-meta", meta.join("  /  "));
    var badge = $("home-live-badge");
    if (badge) badge.hidden = !(featured && featured.live);

    if (featured && featured.id) {
      // 처음엔 사진만 보여 주고, 누르면 그 자리에서 재생 (첫 화면을 가볍게)
      homePlayer.innerHTML =
        '<button type="button" class="player-facade" aria-label="' + esc(title || "최근 설교") + ' 영상 재생">' +
          '<img src="https://i.ytimg.com/vi/' + encodeURIComponent(featured.id) + '/hqdefault.jpg" alt="" loading="lazy">' +
          '<span class="play" aria-hidden="true"><span><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span></span>' +
        "</button>";
      homePlayer.querySelector("button").addEventListener("click", function () {
        homePlayer.innerHTML = iframe(embedUrl(featured.id, true), title);
      });
    } else {
      homePlayer.innerHTML = iframe(liveListEmbed, "최근 주일예배 방송");
    }
  }

  function renderRecent(list, why) {
    if (!recentBox) return;
    if (!list) {
      recentBox.innerHTML =
        '<p class="recent-empty">지난 방송은 유튜브 채널에서 볼 수 있습니다.</p>' +
        '<a class="btn ghost" target="_blank" rel="noopener" href="' + esc(channelUrl) + '">유튜브 채널 열기</a>' +
        (/yt-debug/.test(location.search) ? '<p class="help">[확인용] ' + esc(why === "no-key" ? "js/config.js 에 apiKey 가 비어 있습니다." : why) + "</p>" : "");
      return;
    }
    if (!list.length) { recentBox.innerHTML = '<p class="recent-empty">아직 지난 방송이 없습니다.</p>'; return; }
    recentBox.innerHTML = '<ul class="plain recent-list">' + list.map(function (v) {
      return '<li><a href="' + esc(watchUrl(v.id)) + '" target="_blank" rel="noopener">' +
        '<span class="recent-thumb"><img src="https://i.ytimg.com/vi/' + encodeURIComponent(v.id) + '/mqdefault.jpg" alt="" loading="lazy">' +
          (v.live ? '<span class="live-badge">방송 중</span>' : "") + "</span>" +
        '<span class="recent-text"><span class="recent-title">' + esc(v.title) + '</span>' +
        '<span class="date">' + fmtDate(v.start) + "</span></span></a></li>";
    }).join("") + "</ul>";
  }

  function iframe(src, title) {
    return '<iframe src="' + esc(src) + '" title="' + esc(title || "유튜브 영상") + '" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" ' +
      'allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>';
  }
  function setText(id, t) { var el = $(id); if (el) el.textContent = t || ""; }

  /* ---------- 실행 ---------- */
  recentLives()
    .then(function (list) {
      // content.js 에 videoId 를 적어 두었으면 그 영상을 고정, 아니면 가장 최근 방송
      var featured = sermon.videoId
        ? (list.filter(function (v) { return v.id === sermon.videoId; })[0] || { id: sermon.videoId })
        : list[0] || null;
      renderHome(featured);
      renderRecent((INCLUDE_FEATURED ? list : list.filter(function (v) { return !featured || v.id !== featured.id; })).slice(0, RECENT_COUNT));
      if (sermonVideo) sermonVideo.src = featured ? embedUrl(featured.id) : liveListEmbed;
    })
    .catch(function (err) {
      if (err && err.message !== "no-key" && window.console) console.warn("[유튜브] 최근 방송을 불러오지 못했습니다:", err.message);
      var pinned = sermon.videoId ? { id: sermon.videoId } : null;
      renderHome(pinned);
      renderRecent(null, err && err.message);
      if (sermonVideo) sermonVideo.src = pinned ? embedUrl(pinned.id) : liveListEmbed;
    });
})();
