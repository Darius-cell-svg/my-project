const express = require('express');
const { z } = require('zod');
const prisma = require('../prisma');
const auth = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(auth);

const taskSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(2000).optional().nullable(),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
  projectId: z.string().uuid(),
  assigneeId: z.string().uuid().optional().nullable(),
});

const updateSchema = taskSchema.partial();

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional(),
  projectId: z.string().uuid().optional(),
  assigneeId: z.string().uuid().optional(),
  search: z.string().optional(),
  sortBy: z.enum(['createdAt', 'title', 'status']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

/**
 * @swagger
 * /api/tasks:
 *   get:
 *     tags: [Tasks]
 *     summary: Список задач (фильтры + пагинация)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: query, name: page, schema: { type: integer, default: 1 } }
 *       - { in: query, name: limit, schema: { type: integer, default: 10 } }
 *       - { in: query, name: status, schema: { type: string, enum: [TODO, IN_PROGRESS, DONE] } }
 *       - { in: query, name: projectId, schema: { type: string, format: uuid } }
 *       - { in: query, name: assigneeId, schema: { type: string, format: uuid } }
 *       - { in: query, name: search, schema: { type: string } }
 *       - { in: query, name: sortBy, schema: { type: string, enum: [createdAt, title, status] } }
 *       - { in: query, name: order, schema: { type: string, enum: [asc, desc] } }
 *     responses:
 *       200:
 *         description: Пагинированный список задач
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/PaginatedTasks' }
 *       401: { description: Не авторизован }
 */
router.get('/', validate(listQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { page, limit, status, projectId, assigneeId, search, sortBy, order } = req.query;

    const filters = {
      ...(status && { status }),
      ...(projectId && { projectId }),
      ...(assigneeId && { assigneeId }),
      ...(search && { title: { contains: search, mode: 'insensitive' } }),
    };

    let where = { ...filters };
    if (req.user.role !== 'ADMIN') {
      where = {
        AND: [
          filters,
          {
            OR: [
              { project: { ownerId: req.user.id } },
              { assigneeId: req.user.id },
            ],
          },
        ],
      };
    }

    const [items, total] = await Promise.all([
      prisma.task.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { [sortBy]: order },
        include: {
          project: { select: { id: true, title: true } },
          assignee: { select: { id: true, email: true, name: true } },
        },
      }),
      prisma.task.count({ where }),
    ]);

    res.json({
      success: true,
      data: items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 0 },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/tasks:
 *   post:
 *     tags: [Tasks]
 *     summary: Создать задачу (владелец проекта или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/TaskInput' }
 *     responses:
 *       201: { description: Создана }
 *       401: { description: Не авторизован }
 *       403: { description: Не владелец проекта }
 *       404: { description: Проект не найден }
 *       422: { description: Валидация }
 */
router.post('/', validate(taskSchema), async (req, res, next) => {
  try {
    const project = await prisma.project.findUnique({ where: { id: req.body.projectId } });
    if (!project) throw new AppError(404, 'Project not found');
    if (project.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'You cannot add tasks to this project');
    }
    const task = await prisma.task.create({ data: req.body });
    res.status(201).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   get:
 *     tags: [Tasks]
 *     summary: Получить задачу (владелец проекта, assignee или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: OK }
 *       401: { description: Не авторизован }
 *       403: { description: Нет доступа }
 *       404: { description: Не найдена }
 */
router.get('/:id', async (req, res, next) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: {
        project: { select: { id: true, title: true, ownerId: true } },
        assignee: { select: { id: true, email: true, name: true } },
      },
    });
    if (!task) throw new AppError(404, 'Task not found');
    const isOwner = task.project.ownerId === req.user.id;
    const isAssignee = task.assigneeId === req.user.id;
    if (!isOwner && !isAssignee && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'Forbidden');
    }
    res.json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   patch:
 *     tags: [Tasks]
 *     summary: Обновить задачу (владелец проекта, assignee или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/TaskInput' }
 *     responses:
 *       200: { description: Обновлена }
 *       401: { description: Не авторизован }
 *       403: { description: Нет доступа }
 *       404: { description: Не найдена }
 *       422: { description: Валидация }
 */
router.patch('/:id', validate(updateSchema), async (req, res, next) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });
    if (!task) throw new AppError(404, 'Task not found');
    const isOwner = task.project.ownerId === req.user.id;
    const isAssignee = task.assigneeId === req.user.id;
    if (!isOwner && !isAssignee && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'Forbidden');
    }
    const updated = await prisma.task.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
});

/**
 * @swagger
 * /api/tasks/{id}:
 *   delete:
 *     tags: [Tasks]
 *     summary: Удалить задачу (владелец проекта или ADMIN)
 *     security: [{ bearerAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       204: { description: Удалена }
 *       401: { description: Не авторизован }
 *       403: { description: Нет доступа }
 *       404: { description: Не найдена }
 */
router.delete('/:id', async (req, res, next) => {
  try {
    const task = await prisma.task.findUnique({
      where: { id: req.params.id },
      include: { project: true },
    });
    if (!task) throw new AppError(404, 'Task not found');
    if (task.project.ownerId !== req.user.id && req.user.role !== 'ADMIN') {
      throw new AppError(403, 'Forbidden: only project owner or admin can delete');
    }
    await prisma.task.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;