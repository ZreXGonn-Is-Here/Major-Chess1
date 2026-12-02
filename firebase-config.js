import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getAuth,
  signInAnonymously,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

const firebaseConfig = {
  apiKey: "AIzaSyAQqjBSZQ6yA3Vfoz151ioX5jMcXHo6QRc",
  authDomain: "catur-game-a4e48.firebaseapp.com",
  databaseURL: "https://catur-game-a4e48-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "catur-game-a4e48",
  storageBucket: "catur-game-a4e48.firebasestorage.app",
  messagingSenderId: "748901261195",
  appId: "1:748901261195:web:480f13d03857770e3f198e"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getDatabase(app);
export const guestLogin = () => signInAnonymously(auth);
export const registerAccount = (email, password) => createUserWithEmailAndPassword(auth, email, password);
export const loginAccount = (email, password) => signInWithEmailAndPassword(auth, email, password);
export const logoutAccount = () => signOut(auth);
export const resetAccountPassword = email => sendPasswordResetEmail(auth, email);
