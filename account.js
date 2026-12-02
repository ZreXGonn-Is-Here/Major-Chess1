import { ref, get, set, update } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";
import { auth, db, registerAccount, loginAccount, logoutAccount, resetAccountPassword } from "./firebase-config.js";

const $ = id => document.getElementById(id);
let mode = "register";

function message(text, isError = false) {
  $("accountMessage").textContent = text;
  $("accountMessage").style.color = isError ? "#ff9d91" : "#f1dba0";
}
function setMode(next) {
  mode = next;
  $("registerForm").hidden = mode !== "register";
  $("loginForm").hidden = mode !== "login";
  $("formTitle").textContent = mode === "register" ? "Create Account" : "Welcome Back";
  $("switchPrompt").textContent = mode === "register" ? "Already have an account?" : "New to Major Chess?";
  $("switchMode").textContent = mode === "register" ? "Login" : "Create account";
  message("");
}
async function showProfile(user) {
  const snap = await get(ref(db, `users/${user.uid}`));
  const profile = snap.val() || {};
  $("accountForms").hidden = true;
  $("signedInPanel").hidden = false;
  $("accountSwitch").hidden = true;
  $("formTitle").textContent = "Your Account";
  $("profileName").textContent = profile.username || user.displayName || "Major Chess Player";
  $("profileEmail").textContent = user.email || "Guest account";
}

$("switchMode").addEventListener("click", () => setMode(mode === "register" ? "login" : "register"));

$("registerForm").addEventListener("submit", async event => {
  event.preventDefault();
  const username = $("registerName").value.trim().replace(/\s+/g, " ");
  const email = $("registerEmail").value.trim();
  const password = $("registerPassword").value;
  if (username.length < 3 || username.length > 18) return message("Player name must be 3–18 characters.", true);
  try {
    const credential = await registerAccount(email, password);
    await set(ref(db, `users/${credential.user.uid}`), {
      username,
      avatar: "avatar-01.png",
      createdAt: Date.now(),
      updatedAt: Date.now()
    });
    await showProfile(credential.user);
    message("Account created. Your profile is saved.");
  } catch (error) { message(error.message, true); }
});

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    const credential = await loginAccount($("loginEmail").value.trim(), $("loginPassword").value);
    await showProfile(credential.user);
    message("Login successful. Welcome back.");
  } catch (error) { message(error.message, true); }
});

$("resetPassword").addEventListener("click", async () => {
  const email = $("loginEmail").value.trim();
  if (!email) return message("Enter your email first.", true);
  try { await resetAccountPassword(email); message("Password reset email sent. Check your inbox."); }
  catch (error) { message(error.message, true); }
});

$("logoutButton").addEventListener("click", async () => {
  try { await logoutAccount(); location.reload(); }
  catch (error) { message(error.message, true); }
});

auth.authStateReady().then(() => {
  if (auth.currentUser && !auth.currentUser.isAnonymous) showProfile(auth.currentUser).catch(error => message(error.message, true));
  else setMode("register");
});
