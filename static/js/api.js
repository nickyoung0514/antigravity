const API_BASE = '/api';

const api = {
    getToken() {
        return localStorage.getItem('access_token');
    },
    setToken(token) {
        localStorage.setItem('access_token', token);
    },
    clearToken() {
        localStorage.removeItem('access_token');
    },
    async request(endpoint, options = {}) {
        const token = this.getToken();
        const headers = {
            'Content-Type': 'application/json',
            ...(token && { 'Authorization': `Bearer ${token}` }),
            ...options.headers
        };

        const response = await fetch(`${API_BASE}${endpoint}`, {
            ...options,
            headers
        });

        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || 'API Request Failed');
        }
        return data;
    },

    async register(username, password) {
        return this.request('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ username, password, is_guest: false })
        });
    },

    async login(username, password) {
        // OAuth2 Password Request Form 需要 URLSearchParams
        const params = new URLSearchParams();
        params.append('username', username);
        params.append('password', password);

        const data = await this.request('/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: params
        });
        this.setToken(data.access_token);
        return data;
    },

    async guestLogin() {
        const data = await this.request('/auth/guest_login', {
            method: 'POST'
        });
        this.setToken(data.access_token);
        return data;
    },

    async getMe() {
        return this.request('/auth/me');
    },

    async getLeaderboard() {
        return this.request('/game/leaderboard');
    },

    async submitScore(score) {
        return this.request('/game/score', {
            method: 'POST',
            body: JSON.stringify({ score })
        });
    }
};
