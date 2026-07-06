import { auth, db } from "../firebase.js";
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  updateDoc
} from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";

const table = document.getElementById("ordersTable");
const count = document.getElementById("ordersCount");

function formatItems(order) {
  if (Array.isArray(order.items)) {
    return order.items.map((item) => `${item.name} x ${item.quantity}`).join(", ");
  }
  return order.dress ? `${order.dress} x ${order.quantity || 1}` : "-";
}

function formatTotal(order) {
  if (typeof order.totalAmount === "number") {
    return `Rs ${order.totalAmount.toLocaleString()}`;
  }
  return "-";
}

function rowTemplate(docId, order) {
  return `
    <tr>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">${order.orderId || docId}</td>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">${order.name || "-"}</td>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">${formatItems(order)}</td>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">${formatTotal(order)}</td>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">${order.paymentMethod || "-"} / ${order.paymentStatus || "Pending"}</td>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">${order.orderStatus || "Pending"}</td>
      <td style="padding: 10px; border-bottom: 1px solid var(--line);">
        <button class="btn ghost" type="button" data-action="approve" data-id="${docId}">Approve Payment</button>
        <button class="btn ghost" type="button" data-action="reject" data-id="${docId}">Reject Payment</button>
        <button class="btn ghost" type="button" data-action="ship" data-id="${docId}">Mark as Shipped</button>
        <button class="btn primary" type="button" data-action="deliver" data-id="${docId}">Mark as Delivered</button>
      </td>
    </tr>
  `;
}

function loadOrders() {
  const ordersQuery = query(collection(db, "orders"), orderBy("createdAt", "desc"));
  onSnapshot(ordersQuery, (snapshot) => {
    count.textContent = `${snapshot.size} order${snapshot.size === 1 ? "" : "s"}`;
    table.innerHTML = snapshot.docs.map((item) => rowTemplate(item.id, item.data())).join("");
  });
}

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action][data-id]");
  if (!button) return;

  const updates = {
    approve: { paymentStatus: "Approved" },
    reject: { paymentStatus: "Rejected" },
    ship: { orderStatus: "Shipped" },
    deliver: { orderStatus: "Delivered" }
  };

  await updateDoc(doc(db, "orders", button.dataset.id), updates[button.dataset.action]);
});

document.getElementById("logoutButton")?.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "./login.html";
});

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "./login.html";
    return;
  }
  loadOrders();
});
