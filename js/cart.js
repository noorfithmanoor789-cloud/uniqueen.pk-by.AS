const CART_KEY = "uq-cart";

function readCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart));
  updateCartCount();
}

function cartTotal(cart) {
  return cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
}

function formatPrice(value) {
  return Number(value || 0) ? `Rs ${Number(value).toLocaleString()}` : "Price on request";
}

function updateCartCount() {
  const count = readCart().reduce((total, item) => total + Number(item.quantity || 0), 0);
  document.querySelectorAll("[data-cart-count]").forEach((item) => {
    item.textContent = count ? `Cart (${count})` : "Cart";
  });
}

function initTheme() {
  const saved = localStorage.getItem("uq-theme") || "light";
  document.documentElement.dataset.theme = saved;
  document.body.dataset.theme = saved;
  document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
    button.textContent = saved === "dark" ? "Sun" : "Moon";
    button.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      document.body.dataset.theme = next;
      localStorage.setItem("uq-theme", next);
      document.querySelectorAll("[data-theme-toggle]").forEach((item) => {
        item.textContent = next === "dark" ? "Sun" : "Moon";
      });
    });
  });
}

function initNav() {
  const page = document.body.dataset.page;
  document.querySelectorAll(`[data-active="${page}"]`).forEach((link) => link.classList.add("active"));
  const toggle = document.querySelector("[data-nav-toggle]");
  const nav = document.querySelector("[data-nav]");
  toggle?.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  const header = document.querySelector("[data-header]");
  const syncHeader = () => header?.classList.toggle("scrolled", scrollY > 12);
  syncHeader();
  addEventListener("scroll", syncHeader, { passive: true });
}

function renderCart() {
  const container = document.getElementById("cartItems");
  const total = document.getElementById("cartTotal");
  const checkoutButton = document.getElementById("checkoutButton");
  if (!container || !total || !checkoutButton) return;

  const cart = readCart();
  if (!cart.length) {
    container.innerHTML = `<p class="message-box">Your cart is empty.</p>`;
    total.textContent = "Total: Rs 0";
    checkoutButton.disabled = true;
    return;
  }

  container.innerHTML = cart
    .map(
      (item, index) => `
        <article class="contact-card" style="margin-bottom: 12px;">
          <h3>${item.name}</h3>
          <p>${formatPrice(item.price)}</p>
          <input type="number" min="1" value="${item.quantity}" data-update-quantity="${index}" aria-label="Quantity for ${item.name}" />
          <button class="btn ghost" type="button" data-remove-cart="${index}">Remove</button>
        </article>
      `
    )
    .join("");
  total.textContent = `Total: Rs ${cartTotal(cart).toLocaleString()}`;
  checkoutButton.disabled = false;
}

document.addEventListener("click", (event) => {
  const remove = event.target.closest("[data-remove-cart]");
  if (remove) {
    const cart = readCart();
    cart.splice(Number(remove.dataset.removeCart), 1);
    saveCart(cart);
    renderCart();
  }

  if (event.target.closest("#checkoutButton")) {
    if (!readCart().length) {
      alert("Cart is empty.");
      return;
    }
    window.location.href = "./checkout.html";
  }
});

document.addEventListener("change", (event) => {
  const quantity = event.target.closest("[data-update-quantity]");
  if (!quantity) return;
  const cart = readCart();
  const index = Number(quantity.dataset.updateQuantity);
  cart[index].quantity = Math.max(1, Number(quantity.value || 1));
  saveCart(cart);
  renderCart();
});

initTheme();
initNav();
updateCartCount();
renderCart();
