// Личный кабинет: вход, регистрация и история просмотра (данные хранит store.js)
(function () {
  function lessonName(v) {
    v = String(v);
    return v.indexOf('extra-') === 0 ? 'Доп. занятие ' + v.slice(6) : 'Занятие ' + v;
  }
  var authBox = document.getElementById('auth-box');
  var profileBox = document.getElementById('profile-box');
  var loading = document.getElementById('loading');
  var form = document.getElementById('auth-form');
  var errorEl = document.getElementById('auth-error');
  var submitBtn = document.getElementById('auth-submit');
  var passwordInput = form.elements.password;
  var mode = 'login';

  function formatTime(sec) {
    sec = Math.floor(sec);
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function formatDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  }

  function setMode(newMode) {
    mode = newMode;
    errorEl.textContent = '';
    document.querySelectorAll('.auth-tab').forEach(function (b) {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    submitBtn.textContent = mode === 'login' ? 'Войти' : 'Зарегистрироваться';
    passwordInput.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  }

  // Если сюда перенаправила защита страниц занятий: после входа вернём пользователя обратно
  var nextParam = new URLSearchParams(location.search).get('next') || '';
  var nextPage = /^(lessons\.html|video\.html\?id=[0-9]{1,4})$/.test(nextParam) ? nextParam : '';
  if (nextPage) document.getElementById('auth-note').hidden = false;

  document.querySelectorAll('.auth-tab').forEach(function (b) {
    b.addEventListener('click', function () { setMode(b.dataset.mode); });
  });

  function cell(tr, text) {
    var td = document.createElement('td');
    td.textContent = text;
    tr.appendChild(td);
  }

  // Кабинет администратора: статистика продаж и просмотров
  function renderAdmin() {
    var s = Store.stats();
    var t = s.totals;

    function money(n) { return n.toLocaleString('ru-RU') + ' ₽'; }

    function fillCards(id, items) {
      var cards = document.getElementById(id);
      cards.textContent = '';
      items.forEach(function (c) {
        var box = document.createElement('div');
        box.className = 'stat-card';
        var num = document.createElement('div');
        num.className = 'stat-value';
        num.textContent = c[1];
        var label = document.createElement('div');
        label.className = 'stat-label';
        label.textContent = c[0];
        box.appendChild(num);
        box.appendChild(label);
        cards.appendChild(box);
      });
    }

    fillCards('stat-cards-sales', [
      ['Заказов', t.orders],
      ['Выручка всего', money(t.revenue)],
      ['Выручка сегодня', money(t.revenueToday)],
      ['За 7 дней', money(t.revenue7)],
      ['За 30 дней', money(t.revenue30)],
      ['Средний чек', money(t.avgCheck)],
      ['Конверсия в покупку', t.conversion + '%']
    ]);
    fillCards('stat-cards-views', [
      ['Пользователей', t.users],
      ['Начато просмотров', t.views],
      ['Досмотрено до конца', t.completed]
    ]);

    // Выручка по дням: столбики
    var chart = document.getElementById('revenue-chart');
    chart.textContent = '';
    var maxRev = Math.max.apply(null, s.daily.map(function (d) { return d.revenue; }));
    s.daily.forEach(function (d) {
      var row = document.createElement('div');
      row.className = 'bar-row';
      var label = document.createElement('span');
      label.className = 'bar-label';
      label.textContent = d.label;
      var track = document.createElement('div');
      track.className = 'bar-track';
      var fill = document.createElement('div');
      fill.className = 'bar-fill';
      fill.style.width = (maxRev ? Math.round(d.revenue / maxRev * 100) : 0) + '%';
      track.appendChild(fill);
      var value = document.createElement('span');
      value.className = 'bar-value';
      value.textContent = d.orders ? money(d.revenue) + ' · заказов: ' + d.orders : '—';
      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(value);
      chart.appendChild(row);
    });

    // Список заказов
    var oBody = document.querySelector('#order-table tbody');
    oBody.textContent = '';
    document.getElementById('order-empty').hidden = s.orders.length > 0;
    document.getElementById('order-table').hidden = s.orders.length === 0;
    s.orders.forEach(function (o, i) {
      var tr = document.createElement('tr');
      cell(tr, s.orders.length - i);
      cell(tr, o.date ? formatDate(o.date) : 'дата не сохранена');
      cell(tr, o.login);
      cell(tr, money(o.amount));
      oBody.appendChild(tr);
    });

    var vBody = document.querySelector('#video-table tbody');
    vBody.textContent = '';
    document.getElementById('video-empty').hidden = s.videos.length > 0;
    document.getElementById('video-table').hidden = s.videos.length === 0;
    s.videos.forEach(function (v) {
      var tr = document.createElement('tr');
      cell(tr, lessonName(v.video));
      cell(tr, v.viewers);
      cell(tr, v.completed);
      cell(tr, v.avgPercent + '%');
      vBody.appendChild(tr);
    });

    var uBody = document.querySelector('#user-table tbody');
    uBody.textContent = '';
    document.getElementById('user-empty').hidden = s.users.length > 0;
    document.getElementById('user-table').hidden = s.users.length === 0;
    s.users.forEach(function (u) {
      var tr = document.createElement('tr');
      cell(tr, u.login);
      var bought = [];
      if (u.purchased) bought.push('Набор курсов');
      if (u.extraPurchased) bought.push('Доп. занятия');
      cell(tr, bought.length ? bought.join(', ') : '—');
      cell(tr, u.watched);
      cell(tr, u.completed);
      cell(tr, u.last ? formatDate(u.last) : '—');
      uBody.appendChild(tr);
    });
  }

  function showAuth() {
    loading.hidden = true;
    profileBox.hidden = true;
    authBox.hidden = false;
  }

  function showProfile(login, history) {
    loading.hidden = true;
    authBox.hidden = true;
    profileBox.hidden = false;
    document.getElementById('profile-login').textContent = login;

    var admin = Store.isAdmin(login);
    document.getElementById('profile-role').textContent = admin ? ' (администратор)' : '';
    document.getElementById('user-view').hidden = admin;
    document.getElementById('admin-view').hidden = !admin;
    if (admin) { renderAdmin(); return; }

    var list = document.getElementById('history-list');
    var empty = document.getElementById('history-empty');
    list.textContent = '';
    empty.hidden = history.length > 0;

    history.forEach(function (h) {
      var finished = h.duration > 0 && h.position >= h.duration - 5;
      var percent = h.duration > 0 ? Math.min(100, Math.round(h.position / h.duration * 100)) : 0;

      var li = document.createElement('li');
      li.className = 'history-item';

      var link = document.createElement('a');
      link.href = 'video.html?id=' + encodeURIComponent(h.video);
      link.textContent = lessonName(h.video);
      li.appendChild(link);

      var info = document.createElement('span');
      info.className = 'history-info';
      info.textContent = finished
        ? 'Просмотрено полностью'
        : 'Остановились на ' + formatTime(h.position) + (h.duration ? ' из ' + formatTime(h.duration) : '');
      li.appendChild(info);

      var bar = document.createElement('div');
      bar.className = 'progress';
      var fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = (finished ? 100 : percent) + '%';
      bar.appendChild(fill);
      li.appendChild(bar);

      var date = document.createElement('span');
      date.className = 'history-date';
      date.textContent = formatDate(h.updated);
      li.appendChild(date);

      list.appendChild(li);
    });
  }

  function refresh() {
    var login = Store.currentLogin();
    if (login) showProfile(login, Store.history());
    else showAuth();
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    errorEl.textContent = '';
    submitBtn.disabled = true;
    var action = mode === 'login' ? Store.login : Store.register;
    action(form.elements.login.value.trim(), form.elements.password.value).then(function () {
      form.reset();
      if (nextPage) { location.href = nextPage; return; }
      refresh();
    }).catch(function (err) {
      errorEl.textContent = err.message || 'Ошибка';
    }).then(function () {
      submitBtn.disabled = false;
    });
  });

  document.getElementById('logout-btn').addEventListener('click', function () {
    Store.logout();
    refresh();
  });

  // Скачать / загрузить users.txt
  var fileMsg = document.getElementById('file-msg');
  document.getElementById('export-btn').addEventListener('click', function () {
    var blob = new Blob([Store.exportTxt()], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'users.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    fileMsg.textContent = 'Файл users.txt скачан.';
  });

  var importInput = document.getElementById('import-input');
  document.getElementById('import-btn').addEventListener('click', function () { importInput.click(); });
  importInput.addEventListener('change', function () {
    var file = importInput.files[0];
    if (!file) return;
    file.text().then(function (text) {
      var r = Store.importTxt(text);
      fileMsg.textContent = 'Загружено: пользователей — ' + r.users + ', записей просмотра — ' + r.watches + '.';
      refresh();
    }).catch(function (err) {
      fileMsg.textContent = 'Не удалось загрузить файл: ' + err.message;
    });
    importInput.value = '';
  });

  refresh();
})();
