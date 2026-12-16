
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Messa - Instant Messaging Since 2000</title>
  <link rel="stylesheet" href="style.css?v=messa-2014-1">
</head>
<body class="theme-win8">
  <section id="loginScreen" class="login-screen">
    <div class="login-box">
      <div class="login-logo">
        <span class="logo-icon">💬</span>
        <div>
          <h1>Messa</h1>
          <small>Instant Messaging - Since 2000</small>
        </div>
      </div>

      <div class="login-tabs">
        <button id="loginTab" class="active" onclick="showAuth('login')">Sign In</button>
        <button id="registerTab" onclick="showAuth('register')">Register</button>
      </div>

      <form id="authForm">
        <div id="usernameField" class="hidden">
          <label>Username</label>
          <input id="authUsername" maxlength="18" placeholder="Choose a username">
        </div>

        <label>Email</label>
        <input id="authEmail" type="email" required placeholder="Your email address">

        <label>Password</label>
        <input id="authPassword" type="password" required minlength="6" placeholder="Password">

        <button type="submit" class="primary-btn" id="authSubmit">Sign In</button>
      </form>

      <div style="text-align:center;margin-top:12px;color:#777">OR</div>

      <button id="guestButton" class="secondary-btn" style="width:100%" onclick="guestLogin()">
        👤 Continue as Guest
      </button>

      <p class="login-hint">Welcome to Messa! Your friends are waiting.</p>
      <div id="authError" class="error-message"></div>
    </div>
    <div class="login-footer">Messa © 2026</div>
  </section>

  <main id="desktop" class="desktop hidden">
    <div class="desktop-icons">
      <button class="desktop-icon" onclick="openWindow('messengerWindow')">
        <span>💬</span><small>Messenger</small>
      </button>
      <button class="desktop-icon" onclick="openWindow('profileWindow')">
        <span>👤</span><small>My Profile</small>
      </button>
      <button class="desktop-icon" onclick="openWindow('settingsWindow')">
        <span>⚙️</span><small>Settings</small>
      </button>
      <button class="desktop-icon" onclick="openWindow('aboutWindow')">
        <span>🌐</span><small>About</small>
      </button>
    </div>

    <section id="messengerWindow" class="window messenger-window">
      <header class="titlebar" onmousedown="startDrag(event,'messengerWindow')">
        <span>💬 Messa Messenger</span>
        <div class="window-controls">
          <button onclick="minimizeWindow('messengerWindow')">_</button>
          <button onclick="toggleMaximize('messengerWindow')">□</button>
          <button class="close-btn" onclick="closeWindow('messengerWindow')">×</button>
        </div>
      </header>

      <div class="messenger-content">
        <aside class="sidebar">
          <div class="user-card">
            <div class="avatar" id="sidebarAvatar">😎</div>
            <div class="user-info">
              <strong id="sidebarUsername">User</strong>
              <select id="statusSelect" onchange="changeStatus(this.value)">
                <option value="online">🟢 Online</option>
                <option value="busy">🔴 Busy</option>
                <option value="away">🟡 Away</option>
                <option value="offline">⚫ Offline</option>
              </select>
            </div>
          </div>

          <div class="sidebar-heading">
            CONTACTS
            <button onclick="addContact()">+</button>
          </div>

          <input id="contactSearch" class="search-input"
            placeholder="🔍 Find a friend..." oninput="renderContacts()">

          <div id="contactList" class="contact-list"></div>

          <div class="sidebar-bottom">
            <button onclick="openWindow('profileWindow')">👤 Profile</button>
            <button onclick="openWindow('settingsWindow')">⚙️ Settings</button>
            <button onclick="logout()">🚪 Sign Out</button>
          </div>
        </aside>

        <section class="welcome-panel">
          <div class="welcome-art">💬</div>
          <h2>Welcome to Messa!</h2>
          <p>Select a contact to start chatting.</p>
          <div class="welcome-tip">✨ Stay connected with your friends.</div>
        </section>
      </div>

      <footer class="messenger-statusbar">
        <span id="connectionStatus">● Connecting...</span>
        <span id="friendCount">0 Contacts</span>
        <span>Messa 2000</span>
      </footer>
    </section>

    <section id="profileWindow" class="window small-window hidden">
      <header class="titlebar" onmousedown="startDrag(event,'profileWindow')">
        <span>👤 My Profile</span>
        <div class="window-controls">
          <button onclick="minimizeWindow('profileWindow')">_</button>
          <button onclick="toggleMaximize('profileWindow')">□</button>
          <button class="close-btn" onclick="closeWindow('profileWindow')">×</button>
        </div>
      </header>
      <div class="window-body">
        <h2>Personal Information</h2>
        <div class="profile-avatar" id="profileAvatar">😎</div>
        <label>Username</label>
        <input id="profileUsername" disabled>
        <label>Display Name</label>
        <input id="profileName" maxlength="24">
        <label>Avatar (Emoji)</label>
        <input id="profileEmoji" maxlength="4">
        <label>Personal Message</label>
        <input id="profileMessage" maxlength="60" placeholder="What's on your mind?">
        <button class="primary-btn" onclick="saveProfile()">Save Profile</button>
      </div>
    </section>

    <section id="settingsWindow" class="window small-window hidden">
      <header class="titlebar" onmousedown="startDrag(event,'settingsWindow')">
        <span>⚙️ Settings</span>
        <div class="window-controls">
          <button onclick="minimizeWindow('settingsWindow')">_</button>
          <button onclick="toggleMaximize('settingsWindow')">□</button>
          <button class="close-btn" onclick="closeWindow('settingsWindow')">×</button>
        </div>
      </header>
      <div class="window-body">
        <h2>Appearance</h2>
        <label>Choose Messenger Theme</label>
        <div class="theme-grid">
          <button onclick="setTheme('msn')"><span class="theme-preview msn-preview"></span>MSN Blue</button>
          <button onclick="setTheme('yahoo')"><span class="theme-preview yahoo-preview"></span>Yahoo Purple</button>
          <button onclick="setTheme('xp')"><span class="theme-preview xp-preview"></span>Windows XP</button>
          <button onclick="setTheme('silver')"><span class="theme-preview silver-preview"></span>Silver</button>
          <button onclick="setTheme('win8')"><span class="theme-preview win8-preview"></span>Windows 8</button>
        </div>
        <hr>
        <h2>Sound Settings</h2>
        <label class="setting-row">
          <input type="checkbox" id="soundToggle" onchange="toggleSound(this.checked)">
          Enable notification sounds
        </label>
        <button class="secondary-btn" onclick="playSound('message')">Test Sound 🔊</button>
      </div>
    </section>

    <section id="aboutWindow" class="window small-window hidden">
      <header class="titlebar" onmousedown="startDrag(event,'aboutWindow')">
        <span>🌐 About</span>
        <div class="window-controls">
          <button onclick="minimizeWindow('aboutWindow')">_</button>
          <button onclick="toggleMaximize('aboutWindow')">□</button>
          <button class="close-btn" onclick="closeWindow('aboutWindow')">×</button>
        </div>
      </header>
      <div class="window-body about-body">
        <div class="about-logo">💬</div>
        <h2>Messa</h2>
        <p>Version 2.0</p>
        <p>Instant Messaging Since 2000.</p>
        <p>© 2026 Messa</p>
      </div>
    </section>

    <div id="chatWindows"></div>

    <div id="startMenu" class="start-menu hidden">
      <div class="start-header">💬 Messa Messenger</div>
      <button onclick="openWindow('messengerWindow');toggleStart()">💬 Messenger</button>
      <button onclick="openWindow('profileWindow');toggleStart()">👤 My Profile</button>
      <button onclick="openWindow('settingsWindow');toggleStart()">⚙️ Settings</button>
      <hr>
      <button onclick="logout()">🚪 Log Off</button>
    </div>

    <footer class="taskbar">
      <button class="start-button" onclick="toggleStart()">🪟 Start</button>
      <div id="taskbarApps" class="taskbar-apps"></div>
      <div class="system-tray">
        <span>🔊</span>
        <span id="clock">00:00</span>
      </div>
    </footer>
  </main>

  <!-- Firebase SDK -->
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-auth-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-compat.js"></script>
  <script src="app.js"></script>
</body>
</html>
