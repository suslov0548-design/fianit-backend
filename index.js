require('dotenv').config();
const axios = require('axios');
const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const prisma = new PrismaClient();
const app = express();
app.use(express.json());
app.use(cors({
  origin: 'https://github.com/suslov0548-design'  // ← впишите свой логин на GitHub
}));

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey123';

// Аутентификация
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user) return res.status(401).json({ error: 'Неверные данные' });
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Неверные данные' });
    const token = jwt.sign({ userId: user.id, role: user.role }, JWT_SECRET, { expiresIn: '1d' });
    res.json({ token, role: user.role });
  } catch (err) {
    res.status(500).json({ error: 'Ошибка сервера' });
  }
});

// Middleware проверки токена
function authMiddleware(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'Нет токена' });
  const token = header.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch {
    res.status(401).json({ error: 'Неверный токен' });
  }
}

// Публичные маршруты
app.get('/api/menu', async (req, res) => {
  const { category } = req.query;
  const where = { isAvailable: true };
  if (category && category !== 'all') {
    where.category = { name: category };
  }
  try {
    const menu = await prisma.menuItem.findMany({
      where,
      include: { category: true },
    });
    res.json(menu);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка загрузки меню' });
  }
});

app.post('/api/orders', async (req, res) => {
  const { guestName, guestPhone, guestEmail, plannedVisit, items } = req.body;
  if (!guestName || !guestPhone || !items || items.length === 0) {
    return res.status(400).json({ error: 'Имя, телефон и позиции обязательны' });
  }
  const phoneRegex = /^\+7\d{10}$/;
  if (!phoneRegex.test(guestPhone)) {
    return res.status(400).json({ error: 'Телефон должен быть в формате +7XXXXXXXXXX' });
  }
  try {
    const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const order = await prisma.order.create({
      data: {
        guestName,
        guestPhone,
        guestEmail,
        plannedVisit: plannedVisit ? new Date(plannedVisit) : null,
        totalAmount: total,
        status: 'new',
        orderItems: {
          create: items.map(i => ({
            menuItemId: i.menuItemId,
            quantity: i.quantity,
            specialRequest: i.specialRequest || '',
            price: i.price,
          })),
        },
      },
      include: { orderItems: { include: { menuItem: true } } },
    });

    // Отправка уведомления в Telegram
    const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
    const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;
    if (TELEGRAM_TOKEN && TELEGRAM_CHAT_ID) {
      const itemsList = order.orderItems.map(oi => `– ${oi.menuItem.name} x${oi.quantity} = ${oi.price} ₽`).join('\n');
      const text = `🛎 *Новый заказ №${order.id}*\n\n` +
                   `👤 Имя: ${guestName}\n` +
                   `📞 Телефон: ${guestPhone}\n` +
                   `💵 Сумма: ${total} ₽\n\n` +
                   `📋 *Состав:*\n${itemsList}\n\n` +
                   `🕒 Дата: ${new Date(order.createdAt).toLocaleString('ru-RU')}`;
      try {
        await axios.post(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
          chat_id: TELEGRAM_CHAT_ID,
          text: text,
          parse_mode: 'Markdown'
        });
      } catch (tgError) {
        console.error('Ошибка отправки в Telegram:', tgError.message);
        // не ломаем основной ответ, просто логируем
      }
    }

    res.status(201).json(order);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Ошибка создания заказа' });
  }
});

// Приватные маршруты (только для авторизованных)
app.get('/api/orders', authMiddleware, async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      include: { orderItems: { include: { menuItem: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка загрузки заказов' });
  }
});

app.put('/api/orders/:id', authMiddleware, async (req, res) => {
  const id = parseInt(req.params.id);
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: 'Укажите статус' });
  try {
    const order = await prisma.order.update({
      where: { id },
      data: { status },
    });
    res.json(order);
  } catch (err) {
    res.status(500).json({ error: 'Ошибка обновления заказа' });
  }
});
// Категории (CRUD)
app.get('/api/categories', authMiddleware, async (req, res) => {
  const cats = await prisma.category.findMany({ orderBy: { sortOrder: 'asc' } });
  res.json(cats);
});
app.post('/api/categories', authMiddleware, async (req, res) => {
  const { name, sortOrder } = req.body;
  const cat = await prisma.category.create({ data: { name, sortOrder } });
  res.status(201).json(cat);
});
app.put('/api/categories/:id', authMiddleware, async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, sortOrder } = req.body;
  const cat = await prisma.category.update({ where: { id }, data: { name, sortOrder } });
  res.json(cat);
});
app.delete('/api/categories/:id', authMiddleware, async (req, res) => {
  const id = parseInt(req.params.id);
  await prisma.category.delete({ where: { id } });
  res.json({ success: true });
});

// Блюда (CRUD) – дополнительно к существующему GET /api/menu
app.post('/api/menu', authMiddleware, async (req, res) => {
  const { name, price, description, weight, imageUrl, categoryId } = req.body;
  const item = await prisma.menuItem.create({
    data: { name, price, description, weight, imageUrl, categoryId }
  });
  res.status(201).json(item);
});
app.put('/api/menu/:id', authMiddleware, async (req, res) => {
  const id = parseInt(req.params.id);
  const { name, price, description, weight, imageUrl, categoryId } = req.body;
  const item = await prisma.menuItem.update({
    where: { id },
    data: { name, price, description, weight, imageUrl, categoryId }
  });
  res.json(item);
});
app.delete('/api/menu/:id', authMiddleware, async (req, res) => {
  const id = parseInt(req.params.id);
  await prisma.menuItem.delete({ where: { id } });
  res.json({ success: true });
});

// Запуск
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});