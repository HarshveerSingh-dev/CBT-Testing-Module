import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, doc, setDoc, getDocs, addDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Standard Firebase Configuration (Replace with your actual keys for deployment)
const firebaseConfig = {
    apiKey: "AIzaSyDYMdoLuQY3eCFpj2kP1B4j82D_qQQhaA4",
    authDomain: "xceelent-amar-academy.firebaseapp.com",
    projectId: "xceelent-amar-academy",
    storageBucket: "xceelent-amar-academy.firebasestorage.app",
    messagingSenderId: "537348873180",
    appId: "1:537348873180:web:c1ed3cd8230ccec211cd19",
    measurementId: "G-3KYLNJWPGW"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

export { auth, db, signInAnonymously, onAuthStateChanged, collection, doc, setDoc, getDocs, addDoc };