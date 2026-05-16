const socket = io();
let currentUser = null;
let currentChat = null;
let allChannels = [];
let allUsers = [];
let messagesCache = new Map();
let typingTimeout = null;

// DOM элементы
const authScreen = document.getElementById('authScreen');
const app = document.getElementById('app');
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const closeSidebar = document.getElementById('closeSidebar');
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
const channelsList = document.getElementById('channelsList');
const usersList = document.getElementById('usersList');
const messagesContainer = document.getElementById('messagesContainer');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendBtn');
const currentChatTitle = document.getElementById('currentChatTitle');
const currentChatStatus = document.getElementById('currentChatStatus');
const chatAvatar = document.getElementById('chatAvatar');
const leaveChannelBtn = document.getElementById('leaveChannelBtn');
const profilePanel = document.getElementById('profilePanel');
const sidebarUsername = document.getElementById('sidebarUsername');
const sidebarAvatar = document.getElementById('sidebarAvatar');
const createChannelBtn = document.getElementById('createChannelBtn');
const createChannelModal = document.getElementById('createChannelModal');
const typingIndicator = document.getElementById('typingIndicator');
const typingUserName = document.getElementById('typingUserName');

// ============ АВТОРИЗАЦИЯ ============
document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
        document.getElementById(`${tab.dataset.tab}Form`).classList.add('active');
        clearAuthMessage();
    });
});

// Функция показа сообщения
function showAuthMessage(msg, isError = true) {
    const msgDiv = document.getElementById('authMessage');
    msgDiv.textContent = msg;
    msgDiv.className = `auth-message ${isError ? 'error' : 'success'}`;
    msgDiv.classList.remove('hidden');
    setTimeout(() => {
        if (!msgDiv.classList.contains('hidden')) {
            msgDiv.classList.add('hidden');
        }
    }, 3000);
}

function clearAuthMessage() {
    document.getElementById('authMessage').classList.add('hidden');
}

// Валидация телефона на клиенте
function validatePhoneInput(phone) {
    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length >= 10 && cleanPhone.length <= 15) {
        return true;
    }
    return false;
}

// Форматирование телефона при вводе
document.getElementById('regPhone')?.addEventListener('input', function(e) {
    let value = e.target.value.replace(/\D/g, '');
    if (value.length > 0) {
        if (value.length <= 1) value = '+' + value;
        else if (value.length <= 4) value = '+' + value.slice(0, 1) + ' ' + value.slice(1);
        else if (value.length <= 7) value = '+' + value.slice(0, 1) + ' ' + value.slice(1, 4) + ' ' + value.slice(4);
        else if (value.length <= 9) value = '+' + value.slice(0, 1) + ' ' + value.slice(1, 4) + ' ' + value.slice(4, 7) + ' ' + value.slice(7);
        else value = '+' + value.slice(0, 1) + ' ' + value.slice(1, 4) + ' ' + value.slice(4, 7) + ' ' + value.slice(7, 9) + ' ' + value.slice(9, 11);
    }
    e.target.value = value.slice(0, 18);
});

// Логин
document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const login = document.getElementById('loginInput').value.trim();
    const password = document.getElementById('loginPassword').value;
    
    if (!login || !password) {
        showAuthMessage('Заполните все поля');
        return;
    }
    
    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password })
        });
        const data = await res.json();
        
        if (data.success) {
            currentUser = data.user;
            socket.emit('auth', currentUser.id);
            showAuthMessage('Вход выполнен!', false);
            setTimeout(() => {
                authScreen.classList.add('hidden');
                app.classList.remove('hidden');
            }, 500);
        } else {
            showAuthMessage(data.error);
        }
    } catch (err) {
        showAuthMessage('Ошибка соединения');
    }
});

// Регистрация
document.getElementById('registerForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('regUsername').value.trim();
    const phone = document.getElementById('regPhone').value.trim();
    const password = document.getElementById('regPassword').value;
    const confirm = document.getElementById('regConfirmPassword').value;
    
    if (!username || username.length < 3) {
        showAuthMessage('Имя пользователя минимум 3 символа');
        return;
    }
    
    if (!phone) {
        showAuthMessage('Введите номер телефона');
        return;
    }
    
    if (!validatePhoneInput(phone)) {
        showAuthMessage('Введите корректный номер телефона (10-15 цифр)');
        return;
    }
    
    if (password.length < 4) {
        showAuthMessage('Пароль минимум 4 символа');
        return;
    }
    
    if (password !== confirm) {
        showAuthMessage('Пароли не совпадают');
        return;
    }
    
    try {
        const res = await fetch('/api/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, phone, password })
        });
        const data = await res.json();
        
        if (data.success) {
            showAuthMessage('Регистрация успешна! Теперь войдите.', false);
            document.querySelector('[data-tab="login"]').click();
            document.getElementById('loginInput').value = username;
            document.getElementById('regUsername').value = '';
            document.getElementById('regPhone').value = '';
            document.getElementById('regPassword').value = '';
            document.getElementById('regConfirmPassword').value = '';
        } else {
            showAuthMessage(data.error);
        }
    } catch (err) {
        showAuthMessage('Ошибка соединения');
    }
});

// ============ ИНИЦИАЛИЗАЦИЯ ============
socket.on('init', (data) => {
    currentUser = data.user;
    allChannels = data.channels;
    allUsers = data.users;
    messagesCache.clear();
    
    data.messages.forEach(msg => {
        const key = msg.type === 'channel' ? `channel_${msg.channelId}` : `private_${[msg.from, msg.to].sort().join('_')}`;
        if (!messagesCache.has(key)) messagesCache.set(key, []);
        messagesCache.get(key).push(msg);
    });
    
    sidebarUsername.textContent = currentUser.username;
    sidebarAvatar.textContent = currentUser.avatar;
    document.getElementById('sidebarStatus').textContent = currentUser.status;
    if (currentUser.status === 'online') {
        document.getElementById('sidebarStatus').classList.add('online');
    }
    
    authScreen.classList.add('hidden');
    app.classList.remove('hidden');
    
    renderChannels();
    renderUsers();
    
    if (currentUser.channels && currentUser.channels.length > 0) {
        selectChannel(currentUser.channels[0]);
    }
    
    updateProfileStats();
});

// ============ ОТРИСОВКА ============
function renderChannels() {
    channelsList.innerHTML = '';
    const myChannels = allChannels.filter(c => currentUser.channels.includes(c.id));
    const otherChannels = allChannels.filter(c => !currentUser.channels.includes(c.id));
    
    [...myChannels, ...otherChannels].forEach(channel => {
        const isJoined = currentUser.channels.includes(channel.id);
        const isCreator = channel.creator === currentUser.id;
        
        const div = document.createElement('div');
        div.className = 'channel-item';
        div.innerHTML = `
            <div class="channel-avatar">${channel.avatar}</div>
            <div class="channel-info">
                <div class="channel-name">${escapeHtml(channel.name)}</div>
                <div class="channel-description">${escapeHtml(channel.description || 'Нет описания')} • 👥 ${channel.subscribers.length}</div>
            </div>
            ${!isJoined ? `<button class="join-btn" data-channel="${channel.id}">+</button>` : 
              !isCreator ? `<button class="join-btn" data-channel="${channel.id}" data-leave="true">✓</button>` : ''}
        `;
        
        const joinBtn = div.querySelector('.join-btn');
        if (joinBtn) {
            joinBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (joinBtn.dataset.leave) {
                    socket.emit('leave_channel', channel.id);
                } else {
                    socket.emit('join_channel', channel.id);
                }
            });
        }
        
        div.addEventListener('click', () => selectChannel(channel.id));
        channelsList.appendChild(div);
    });
}

function renderUsers() {
    usersList.innerHTML = '';
    allUsers.forEach(user => {
        const div = document.createElement('div');
        div.className = 'user-item';
        div.innerHTML = `
            <div class="user-avatar">${user.avatar}</div>
            <div class="user-info">
                <div class="user-name">${escapeHtml(user.username)}</div>
                <div class="user-status">${user.status === 'online' ? '🟢 Онлайн' : '⚫ Оффлайн'}</div>
            </div>
        `;
        div.addEventListener('click', () => selectPrivateChat(user.id, user.username, user.avatar));
        usersList.appendChild(div);
    });
}

function selectChannel(channelId) {
    const channel = allChannels.find(c => c.id === channelId);
    if (!channel) return;
    
    currentChat = { type: 'channel', id: channelId, name: channel.name, avatar: channel.avatar };
    currentChatTitle.textContent = channel.name;
    currentChatStatus.textContent = `${channel.subscribers.length} подписчиков`;
    chatAvatar.textContent = channel.avatar;
    leaveChannelBtn.classList.remove('hidden');
    messageInput.disabled = false;
    sendBtn.disabled = false;
    messageInput.focus();
    
    const key = `channel_${channelId}`;
    const msgs = messagesCache.get(key) || [];
    renderMessages(msgs);
    
    socket.emit('get_channel_messages', channelId);
    
    if (window.innerWidth <= 768) {
        sidebar.classList.remove('open');
    }
}

function selectPrivateChat(userId, username, avatar) {
    currentChat = { type: 'private', id: userId, name: username, avatar: avatar };
    currentChatTitle.textContent = username;
    currentChatStatus.textContent = 'Введите сообщение';
    chatAvatar.textContent = avatar;
    leaveChannelBtn.classList.add('hidden');
    messageInput.disabled = false;
    sendBtn.disabled = false;
    messageInput.focus();
    
    const key = `private_${[currentUser.id, userId].sort().join('_')}`;
    const msgs = messagesCache.get(key) || [];
    renderMessages(msgs);
    
    socket.emit('get_private_messages', userId);
    
    if (window.innerWidth <= 768) {
        sidebar.classList.remove('open');
    }
}

function renderMessages(messagesList) {
    messagesContainer.innerHTML = '';
    if (messagesList.length === 0) {
        messagesContainer.innerHTML = '<div class="welcome-message">✨ Нет сообщений. Напишите первое!</div>';
        return;
    }
    
    messagesList.sort((a, b) => new Date(a.time) - new Date(b.time));
    messagesList.forEach(msg => addMessageToUI(msg));
    setTimeout(() => {
        messagesContainer.scrollTop = messagesContainer.scrollHeight;
    }, 100);
}

function addMessageToUI(message) {
    const isOwn = message.from === currentUser.id;
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isOwn ? 'own' : ''}`;
    const time = new Date(message.time);
    const timeStr = time.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    
    messageDiv.innerHTML = `
        <div class="message-header">
            <span class="message-avatar">${message.fromAvatar || '👤'}</span>
            <span class="message-username">${escapeHtml(message.fromName || message.from)}</span>
            <span class="message-time">${timeStr}</span>
        </div>
        <div class="message-text">${escapeHtml(message.text)}</div>
    `;
    messagesContainer.appendChild(messageDiv);
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// ============ ОТПРАВКА СООБЩЕНИЙ ============
sendBtn.addEventListener('click', () => {
    const text = messageInput.value.trim();
    if (!text || !currentChat) return;
    
    socket.emit('send_message', {
        text: text,
        type: currentChat.type,
        channelId: currentChat.type === 'channel' ? currentChat.id : null,
        to: currentChat.type === 'private' ? currentChat.id : null
    });
    
    messageInput.value = '';
});

messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendBtn.click();
    }
});

// Индикатор печати
let typingInterval = null;
messageInput.addEventListener('input', () => {
    if (currentChat && currentChat.type === 'private') {
        if (typingInterval) clearTimeout(typingInterval);
        socket.emit('typing', { type: 'private', to: currentChat.id });
        typingInterval = setTimeout(() => {}, 1000);
    }
});

socket.on('user_typing', (data) => {
    typingUserName.textContent = data.fromName;
    typingIndicator.classList.remove('hidden');
    setTimeout(() => {
        typingIndicator.classList.add('hidden');
    }, 2000);
});

// ============ ПОЛУЧЕНИЕ СООБЩЕНИЙ ============
socket.on('new_message', (message) => {
    const key = message.type === 'channel' 
        ? `channel_${message.channelId}`
        : `private_${[message.from, message.to].sort().join('_')}`;
    
    if (!messagesCache.has(key)) messagesCache.set(key, []);
    messagesCache.get(key).push(message);
    
    const isCurrentChat = 
        (currentChat?.type === 'channel' && message.type === 'channel' && message.channelId === currentChat.id) ||
        (currentChat?.type === 'private' && message.type === 'private' && 
         (message.from === currentChat.id || message.to === currentChat.id));
    
    if (isCurrentChat) {
        addMessageToUI(message);
    }
});

socket.on('channel_messages', ({ channelId, messages: msgs }) => {
    const key = `channel_${channelId}`;
    messagesCache.set(key, msgs);
    if (currentChat?.type === 'channel' && currentChat.id === channelId) {
        renderMessages(msgs);
    }
});

socket.on('private_messages', ({ userId, messages: msgs }) => {
    const key = `private_${[currentUser.id, userId].sort().join('_')}`;
    messagesCache.set(key, msgs);
    if (currentChat?.type === 'private' && currentChat.id === userId) {
        renderMessages(msgs);
    }
});

// ============ КАНАЛЫ ============
createChannelBtn.addEventListener('click', () => {
    createChannelModal.classList.remove('hidden');
});

let selectedChannelAvatar = '📢';
document.querySelectorAll('.avatar-option-mini').forEach(opt => {
    opt.addEventListener('click', () => {
        document.querySelectorAll('.avatar-option-mini').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        selectedChannelAvatar = opt.dataset.avatar;
    });
});

document.getElementById('confirmCreateChannel').addEventListener('click', () => {
    const name = document.getElementById('channelName').value.trim();
    const desc = document.getElementById('channelDesc').value.trim();
    
    if (!name || name.length < 3) {
        alert('Название канала минимум 3 символа');
        return;
    }
    
    socket.emit('create_channel', {
        name: name,
        avatar: selectedChannelAvatar,
        description: desc
    });
    
    createChannelModal.classList.add('hidden');
    document.getElementById('channelName').value = '';
    document.getElementById('channelDesc').value = '';
});

document.getElementById('cancelCreateChannel').addEventListener('click', () => {
    createChannelModal.classList.add('hidden');
});

socket.on('channel_created', (channel) => {
    allChannels.push(channel);
    renderChannels();
});

socket.on('channel_created_success', (channel) => {
    currentUser.channels.push(channel.id);
    renderChannels();
    selectChannel(channel.id);
});

socket.on('channel_joined', ({ channelId }) => {
    renderChannels();
    selectChannel(channelId);
    updateProfileStats();
});

socket.on('channel_left', (channelId) => {
    renderChannels();
    updateProfileStats();
    if (currentChat?.type === 'channel' && currentChat.id === channelId) {
        currentChat = null;
        currentChatTitle.textContent = 'Выберите чат';
        messagesContainer.innerHTML = '<div class="welcome-message">Вы покинули канал</div>';
        messageInput.disabled = true;
        sendBtn.disabled = true;
    }
});

socket.on('channel_update', (data) => {
    const channel = allChannels.find(c => c.id === data.id);
    if (channel) {
        channel.subscribers = data.subscribers;
        renderChannels();
        if (currentChat?.type === 'channel' && currentChat.id === data.id) {
            currentChatStatus.textContent = `${data.subscribers} подписчиков`;
        }
    }
});

// ============ ПОИСК ============
let searchTimeout;
searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    const query = e.target.value.trim();
    if (query.length < 2) {
        searchResults.classList.add('hidden');
        return;
    }
    searchTimeout = setTimeout(() => socket.emit('search', query), 300);
});

socket.on('search_results', (results) => {
    searchResults.innerHTML = '';
    let hasResults = false;
    
    if (results.channels.length > 0) {
        hasResults = true;
        const header = document.createElement('div');
        header.style.padding = '0.5rem 1rem';
        header.style.color = '#8e9eae';
        header.style.fontSize = '0.75rem';
        header.textContent = '📢 КАНАЛЫ';
        searchResults.appendChild(header);
        
        results.channels.forEach(ch => {
            const div = document.createElement('div');
            div.className = 'search-result-item';
            div.innerHTML = `${ch.avatar} ${escapeHtml(ch.name)}`;
            div.addEventListener('click', () => {
                selectChannel(ch.id);
                searchResults.classList.add('hidden');
                searchInput.value = '';
            });
            searchResults.appendChild(div);
        });
    }
    
    if (results.users.length > 0) {
        hasResults = true;
        const header = document.createElement('div');
        header.style.padding = '0.5rem 1rem';
        header.style.color = '#8e9eae';
        header.style.fontSize = '0.75rem';
        header.textContent = '👥 ПОЛЬЗОВАТЕЛИ';
        searchResults.appendChild(header);
        
        results.users.forEach(user => {
            const div = document.createElement('div');
            div.className = 'search-result-item';
            div.innerHTML = `${user.avatar} ${escapeHtml(user.username)}`;
            div.addEventListener('click', () => {
                selectPrivateChat(user.id, user.username, user.avatar);
                searchResults.classList.add('hidden');
                searchInput.value = '';
            });
            searchResults.appendChild(div);
        });
    }
    
    if (results.messages.length > 0) {
        hasResults = true;
        const header = document.createElement('div');
        header.style.padding = '0.5rem 1rem';
        header.style.color = '#8e9eae';
        header.style.fontSize = '0.75rem';
        header.textContent = '💬 СООБЩЕНИЯ';
        searchResults.appendChild(header);
        
        results.messages.slice(0, 5).forEach(msg => {
            const div = document.createElement('div');
            div.className = 'search-result-item';
            div.innerHTML = `💬 "${msg.text.substring(0, 40)}..." — ${escapeHtml(msg.fromName)}`;
            div.addEventListener('click', () => {
                if (msg.type === 'channel') {
                    selectChannel(msg.channelId);
                } else {
                    const otherId = msg.from === currentUser.id ? msg.to : msg.from;
                    const otherUser = allUsers.find(u => u.id === otherId);
                    if (otherUser) selectPrivateChat(otherId, otherUser.username, otherUser.avatar);
                }
                searchResults.classList.add('hidden');
                searchInput.value = '';
            });
            searchResults.appendChild(div);
        });
    }
    
    searchResults.classList.toggle('hidden', !hasResults);
});

// ============ ПРОФИЛЬ ============
sidebar.addEventListener('click', (e) => {
    if (e.target.closest('.user-info-mini')) {
        updateProfilePanel();
        profilePanel.classList.remove('hidden');
    }
});

function updateProfileStats() {
    document.getElementById('channelsCount').textContent = currentUser.channels?.length || 0;
    const userMessagesCount = Array.from(messagesCache.values()).reduce((sum, msgs) => sum + msgs.length, 0);
    document.getElementById('messagesCount').textContent = userMessagesCount;
}

function updateProfilePanel() {
    document.getElementById('profileLargeAvatar').textContent = currentUser.avatar;
    document.getElementById('profileDisplayName').textContent = currentUser.username;
    document.getElementById('profileDisplayPhone').textContent = `📞 ${formatPhone(currentUser.phone)}`;
    const statusText = currentUser.status === 'online' ? '🟢 Онлайн' : currentUser.status === 'away' ? '🌙 Отошел' : '🔴 Занят';
    document.getElementById('profileDisplayStatus').textContent = statusText;
    document.getElementById('profileDisplayBio').textContent = currentUser.bio || 'Нет информации';
    updateProfileStats();
}

function formatPhone(phone) {
    if (!phone) return 'Не указан';
    const clean = phone.replace(/\D/g, '');
    if (clean.length === 11) {
        return `+${clean[0]} ${clean.slice(1,4)} ${clean.slice(4,7)} ${clean.slice(7,9)} ${clean.slice(9,11)}`;
    }
    return `+${clean}`;
}

document.getElementById('closeProfilePanel').addEventListener('click', () => {
    profilePanel.classList.add('hidden');
});

document.getElementById('editProfilePanelBtn').addEventListener('click', () => {
    openEditProfileModal();
});

document.getElementById('logoutBtn').addEventListener('click', () => {
    if (confirm('Выйти из аккаунта?')) {
        location.reload();
    }
});

// Редактирование профиля
let selectedAvatar = currentUser?.avatar || '👤';
document.querySelectorAll('.avatar-option').forEach(opt => {
    opt.addEventListener('click', () => {
        document.querySelectorAll('.avatar-option').forEach(o => o.classList.remove('selected'));
        opt.classList.add('selected');
        selectedAvatar = opt.dataset.avatar;
    });
});

function openEditProfileModal() {
    selectedAvatar = currentUser.avatar;
    document.getElementById('editBio').value = currentUser.bio || '';
    document.getElementById('editStatus').value = currentUser.status || 'online';
    document.getElementById('editProfileModal').classList.remove('hidden');
    
    document.querySelectorAll('.avatar-option').forEach(opt => {
        opt.classList.remove('selected');
        if (opt.dataset.avatar === currentUser.avatar) {
            opt.classList.add('selected');
        }
    });
}

document.getElementById('saveProfileBtn').addEventListener('click', () => {
    const newBio = document.getElementById('editBio').value;
    const newStatus = document.getElementById('editStatus').value;
    
    socket.emit('update_profile', {
        avatar: selectedAvatar,
        bio: newBio,
        status: newStatus
    });
    
    document.getElementById('editProfileModal').classList.add('hidden');
});

document.getElementById('closeEditModalBtn').addEventListener('click', () => {
    document.getElementById('editProfileModal').classList.add('hidden');
});

socket.on('profile_updated', (data) => {
    if (data.userId === currentUser.id) {
        currentUser.avatar = data.avatar;
        currentUser.bio = data.bio;
        currentUser.status = data.status;
        sidebarAvatar.textContent = currentUser.avatar;
        document.getElementById('sidebarStatus').textContent = currentUser.status;
        updateProfilePanel();
        renderUsers();
        if (currentChat?.type === 'private' && currentChat.id === data.userId) {
            chatAvatar.textContent = data.avatar;
        }
    } else {
        const user = allUsers.find(u => u.id === data.userId);
        if (user) {
            user.avatar = data.avatar;
            user.status = data.status;
            renderUsers();
        }
    }
});

socket.on('profile_updated_success', (data) => {
    currentUser.avatar = data.avatar;
    currentUser.bio = data.bio;
    currentUser.status = data.status;
    sidebarAvatar.textContent = currentUser.avatar;
    updateProfilePanel();
});

// ============ СТАТУСЫ ============
socket.on('user_status', ({ userId, status }) => {
    const user = allUsers.find(u => u.id === userId);
    if (user) {
        user.status = status;
        renderUsers();
    }
    if (currentChat?.type === 'private' && currentChat.id === userId) {
        currentChatStatus.textContent = status === 'online' ? '🟢 Онлайн' : '⚫ Оффлайн';
    }
});

// ============ МОБИЛЬНОЕ МЕНЮ ============
menuToggle.addEventListener('click', () => {
    sidebar.classList.add('open');
});

closeSidebar.addEventListener('click', () => {
    sidebar.classList.remove('open');
});

document.addEventListener('click', (e) => {
    if (!sidebar.contains(e.target) && !menuToggle.contains(e.target) && sidebar.classList.contains('open')) {
        sidebar.classList.remove('open');
    }
});

leaveChannelBtn.addEventListener('click', () => {
    if (currentChat?.type === 'channel') {
        if (confirm(`Выйти из канала ${currentChat.name}?`)) {
            socket.emit('leave_channel', currentChat.id);
        }
    }
});

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}