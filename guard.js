// Защита страниц: без входа в личный кабинет занятия недоступны.
// Подключается в <head> после store.js, поэтому перенаправление происходит до показа страницы.
(function () {
  if (Store.currentLogin()) return;
  var page = location.pathname.split('/').pop() + location.search;
  location.replace('account.html?next=' + encodeURIComponent(page));
})();
