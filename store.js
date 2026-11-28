// «База данных» личного кабинета. Работает без сервера: данные хранятся в браузере (localStorage).
// Кнопки в кабинете позволяют скачать их как users.txt и загрузить обратно.
var Store = (function () {
  var DB_KEY = 'school_db';
  var CUR_KEY = 'school_current';
  var LOGIN_RE = /^[A-Za-z0-9_]{3,20}$/;
  var VIDEO_RE = /^[0-9]{1,4}$/;

  // Ключи с префиксами, чтобы логин вроде "__proto__" не ломал объект
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(DB_KEY));
      if (d && d.users && d.watch) return d;
    } catch (e) {}
    return { users: {}, watch: {} };
  }
  function save(db) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch (e) {
      throw new Error('Не удалось сохранить данные: браузер запрещает хранилище');
    }
  }

  function toHex(bytes) {
    return Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function randomHex(n) {
    var a = new Uint8Array(n);
    crypto.getRandomValues(a);
    return toHex(a);
  }
  function hashPassword(password, salt) {
    if (!window.crypto || !crypto.subtle) {
      return Promise.reject(new Error('Этот браузер не поддерживает шифрование паролей'));
    }
    var data = new TextEncoder().encode(salt + ':' + password);
    return crypto.subtle.digest('SHA-256', data).then(function (buf) { return toHex(new Uint8Array(buf)); });
  }

  function currentLogin() {
    try {
      var login = localStorage.getItem(CUR_KEY);
      return login && load().users['u:' + login.toLowerCase()] ? login : null;
    } catch (e) { return null; }
  }
  function setCurrent(login) {
    try { localStorage.setItem(CUR_KEY, login); } catch (e) {}
  }

  function register(login, password) {
    if (!LOGIN_RE.test(login)) return Promise.reject(new Error('Логин: 3–20 символов, латинские буквы, цифры и _'));
    if (password.length < 6 || password.length > 100) return Promise.reject(new Error('Пароль: от 6 до 100 символов'));
    var db = load();
    var key = 'u:' + login.toLowerCase();
    if (db.users[key]) return Promise.reject(new Error('Такой логин уже занят'));
    var salt = randomHex(16);
    return hashPassword(password, salt).then(function (hash) {
      db.users[key] = { login: login, salt: salt, hash: hash };
      save(db);
      setCurrent(login);
      return login;
    });
  }

  function login(loginName, password) {
    var user = load().users['u:' + String(loginName).toLowerCase()];
    var bad = new Error('Неверный логин или пароль');
    if (!user) return Promise.reject(bad);
    return hashPassword(password, user.salt).then(function (hash) {
      if (hash !== user.hash) throw bad;
      setCurrent(user.login);
      return user.login;
    });
  }

  // Товары: набор курсов (окно на главной) и доп. занятия (окно на странице доп. занятий)
  var PRODUCTS = {
    main:  { flag: 'purchased',      at: 'purchasedAt',      price: 3000, name: 'Набор курсов' },
    extra: { flag: 'extraPurchased', at: 'extraPurchasedAt', price: 1000, name: 'Доп. занятия' }
  };
  function product(id) { return PRODUCTS[id] || PRODUCTS.main; }

  // Покупка запоминается в аккаунте, окно «Купить» этого товара больше не появляется
  function hasPurchased(id) {
    var login = currentLogin();
    if (!login) return false;
    var user = load().users['u:' + login.toLowerCase()];
    return !!(user && user[product(id).flag]);
  }
  function markPurchased(id) {
    var login = currentLogin();
    if (!login) return false;
    var p = product(id);
    var db = load();
    var user = db.users['u:' + login.toLowerCase()];
    if (!user[p.flag]) {
      user[p.flag] = true;
      user[p.at] = new Date().toISOString();
    }
    try { save(db); } catch (e) { return false; }
    return true;
  }

  // ----- Администратор и статистика -----
  var ADMIN_LOGIN = 'booka';
  var PRICE = PRODUCTS.main.price; // цена набора курсов, как в окне «Набор курсов по 3.000»

  function isAdmin(login) {
    return String(login || '').toLowerCase() === ADMIN_LOGIN;
  }

  // Продажи и просмотры видео всех обычных пользователей (администратор в статистику не входит)
  function stats() {
    var db = load();
    var users = [], byLogin = {};
    Object.keys(db.users).forEach(function (k) {
      var u = db.users[k];
      if (isAdmin(u.login)) return;
      var row = { login: u.login, purchased: !!u.purchased, extraPurchased: !!u.extraPurchased, watched: 0, completed: 0, last: '' };
      users.push(row);
      byLogin['u:' + u.login.toLowerCase()] = row;
    });

    var videos = {}, totalViews = 0, totalCompleted = 0;
    Object.keys(db.watch).forEach(function (k) {
      var parts = k.split(':'); // w:<логин>:<видео>
      var row = byLogin['u:' + parts[1]];
      if (!row) return;
      var w = db.watch[k];
      var done = w.duration > 0 && w.position >= w.duration - 5;
      var v = videos[parts[2]] || (videos[parts[2]] = { video: parts[2], viewers: 0, completed: 0, percentSum: 0 });
      v.viewers++;
      v.percentSum += w.duration > 0 ? Math.min(100, w.position / w.duration * 100) : 0;
      if (done) { v.completed++; row.completed++; totalCompleted++; }
      row.watched++;
      totalViews++;
      if (w.updated > row.last) row.last = w.updated;
    });

    var videoList = Object.keys(videos).map(function (id) {
      var v = videos[id];
      return { video: id, viewers: v.viewers, completed: v.completed, avgPercent: Math.round(v.percentSum / v.viewers) };
    }).sort(function (a, b) { function k(v) { v = String(v); return v.indexOf('extra-') === 0 ? 10000 + Number(v.slice(6)) : Number(v); } return k(a.video) - k(b.video); });
    users.sort(function (a, b) { return a.login.toLowerCase() < b.login.toLowerCase() ? -1 : 1; });

    // Заказы: одна покупка товара = один заказ на сумму его цены
    var orders = [], buyers = 0;
    Object.keys(db.users).forEach(function (k) {
      var u = db.users[k];
      if (isAdmin(u.login)) return;
      var bought = false;
      Object.keys(PRODUCTS).forEach(function (id) {
        var p = PRODUCTS[id];
        if (!u[p.flag]) return;
        bought = true;
        orders.push({ login: u.login, date: u[p.at] || '', amount: p.price, product: p.name });
      });
      if (bought) buyers++;
    });
    orders.sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }); // новые сверху

    function dayKey(d) {
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
    var now = new Date();
    var daily = [], dailyIndex = {};
    for (var i = 13; i >= 0; i--) {
      var day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      var slotRow = { day: dayKey(day), label: ('0' + day.getDate()).slice(-2) + '.' + ('0' + (day.getMonth() + 1)).slice(-2), orders: 0, revenue: 0 };
      daily.push(slotRow);
      dailyIndex[slotRow.day] = slotRow;
    }
    var dayMs = 24 * 3600 * 1000;
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    var revToday = 0, rev7 = 0, rev30 = 0;
    orders.forEach(function (o) {
      if (!o.date) return;
      var d = new Date(o.date);
      var slot = dailyIndex[dayKey(d)];
      if (slot) { slot.orders++; slot.revenue += o.amount; }
      var age = today - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      if (age <= 0) revToday += o.amount;       // сегодня
      if (age < 7 * dayMs) rev7 += o.amount;    // последние 7 дней, включая сегодня
      if (age < 30 * dayMs) rev30 += o.amount;  // последние 30 дней
    });

    var revenue = orders.reduce(function (sum, o) { return sum + o.amount; }, 0);
    return {
      users: users, videos: videoList, orders: orders, daily: daily,
      totals: {
        users: users.length, buyers: buyers, orders: orders.length,
        revenue: revenue, avgCheck: orders.length ? Math.round(revenue / orders.length) : 0,
        conversion: users.length ? Math.round(buyers / users.length * 100) : 0,
        revenueToday: revToday, revenue7: rev7, revenue30: rev30,
        views: totalViews, completed: totalCompleted
      }
    };
  }

  function logout() {
    try { localStorage.removeItem(CUR_KEY); } catch (e) {}
  }

  function saveProgress(video, position, duration) {
    var login = currentLogin();
    if (!login || !VIDEO_RE.test(String(video))) return false;
    if (!isFinite(position) || !isFinite(duration) || position < 0 || duration < 0) return false;
    var db = load();
    db.watch['w:' + login.toLowerCase() + ':' + video] = {
      position: position, duration: duration, updated: new Date().toISOString()
    };
    try { save(db); } catch (e) { return false; }
    return true;
  }

  function getProgress(video) {
    var login = currentLogin();
    if (!login) return { position: 0, duration: 0 };
    return load().watch['w:' + login.toLowerCase() + ':' + video] || { position: 0, duration: 0 };
  }

  function history() {
    var login = currentLogin();
    if (!login) return [];
    var prefix = 'w:' + login.toLowerCase() + ':';
    var db = load();
    return Object.keys(db.watch).filter(function (k) { return k.indexOf(prefix) === 0; }).map(function (k) {
      var w = db.watch[k];
      return { video: k.slice(prefix.length), position: w.position, duration: w.duration, updated: w.updated };
    }).sort(function (a, b) { return a.updated < b.updated ? 1 : -1; });
  }

  // ----- users.txt: поля через табуляцию -----
  function exportTxt() {
    var db = load();
    var lines = [
      '# База данных сайта «Школа писателей»',
      '# USER<TAB>логин<TAB>соль<TAB>хеш_пароля',
      '# BOUGHT<TAB>логин<TAB>дата_покупки  (набор курсов куплен)',
      '# BOUGHT_EXTRA<TAB>логин<TAB>дата_покупки  (доп. занятия куплены)',
      '# WATCH<TAB>логин<TAB>id_видео<TAB>секунда<TAB>длительность<TAB>обновлено'
    ];
    Object.keys(db.users).forEach(function (k) {
      var u = db.users[k];
      lines.push(['USER', u.login, u.salt, u.hash].join('\t'));
      if (u.purchased) lines.push(['BOUGHT', u.login, u.purchasedAt || ''].join('\t'));
      if (u.extraPurchased) lines.push(['BOUGHT_EXTRA', u.login, u.extraPurchasedAt || ''].join('\t'));
    });
    Object.keys(db.watch).forEach(function (k) {
      var parts = k.split(':'); // w:<логин>:<видео>
      var w = db.watch[k];
      lines.push(['WATCH', parts[1], parts[2], w.position.toFixed(1), w.duration.toFixed(1), w.updated].join('\t'));
    });
    return lines.join('\n') + '\n';
  }

  function importTxt(text) {
    var db = load();
    var users = 0, watches = 0, bought = [];
    text.split(/\r?\n/).forEach(function (line) {
      var p = line.split('\t');
      if (p[0] === 'USER' && p.length === 4 && LOGIN_RE.test(p[1]) && /^[0-9a-f]+$/.test(p[2]) && /^[0-9a-f]+$/.test(p[3])) {
        db.users['u:' + p[1].toLowerCase()] = { login: p[1], salt: p[2], hash: p[3] };
        users++;
      } else if ((p[0] === 'BOUGHT' || p[0] === 'BOUGHT_EXTRA') && (p.length === 2 || p.length === 3) && LOGIN_RE.test(p[1])) {
        // применяется после того, как все USER-строки загружены (см. ниже)
        bought.push({ product: p[0] === 'BOUGHT' ? PRODUCTS.main : PRODUCTS.extra, login: p[1].toLowerCase(), at: p[2] && !isNaN(Date.parse(p[2])) ? p[2] : '' });
      } else if (p[0] === 'WATCH' && p.length === 6 && LOGIN_RE.test(p[1]) && VIDEO_RE.test(p[2])) {
        var pos = parseFloat(p[3]), dur = parseFloat(p[4]);
        if (isFinite(pos) && isFinite(dur) && pos >= 0 && dur >= 0 && !isNaN(Date.parse(p[5]))) {
          db.watch['w:' + p[1].toLowerCase() + ':' + p[2]] = { position: pos, duration: dur, updated: p[5] };
          watches++;
        }
      }
    });
    bought.forEach(function (b) {
      var u = db.users['u:' + b.login];
      if (!u) return;
      u[b.product.flag] = true;
      if (b.at) u[b.product.at] = b.at;
    });
    save(db);
    return { users: users, watches: watches };
  }

  return {
    register: register, login: login, logout: logout, currentLogin: currentLogin,
    hasPurchased: hasPurchased, markPurchased: markPurchased,
    isAdmin: isAdmin, stats: stats, PRICE: PRICE,
    saveProgress: saveProgress, getProgress: getProgress, history: history,
    exportTxt: exportTxt, importTxt: importTxt
  };
})();
