import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" }
});

app.use(express.static('public'));
app.use(express.json());

// Хранилища данных
let users = new Map();
let channels = new Map();
let messages = [];

// Функция валидации номера телефона
function validatePhone(phone) {
  // Убираем все нецифровые символы
  const cleanPhone = phone.replace(/\D/g, '');
  
  // Проверяем длину (должно быть от 10 до 15 цифр)
  if (cleanPhone.length < 10 || cleanPhone.length > 15) {
    return { valid: false, error: 'Номер телефона должен содержать от 10 до 15 цифр' };
  }
  
  // Проверяем, что начинается с допустимых кодов (7, 8, 3, 1, 4, 9 для примера)
  const firstDigit = cleanPhone[0];
  const validStarts = ['7', '8', '3', '1', '4', '9'];
  if (!validStarts.includes(firstDigit)) {
    return { valid: false, error: 'Введите корректный номер телефона' };
  }
  
  return { valid: true, cleanPhone };
}

// Начальные каналы
const initialChannels = [
  { id: 'general', name: 'General', avatar: '💬', description: 'Общий чат для всех участников', creator: 'system', subscribers: [], createdAt: new Date() },
  { id: 'news', name: 'News', avatar: '📰', description: 'Главные новости и анонсы', creator: 'system', subscribers: [], createdAt: new Date() },
  { id: 'memes', name: 'Memes', avatar: '😂', description: 'Лучшие мемы и юмор', creator: 'system', subscribers: [], createdAt: new Date() },
  { id: 'music', name: 'Music', avatar: '🎵', description: 'Музыкальные обсуждения', creator: 'system', subscribers: [], createdAt: new Date() },
  { id: 'gaming', name: 'Gaming', avatar: '🎮', description: 'Игровое комьюнити', creator: 'system', subscribers: [], createdAt: new Date() }
];

initialChannels.forEach(ch => channels.set(ch.id, { ...ch, subscribers: [] }));

// Регистрация с валидацией номера
app.post('/api/register', (req, res) => {
  const { username, phone, password } = req.body;
  
  // Валидация номера телефона
  const phoneValidation = validatePhone(phone);
  if (!phoneValidation.valid) {
    return res.json({ success: false, error: phoneValidation.error });
  }
  
  // Проверка username
  if (!username || username.length < 3) {
    return res.json({ success: false, error: 'Имя пользователя должно содержать минимум 3 символа' });
  }
  
  if (username.length > 20) {
    return res.json({ success: false, error: 'Имя пользователя не более 20 символов' });
  }
  
  if (!/^[a-zA-Z0-9_\u0400-\u04FF]+$/.test(username)) {
    return res.json({ success: false, error: 'Имя пользователя может содержать буквы, цифры и _' });
  }
  
  // Проверка пароля
  if (!password || password.length < 4) {
    return res.json({ success: false, error: 'Пароль должен содержать минимум 4 символа' });
  }
  
  // Проверка существования пользователя
  let userExists = false;
  let phoneExists = false;
  
  for (let user of users.values()) {
    if (user.username === username) {
      userExists = true;
    }
    if (user.phone === phoneValidation.cleanPhone) {
      phoneExists = true;
    }
  }
  
  if (userExists) {
    return res.json({ success: false, error: 'Пользователь с таким именем уже существует' });
  }
  
  if (phoneExists) {
    return res.json({ success: false, error: 'Этот номер телефона уже зарегистрирован' });
  }
  
  // Создаём пользователя
  const userId = 'user_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  const newUser = {
    id: userId,
    username: username,
    phone: phoneValidation.cleanPhone,
    password: password,
    avatar: getRandomAvatar(),
    status: 'online',
    bio: 'Привет! Я использую Telegram Clone',
    channels: ['general'],
    createdAt: new Date(),
    lastSeen: new Date()
  };
  
  users.set(userId, newUser);
  
  res.json({ 
    success: true, 
    userId: userId,
    message: 'Регистрация успешна!'
  });
});

// Логин
app.post('/api/login', (req, res) => {
  const { login, password } = req.body;
  
  let foundUser = null;
  
  // Ищем по username или по номеру телефона
  for (let user of users.values()) {
    if (user.username === login || user.phone === login.replace(/\D/g, '')) {
      foundUser = user;
      break;
    }
  }
  
  if (!foundUser) {
    return res.json({ success: false, error: 'Пользователь не найден' });
  }
  
  if (foundUser.password !== password) {
    return res.json({ success: false, error: 'Неверный пароль' });
  }
  
  res.json({ 
    success: true, 
    user: {
      id: foundUser.id,
      username: foundUser.username,
      phone: foundUser.phone,
      avatar: foundUser.avatar,
      status: foundUser.status,
      bio: foundUser.bio,
      channels: foundUser.channels
    }
  });
});

function getRandomAvatar() {
  const avatars = ['👨', '👩', '🧑', '👤', '🦸', '🦹', '🐱', '🐶', '🦊', '🐼', '🐨', '🐸', '🌟', '⭐', '🔥', '💎'];
  return avatars[Math.floor(Math.random() * avatars.length)];
}

// Socket.IO
io.on('connection', (socket) => {
  console.log('🔌 Новое подключение:', socket.id);
  let currentUserId = null;
  
  socket.on('auth', (userId) => {
    currentUserId = userId;
    const user = users.get(userId);
    
    if (user) {
      user.status = 'online';
      user.lastSeen = new Date();
      socket.join('user:' + userId);
      
      // Отправляем все данные пользователю
      socket.emit('init', {
        user: {
          id: user.id,
          username: user.username,
          phone: user.phone,
          avatar: user.avatar,
          status: user.status,
          bio: user.bio,
          channels: user.channels
        },
        channels: Array.from(channels.values()),
        users: Array.from(users.values())
          .filter(u => u.id !== userId)
          .map(u => ({
            id: u.id,
            username: u.username,
            avatar: u.avatar,
            status: u.status,
            bio: u.bio
          })),
        messages: messages.filter(m => {
          const userChannels = user.channels;
          return (m.type === 'channel' && userChannels.includes(m.channelId)) ||
                 (m.type === 'private' && (m.from === userId || m.to === userId));
        })
      });
      
      // Оповещаем всех о статусе пользователя
      socket.broadcast.emit('user_status', { userId, status: 'online' });
      console.log(`✅ Пользователь ${user.username} авторизован`);
    }
  });
  
  // Создание канала
  socket.on('create_channel', (data) => {
    const user = users.get(currentUserId);
    if (!user) return;
    
    if (!data.name || data.name.trim().length < 3) {
      socket.emit('error', 'Название канала должно быть минимум 3 символа');
      return;
    }
    
    const channelId = 'channel_' + Date.now() + '_' + Math.random().toString(36).substr(2, 6);
    const newChannel = {
      id: channelId,
      name: data.name.trim(),
      avatar: data.avatar || '📢',
      description: data.description?.trim() || '',
      creator: currentUserId,
      creatorName: user.username,
      subscribers: [currentUserId],
      createdAt: new Date()
    };
    
    channels.set(channelId, newChannel);
    user.channels.push(channelId);
    
    io.emit('channel_created', newChannel);
    socket.emit('channel_created_success', newChannel);
  });
  
  // Подписка на канал
  socket.on('join_channel', (channelId) => {
    const user = users.get(currentUserId);
    const channel = channels.get(channelId);
    
    if (user && channel && !user.channels.includes(channelId)) {
      user.channels.push(channelId);
      channel.subscribers.push(currentUserId);
      socket.join('channel:' + channelId);
      
      socket.emit('channel_joined', { channelId, channels: user.channels });
      io.emit('channel_update', {
        id: channel.id,
        subscribers: channel.subscribers.length
      });
    }
  });
  
  // Отписка от канала
  socket.on('leave_channel', (channelId) => {
    const user = users.get(currentUserId);
    const channel = channels.get(channelId);
    
    if (user && channel && channel.creator !== currentUserId) {
      user.channels = user.channels.filter(id => id !== channelId);
      channel.subscribers = channel.subscribers.filter(id => id !== currentUserId);
      socket.leave('channel:' + channelId);
      
      socket.emit('channel_left', channelId);
      io.emit('channel_update', {
        id: channel.id,
        subscribers: channel.subscribers.length
      });
    }
  });
  
  // Отправка сообщения
  socket.on('send_message', (data) => {
    const user = users.get(currentUserId);
    if (!user) return;
    
    if (!data.text || data.text.trim().length === 0) return;
    
    const message = {
      id: Date.now() + '_' + Math.random(),
      from: currentUserId,
      fromName: user.username,
      fromAvatar: user.avatar,
      text: data.text.trim(),
      time: new Date(),
      type: data.type,
      channelId: data.channelId,
      to: data.to
    };
    
    messages.push(message);
    
    if (data.type === 'channel') {
      io.to('channel:' + data.channelId).emit('new_message', message);
    } else if (data.type === 'private') {
      io.to('user:' + data.to).emit('new_message', message);
      io.to('user:' + currentUserId).emit('new_message', message);
    }
    
    // Ограничиваем историю сообщений (последние 1000)
    if (messages.length > 1000) {
      messages = messages.slice(-1000);
    }
  });
  
  // Поиск
  socket.on('search', (query) => {
    const searchQuery = query.toLowerCase().trim();
    if (searchQuery.length < 2) {
      socket.emit('search_results', { channels: [], users: [], messages: [] });
      return;
    }
    
    const results = {
      channels: Array.from(channels.values())
        .filter(c => 
          c.name.toLowerCase().includes(searchQuery) ||
          c.description.toLowerCase().includes(searchQuery)
        )
        .slice(0, 10),
      users: Array.from(users.values())
        .filter(u => 
          u.id !== currentUserId && 
          u.username.toLowerCase().includes(searchQuery)
        )
        .slice(0, 10),
      messages: messages
        .filter(m => 
          m.text.toLowerCase().includes(searchQuery) &&
          ((m.type === 'channel' && users.get(currentUserId)?.channels.includes(m.channelId)) ||
           (m.type === 'private' && (m.from === currentUserId || m.to === currentUserId)))
        )
        .slice(-10)
    };
    socket.emit('search_results', results);
  });
  
  // Обновление профиля
  socket.on('update_profile', (data) => {
    const user = users.get(currentUserId);
    if (user) {
      if (data.avatar && data.avatar !== user.avatar) user.avatar = data.avatar;
      if (data.bio !== undefined) user.bio = data.bio.substring(0, 200);
      if (data.status) user.status = data.status;
      
      io.emit('profile_updated', {
        userId: currentUserId,
        avatar: user.avatar,
        bio: user.bio,
        status: user.status,
        username: user.username
      });
      
      socket.emit('profile_updated_success', {
        avatar: user.avatar,
        bio: user.bio,
        status: user.status
      });
    }
  });
  
  // Получение истории сообщений канала
  socket.on('get_channel_messages', (channelId) => {
    const channelMessages = messages.filter(m => 
      m.type === 'channel' && m.channelId === channelId
    ).slice(-100);
    socket.emit('channel_messages', { channelId, messages: channelMessages });
  });
  
  // Получение истории личных сообщений
  socket.on('get_private_messages', (userId) => {
    const privateMessages = messages.filter(m => 
      m.type === 'private' && 
      ((m.from === currentUserId && m.to === userId) ||
       (m.from === userId && m.to === currentUserId))
    ).slice(-100);
    socket.emit('private_messages', { userId, messages: privateMessages });
  });
  
  // Печатает...
  socket.on('typing', (data) => {
    if (data.type === 'private' && data.to) {
      socket.to('user:' + data.to).emit('user_typing', {
        from: currentUserId,
        fromName: users.get(currentUserId)?.username
      });
    }
  });
  
  socket.on('disconnect', () => {
    if (currentUserId) {
      const user = users.get(currentUserId);
      if (user) {
        user.status = 'offline';
        user.lastSeen = new Date();
        io.emit('user_status', { userId: currentUserId, status: 'offline' });
        console.log(`👋 Пользователь ${user.username} отключился`);
      }
    }
  });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
  console.log(`\n🚀 Сервер запущен на порту ${PORT}`);
  console.log(`📱 Откройте в браузере: http://localhost:${PORT}`);
  console.log(`\n✨ Telegram Clone готов к использованию!\n`);
});