import { initializeApp } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.15.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyD52viu5IYCJn541jlG5MJaxFl3av12hso",
  authDomain: "boutique-website-21cb0.firebaseapp.com",
  projectId: "boutique-website-21cb0",
  storageBucket: "boutique-website-21cb0.appspot.com",
  messagingSenderId: "436917670741",
  appId: "1:436917670741:web:bb135c5c7d967e950155dc"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
