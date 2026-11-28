// Окно «Набор курсов»: пока не нажата «Купить», сайтом пользоваться нельзя.
// Окно видят только вошедшие в личный кабинет пользователи, которые ещё не покупали набор.
// Без аккаунта и у администратора окно не появляется.
(function () {
  var modal = document.getElementById('buy-modal');
  var buyBtn = document.getElementById('buy-btn');
  if (!modal || !buyBtn) return;

  var page = document.querySelectorAll('.site-header, main, .site-footer');

  function setBlocked(blocked) {
    modal.hidden = !blocked;
    document.body.classList.toggle('modal-open', blocked);
    page.forEach(function (el) {
      if (blocked) el.setAttribute('inert', '');
      else el.removeAttribute('inert');
    });
  }

  buyBtn.addEventListener('click', function () {
    Store.markPurchased();
    setBlocked(false);
  });

  var login = Store.currentLogin();
  if (!login || Store.isAdmin(login) || Store.hasPurchased()) {
    setBlocked(false);
  } else {
    setBlocked(true);
    buyBtn.focus();
  }
})();
