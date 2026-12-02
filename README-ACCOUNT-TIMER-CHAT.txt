MAJOR CHESS — ACCOUNT, TIMER & LIVE CHAT UPDATE

NEW FEATURES
- Custom chess clock: 1–30 minutes per player.
- Offline Duel: local alternating clocks; timeout ends the match.
- Online Duel: both clocks are stored in Realtime Database and synchronized between players.
- Online room chat: messages are stored under rooms/{roomCode}/chat and streamed to both players.
- Permanent player account: Firebase Authentication email/password.
- Player profile: username and avatar stored under users/{uid}.
- Guest play remains available for Online Duel.

IMPORTANT FIREBASE SETUP (REQUIRED ONCE)
1. Open Firebase Console for project catur-game-a4e48.
2. Go to Authentication > Sign-in method.
3. Enable Email/Password and save.
4. Go to Realtime Database > Rules.
5. Replace the rules with the contents of database.rules.json in this project and publish.

The rules allow each signed-in user to read/write only their own users/{uid} profile.
Room data remains accessible to authenticated players because Online Duel uses authenticated room membership and live room updates.

ACCOUNT USE
- Open account.html from the Major Chess lobby or Online Duel screen.
- Create an account with player name, email, and password (minimum 6 characters).
- Login later with the same email/password, including on another device.
- Passwords are handled by Firebase Authentication and are NOT written to Realtime Database.
- If the user is not signed in, Online Duel continues to use Firebase anonymous guest authentication.

TIMER
- The room creator chooses the time control before creating a room.
- The joining player uses the creator's time control; their local selection is ignored.
- Clock begins when the second player joins.
- Only the active side's clock counts down. A player who runs out of time loses.
- Offline Duel uses the same 1–30 minute range locally on one device.

CHAT
- Messages are limited to 300 characters in the interface.
- The interface renders message text as text (not HTML).
- The latest 50 messages are shown in the room chat panel.

FILES ADDED
- account.html
- account.css
- account.js
- README-ACCOUNT-TIMER-CHAT.txt

FILES UPDATED
- firebase-config.js
- database.rules.json
- index.html
- online.html / online.css / online.js
- offline.html / offline.css / offline.js

Firebase project config was retained from the supplied project. This update has passed JavaScript syntax and static HTML-ID checks; it has not been tested against a live Firebase deployment or two real devices.

TUTORIAL VIDEO
- The lobby now includes a TUTORIAL card and video popup.
- Place the tutorial MP4 at assets/video/tutorial.mp4.
- The video popup pauses lobby music and resumes it when closed.
