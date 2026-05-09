const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();

async function main() {
  // Очистка (порядок важен из-за внешних ключей)
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.menuItem.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();

  // Категории
  const categories = await Promise.all([
    prisma.category.create({ data: { name: 'Закуски', sortOrder: 1 } }),
    prisma.category.create({ data: { name: 'Салаты', sortOrder: 2 } }),
    prisma.category.create({ data: { name: 'Супы', sortOrder: 3 } }),
    prisma.category.create({ data: { name: 'Горячее', sortOrder: 4 } }),
    prisma.category.create({ data: { name: 'Десерты', sortOrder: 5 } }),
    prisma.category.create({ data: { name: 'Напитки', sortOrder: 6 } }),
  ]);

  // Блюда
  await prisma.menuItem.createMany({
    data: [
      { categoryId: categories[0].id, name: 'Карпаччо из лосося', price: 580, weight: '120 г', imageUrl: 'https://images.unsplash.com/photo-1553621042-f6e147245754?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Тонко нарезанный лосось с рукколой и пармезаном' },
      { categoryId: categories[0].id, name: 'Ассорти сыров', price: 420, weight: '150 г', imageUrl: 'https://images.unsplash.com/photo-1550547660-d9450f859349?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Дор-блю, бри, пармезан, виноград, орехи' },
      { categoryId: categories[1].id, name: 'Греческий салат', price: 350, weight: '200 г', imageUrl: 'https://images.unsplash.com/photo-1540420773420-3366772f4999?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Помидоры, огурцы, фета, маслины, оливковое масло' },
      { categoryId: categories[1].id, name: 'Цезарь с курицей', price: 390, weight: '220 г', imageUrl: 'https://images.unsplash.com/photo-1550304943-4f24f54ddde9?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Куриное филе, салат ромэн, пармезан, крутоны' },
      { categoryId: categories[2].id, name: 'Борщ со сметаной', price: 320, weight: '300 мл', imageUrl: 'https://images.unsplash.com/photo-1547592180-85f173990554?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Классический борщ с говядиной, сметана' },
      { categoryId: categories[3].id, name: 'Стейк рибай', price: 1200, weight: '250 г', imageUrl: 'https://images.unsplash.com/photo-1600891964092-4316c288032e?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Мраморная говядина с перечным соусом' },
      { categoryId: categories[3].id, name: 'Утиная ножка', price: 780, weight: '200 г', imageUrl: 'https://images.unsplash.com/photo-1432139509613-5c4255815697?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Конфи из утки с яблочным чатни' },
      { categoryId: categories[4].id, name: 'Тирамису', price: 390, weight: '150 г', imageUrl: 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Классический итальянский десерт' },
      { categoryId: categories[5].id, name: 'Лимонад домашний', price: 180, weight: '300 мл', imageUrl: 'https://images.unsplash.com/photo-1523371054106-bbf80586c38c?ixlib=rb-1.2.1&auto=format&fit=crop&w=500&q=80', description: 'Имбирный, мятный, ягодный' },
    ],
  });

  // Пользователи
  const adminPass = await bcrypt.hash('admin123', 10);
  const waiterPass = await bcrypt.hash('waiter123', 10);
  await prisma.user.createMany({
    data: [
      { username: 'admin', passwordHash: adminPass, role: 'admin' },
      { username: 'waiter', passwordHash: waiterPass, role: 'waiter' },
    ],
  });

  console.log('Seed completed');
}

main()
  .catch(console.error)
  .finally(async () => await prisma.$disconnect());