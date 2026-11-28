// Плеер: запоминает, на каком месте остановился, и продолжает с него
(function () {
  var id = new URLSearchParams(location.search).get('id') || '';
  var player = document.getElementById('player');
  var statusEl = document.getElementById('video-status');
  var missing = document.getElementById('video-missing');
  var title = document.getElementById('video-title');

  if (!/^(extra-)?[0-9]{1,4}$/.test(id)) {
    title.textContent = 'Занятие не найдено';
    player.hidden = true;
    return;
  }

  var isExtra = id.indexOf('extra-') === 0;
  var num = isExtra ? id.slice(6) : id;
  var name = (isExtra ? 'Дополнительное занятие ' : 'Занятие ') + num;
  title.textContent = name;
  document.title = name + ' — Школа писателей';
  player.src = isExtra ? 'videos/extra-' + num + '.mp4' : 'videos/lesson-' + id + '.mp4';

  var loggedIn = !!Store.currentLogin();
  var resumeAt = loggedIn ? Store.getProgress(id).position : 0;
  var lastSent = -1;

  function formatTime(sec) {
    sec = Math.floor(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  if (loggedIn) {
    statusEl.textContent = 'Место просмотра сохраняется автоматически.';
  } else {
    statusEl.innerHTML = 'Чтобы сохранять место просмотра, <a href="account.html">войдите в личный кабинет</a>.';
  }

  function save(force) {
    if (!loggedIn || !player.duration || isNaN(player.duration)) return;
    var pos = Math.floor(player.currentTime);
    if (!force && pos === lastSent) return;
    lastSent = pos;
    Store.saveProgress(id, player.currentTime, player.duration);
  }

  function applyResume() {
    // Не возвращаем в самый конец: если досмотрено, начинаем сначала
    if (loggedIn && player.duration && resumeAt > 1 && resumeAt < player.duration - 5) {
      player.currentTime = resumeAt;
      statusEl.textContent = 'Продолжаем с ' + formatTime(resumeAt) + '. Место просмотра сохраняется автоматически.';
      resumeAt = 0;
    }
  }

  player.addEventListener('loadedmetadata', applyResume);
  player.addEventListener('play', function () { save(true); });
  player.addEventListener('pause', function () { save(true); });
  player.addEventListener('ended', function () { save(true); });
  player.addEventListener('timeupdate', function () {
    if (!player.paused && Math.floor(player.currentTime) % 5 === 0) save(false);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') save(true);
  });
  window.addEventListener('pagehide', function () { save(true); });

  player.addEventListener('error', function () {
    player.hidden = true;
    missing.hidden = false;
  });
})();
