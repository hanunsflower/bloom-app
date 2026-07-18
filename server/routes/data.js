const express = require('express');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();
router.use(authMiddleware); // every route below requires a valid login

// GET /api/data — everything this user needs to render the app
router.get('/', async (req, res) => {
  const db = req.app.locals.db;
  const userId = req.userId;

  try {
    const [categories] = await db.query(
      'SELECT id, name, color, icon FROM categories WHERE user_id = ? ORDER BY sort_order, id',
      [userId]
    );
    const [habits] = await db.query(
      'SELECT id, category_id AS categoryId, name, icon FROM habits WHERE user_id = ?',
      [userId]
    );
    const [logs] = await db.query(
      'SELECT habit_id AS habitId, log_date AS logDate FROM habit_logs WHERE user_id = ?',
      [userId]
    );

    res.json({ categories, habits, logs });
  } catch (err) {
    console.error('Fetch data error:', err);
    res.status(500).json({ error: 'Could not load your data' });
  }
});

// POST /api/data/categories — create a category
router.post('/categories', async (req, res) => {
  const db = req.app.locals.db;
  const { name, color, icon } = req.body;
  if (!name || !color) return res.status(400).json({ error: 'Name and color are required' });

  try {
    const [result] = await db.query(
      'INSERT INTO categories (user_id, name, color, icon) VALUES (?, ?, ?, ?)',
      [req.userId, name, color, icon || '🌸']
    );
    res.status(201).json({ id: result.insertId, name, color, icon });
  } catch (err) {
    console.error('Create category error:', err);
    res.status(500).json({ error: 'Could not create category' });
  }
});

// DELETE /api/data/categories/:id
router.delete('/categories/:id', async (req, res) => {
  const db = req.app.locals.db;
  try {
    await db.query('DELETE FROM categories WHERE id = ? AND user_id = ?', [req.params.id, req.userId]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(500).json({ error: 'Could not delete category' });
  }
});

// POST /api/data/habits — create a habit inside a category
router.post('/habits', async (req, res) => {
  const db = req.app.locals.db;
  const { categoryId, name, icon } = req.body;
  if (!categoryId || !name) return res.status(400).json({ error: 'categoryId and name are required' });

  try {
    // Confirm the category actually belongs to this user
    const [owned] = await db.query('SELECT id FROM categories WHERE id = ? AND user_id = ?', [categoryId, req.userId]);
    if (owned.length === 0) return res.status(403).json({ error: 'Category not found' });

    const [result] = await db.query(
      'INSERT INTO habits (user_id, category_id, name, icon) VALUES (?, ?, ?, ?)',
      [req.userId, categoryId, name, icon || '⭐']
    );
    res.status(201).json({ id: result.insertId, categoryId, name, icon });
  } catch (err) {
    console.error('Create habit error:', err);
    res.status(500).json({ error: 'Could not create habit' });
  }
});

// DELETE /api/data/habits/:id
router.delete('/habits/:id', async (req, res) => {
  const db = req.app.locals.db;
  try {
    await db.query('DELETE FROM habits WHERE id = ? AND user_id = ?', [req.params.id, req.userId]);
    res.json({ success: true });
  } catch (err) {
    console.error('Delete habit error:', err);
    res.status(500).json({ error: 'Could not delete habit' });
  }
});

// POST /api/data/logs/toggle — check/uncheck a habit for a given date
router.post('/logs/toggle', async (req, res) => {
  const db = req.app.locals.db;
  const { habitId, date } = req.body;
  if (!habitId || !date) return res.status(400).json({ error: 'habitId and date are required' });

  try {
    const [existing] = await db.query(
      'SELECT id FROM habit_logs WHERE habit_id = ? AND log_date = ? AND user_id = ?',
      [habitId, date, req.userId]
    );

    if (existing.length > 0) {
      await db.query('DELETE FROM habit_logs WHERE id = ?', [existing[0].id]);
      return res.json({ checked: false });
    } else {
      await db.query(
        'INSERT INTO habit_logs (user_id, habit_id, log_date) VALUES (?, ?, ?)',
        [req.userId, habitId, date]
      );
      return res.json({ checked: true });
    }
  } catch (err) {
    console.error('Toggle log error:', err);
    res.status(500).json({ error: 'Could not update log' });
  }
});

module.exports = router;