const UI = {
    panels: {
        auth: document.getElementById('auth-panel'),
        lobby: document.getElementById('lobby-panel'),
        gameOver: document.getElementById('game-over-panel')
    },
    canvas: document.getElementById('gameCanvas'),
    hud: document.getElementById('hud-panel'),
    appContainer: document.getElementById('app-container'),
    
    showPanel(panelName) {
        if (typeof Game !== 'undefined' && Game.isPlaying && panelName !== 'gameOver' && panelName !== null) {
            return; // 游戏中不允许弹出大厅或认证面板
        }
        Object.values(this.panels).forEach(p => p.classList.remove('active'));
        if(panelName && this.panels[panelName]) {
            this.panels[panelName].classList.add('active');
        }
    },

    setLoading(btn, isLoading) {
        if (isLoading) {
            btn.disabled = true;
            btn.dataset.origText = btn.textContent;
            btn.textContent = 'LOADING...';
        } else {
            btn.disabled = false;
            if (btn.dataset.origText) btn.textContent = btn.dataset.origText;
        }
    },

    showError(msg) {
        const errDiv = document.getElementById('auth-error');
        errDiv.textContent = msg;
        setTimeout(() => errDiv.textContent = '', 3000);
    },

    async updateLobby() {
        try {
            const user = await api.getMe();
            document.getElementById('lobby-username').textContent = user.username;
            document.getElementById('lobby-plays').textContent = user.play_count;
            document.getElementById('lobby-max-score').textContent = user.max_score;

            // Unlock Gold Skin if max_score > 100
            const btnSkin = document.getElementById('btn-skin-gold');
            if(user.max_score > 100) {
                btnSkin.disabled = false;
                btnSkin.textContent = 'CORE OVERLOAD 核心过载 [已解锁]';
            } else {
                btnSkin.disabled = true;
                btnSkin.textContent = 'CORE OVERLOAD 核心过载 [未解锁, 需>100分]';
                // Reset skin to default if they had it active but score was wiped (unlikely, but safe)
                Game.useGoldSkin = false;
                btnSkin.classList.remove('active-skin');
            }

            const board = await api.getLeaderboard();
            const list = document.getElementById('leaderboard-list');
            list.innerHTML = '';
            if(board.length === 0) {
                list.innerHTML = '<li><span class="name">No records yet.</span></li>';
            } else {
                board.forEach(r => {
                    const li = document.createElement('li');
                    li.innerHTML = `<span class="rank">${r.rank}</span><span class="name">${r.username}</span><span class="score">${r.score}</span>`;
                    list.appendChild(li);
                });
            }
        } catch(e) {
            console.error(e);
            api.clearToken();
            this.showPanel('auth');
        }
    },

    flashBorder(type) {
        this.appContainer.classList.add(`${type}-flash`);
        setTimeout(() => {
            this.appContainer.classList.remove(`${type}-flash`);
        }, 300);
    },

    shakeScreen() {
        this.appContainer.classList.add('shake');
        setTimeout(() => {
            this.appContainer.classList.remove('shake');
        }, 300);
    },

    showLevelUpText(level) {
        const overlay = document.createElement('div');
        overlay.className = 'level-up-overlay';
        overlay.innerHTML = `<h1 class="glitch-text" data-text="SYSTEM UPGRADE">SYSTEM UPGRADE</h1><p>ENTERING ZONE ${level}</p>`;
        document.body.appendChild(overlay);
        
        setTimeout(() => {
            overlay.classList.add('fade-out');
            setTimeout(() => overlay.remove(), 500);
        }, 2000);
    }
};

// Skin Toggle
document.getElementById('btn-skin-gold').addEventListener('click', (e) => {
    Game.useGoldSkin = !Game.useGoldSkin;
    if(Game.useGoldSkin) {
        e.target.classList.add('active-skin');
        e.target.textContent = 'CORE OVERLOAD 核心过载 [生效中]';
    } else {
        e.target.classList.remove('active-skin');
        e.target.textContent = 'CORE OVERLOAD 核心过载 [已解锁]';
    }
});

// Event Listeners
const triggerLoginOnEnter = (e) => {
    if (e.key === 'Enter') {
        document.getElementById('btn-login').click();
    }
};
document.getElementById('username').addEventListener('keyup', triggerLoginOnEnter);
document.getElementById('password').addEventListener('keyup', triggerLoginOnEnter);

document.getElementById('btn-login').addEventListener('click', async (e) => {
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;
    if(!user || !pass) return UI.showError('Please fill all fields');
    UI.setLoading(e.target, true);
    try {
        await api.login(user, pass);
        UI.showPanel('lobby');
        await UI.updateLobby();
    } catch(err) {
        UI.showError(err.message);
    } finally {
        UI.setLoading(e.target, false);
    }
});

document.getElementById('btn-register').addEventListener('click', async (e) => {
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;
    if(!user || !pass) return UI.showError('Please fill all fields');
    UI.setLoading(e.target, true);
    try {
        await api.register(user, pass);
        // auto login
        await api.login(user, pass);
        UI.showPanel('lobby');
        await UI.updateLobby();
    } catch(err) {
        UI.showError(err.message);
    } finally {
        UI.setLoading(e.target, false);
    }
});

document.getElementById('btn-guest').addEventListener('click', async (e) => {
    UI.setLoading(e.target, true);
    try {
        await api.guestLogin();
        UI.showPanel('lobby');
        await UI.updateLobby();
    } catch(err) {
        UI.showError(err.message);
    } finally {
        UI.setLoading(e.target, false);
    }
});

document.getElementById('btn-logout').addEventListener('click', () => {
    api.clearToken();
    UI.showPanel('auth');
});

document.getElementById('btn-start').addEventListener('click', () => {
    UI.showPanel(null); // hide all panels
    UI.canvas.style.display = 'block';
    UI.hud.style.display = 'block';
    Game.start();
});

document.getElementById('btn-to-lobby').addEventListener('click', () => {
    UI.showPanel('lobby');
    UI.canvas.style.display = 'none';
    UI.hud.style.display = 'none';
    UI.updateLobby();
});

document.getElementById('btn-restart').addEventListener('click', () => {
    UI.showPanel(null);
    Game.start();
});

// Auto login check
window.addEventListener('DOMContentLoaded', async () => {
    if(api.getToken()) {
        try {
            await api.getMe();
            UI.showPanel('lobby');
            UI.updateLobby();
        } catch(e) {
            UI.showPanel('auth');
        }
    } else {
        UI.showPanel('auth');
    }
});
