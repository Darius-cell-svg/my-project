const express = require('express');
const { z } = require('zod');
const prisma = require('../prisma');
const auth = require('../middleware/auth');
const { requireOwner } = require('../middleware/rbac');
const { validate } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(auth);

const projectSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
});

const updateSchema = projectSchema.partial();

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().optional(),
  sortBy: z.enum(['createdAt', 'title']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * @swagger
 * /api/projects:
 *   get:
 *     tags: [Projects]
 *     summary: Список проектов (своих; ADMIN — все)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10 } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: sortBy, schema: { type: string, enum: [createdAt, title] } }
 *       - { in: query, name: order, schema: { type: string, enum: [asc, desc] } }
 *     responses:
 *       200:
 *         description: Пагинированный список
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/PaginatedProjects' }
 *       401: { description: Не авторизован }
 */
router.get('/', validate(listQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, search, sortBy, order } = req.query;
    const where = {
      ...(req.user.role !== 'ADMIN' && { ownerId: req.user.id }),
      ...(search && { title: { contains: search, mode: 'insensitive' } }),
    };

    const [items, total] = await Promise.all([
      prisma.project.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: order },
        include: { _count: { select: { tasks: true } } },
      }),
      prisma.project.count({ where }),
    ]);

    res.json({
      success: true,
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/projects:
 *   post:
 *     tags: [Projects]
 *     summary: Создать проект
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProjectInput' }
 *     responses:
 *       201:
 *         description: Создан
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ProjectResponse' }
 *       401: { description: Не авторизован }
 *       422: { description: Валидация }
 */
router.post('/', validate(projectSchema), async (req, res, next) => {
  try {
    const project = await prisma.project.create({
      data: { ...req.body, ownerId: req.user.id },
    });
    res.status(201).json({ success: true, data: project });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/projects/{id}:
 *   get:
 *     tags: [Projects]
 *     summary: Получить проект (владелец или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: OK
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/ProjectResponse' }
 *       401: { description: Не авторизован }
 *       403: { description: Не владелец }
 *       404: { description: Не найден }
 */
router.get('/:id', async (req, res, next) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        tasks: true,
        owner: { select: { id: true, email: true, name: true } },
      },
    });
    if (!project) throw new AppError(404, 'Project not found');
    if (project.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'Forbidden: not the owner');
    }
    res.json({ success: true, data: project });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/projects/{id}:
 *   patch:
 *     tags: [Projects]
 *     summary: Обновить проект (владелец или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProjectInput' }
 *     responses:
 *       200: { description: Обновлён }
 *       401: { description: Не авторизован }
 *       403: { description: Не владелец }
 *       404: { description: Не найден }
 *       422: { description: Валидация }
 */
router.patch(
  '/:id',
  validate(updateSchema),
  requireOwner((req) => prisma.project.findUnique({ where: { id: req.params.id } })),
  async (req, res, next) => {
    try {
      const updated = await prisma.project.update({
        where: { id: req.params.id },
        data: req.body,
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @swagger
 * /api/projects/{id}:
 *   delete:
 *     tags: [Projects]
 *     summary: Удалить проект (владелец или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       204: { description: Удалён }
 *       401: { description: Не авторизован }
 *       403: { description: Не владелец }
 *       404: { description: Не найден }
 */
router.delete(
  '/:id',
  requireOwner((req) => prisma.project.findUnique({ where: { id: req.params.id } })),
  async (req, res, next) => {
    try {
      await prisma.project.delete({ where: { id: req.params.id } });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

module.exports = router;