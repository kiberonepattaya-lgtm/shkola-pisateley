// Окно «Купить» (набор курсов на главной, доп. занятия на их странице): пока не нажата «Купить», страницей пользоваться нельзя.
// Какой товар покупается, задаёт атрибут data-product у окна (по умолчанию — набор курсов).
// Окно видят только вошедшие в личный кабинет пользователи, которые ещё не купили этот товар.
// Без аккаунта и у администратора окно не появляется.
(function () {
  var modal = document.getElementById('buy-modal');
  var buyBtn = document.getElementById('buy-btn');
  if (!modal || !buyBtn) return;

  var productId = modal.dataset.product || 'main';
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
    Store.markPurchased(productId);
    setBlocked(false);
  });

  var login = Store.currentLogin();
  if (!login || Store.isAdmin(login) || Store.hasPurchased(productId)) {
    setBlocked(false);
  } else {
    setBlocked(true);
    buyBtn.focus();
  }
})();
