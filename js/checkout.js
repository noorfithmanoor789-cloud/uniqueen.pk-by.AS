import { db } from "../firebase.js";
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";

const CART_KEY = "uq-cart";

function readCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY)) || [];
  } catch {
    return [];
  }
}

function cartTotal(cart) {
  return cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0);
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

function renderSummary() {
  const cart = readCart();
  const total = cartTotal(cart);
  document.getElementById("checkoutTotal").textContent = `Total: Rs ${total.toLocaleString()}`;
  document.getElementById("checkoutItems").textContent = cart.length
    ? cart.map((item) => `${item.name} x ${item.quantity}`).join(", ")
    : "Your cart is empty.";
}

document.getElementById("paymentMethod")?.addEventListener("change", (event) => {
  const transaction = document.getElementById("transactionId");
  transaction.required = event.target.value !== "Cash on Delivery";
});

document.getElementById("checkoutForm")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const cart = readCart();
  if (!cart.length) {
    alert("Cart is empty.");
    return;
  }

  const paymentMethod = document.getElementById("paymentMethod").value;
  const transactionId = document.getElementById("transactionId").value.trim();
  if (paymentMethod !== "Cash on Delivery" && !transactionId) {
    alert("Transaction ID is required for online payment.");
    return;
  }

  const orderData = {
    orderId: `ORD-${Date.now()}`,
    name: document.getElementById("name").value.trim(),
    phone: document.getElementById("phone").value.trim(),
    address: document.getElementById("address").value.trim(),
    city: document.getElementById("city").value.trim(),
    items: cart,
    totalAmount: cartTotal(cart),
    paymentMethod,
    transactionId,
    paymentStatus: "Pending",
    orderStatus: "Pending",
    createdAt: new Date().toISOString()
  };

  try {
    await addDoc(collection(db, "orders"), orderData);
    localStorage.removeItem(CART_KEY);
    window.location.href = "./success.html";
  } catch (error) {
    console.error("Error placing order:", error);
    alert("Error placing order. Please try again.");
  }
});

initTheme();
initNav();
updateCartCount();
renderSummary();
