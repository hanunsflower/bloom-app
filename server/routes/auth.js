const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const router = express.Router();

const DEFAULT_CATEGORIES = [
  { name: 'Spiritual', color: '#B497BD', icon: '🌙' },
  { name: 'Health & Fitness', color: '#E8998D', icon: '💪' },
  { name: 'Self-Care', color: '#D98FA3', icon: '🌸' },
  { name: 'Growth', color: '#8FA8BF', icon: '📚' },
  { name: 'Financial', color: '#C9A66B', icon: '💰' },
];

const DEFAULT_HABITS = {
  'Spiritual': [{ name: 'Read Quran', icon: '📖' }, { name: 'Learn something new in deen', icon: '🕌' }, { name: 'Dhikr / dua', icon: '🌿' }],
  'Health & Fitness': [{ name: 'Workout', icon: '🏋' }, { name: 'No junk food', icon: '🥗' }, { name: 'Sleep 7+ hours', icon: '🌙' }, { name: 'Drink enough water', icon: '💧' }],
  'Self-Care': [{ name: 'Self-care time', icon: '🛁' }, { name: 'Skincare routine', icon: '✨' }, { name: 'Gratitude note', icon: '💫' }],
  'Growth': [{ name: 'Read a book', icon: '📕' }, { name: 'Study programming', icon: '💻' }],
  'Financial': [{ name: 'Track spending', icon: '💵' }, { name: 'Save something today', icon: '👛' }],
};

async function seedDefaults(db, userId) {
  for (const cat of DEFAULT_CATEGORIES) {
    const [result] = await db.query(
      'INSERT INTO categories (user_id, name, color, icon) VALUES (?, ?, ?, ?)',
      [userId, cat.name, cat.color, cat.icon]
    );
    const categoryId = result.insertId;
    const habits = DEFAULT_HABITS[cat.name] || [];
    for (const h of habits) {
      await db.query(
        'INSERT INTO habits (user_id, category_id, name, icon) VALUES (?, ?, ?, ?)',
        [userId, categoryId, h.name, h.icon]
      );
    }
  }
}


// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  const { email, password } = req.body;
  const db = req.app.locals.db;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    // Check if user already exists
    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    // Hash the password — never store plain text
    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await db.query(
      'INSERT INTO users (email, password_hash) VALUES (?, ?)',
      [email, passwordHash]
    );

    const token = jwt.sign({ userId: result.insertId }, process.env.JWT_SECRET, { expiresIn: '30d' });

    await seedDefaults(db, result.insertId);
    
    res.status(201).json({ token, email });
  } catch (err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Something went wrong creating your account' });
  }
});


// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const db = req.app.locals.db;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const [rows] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (rows.length === 0) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const user = rows[0];
    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '30d' });
    res.json({ token, email: user.email });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Something went wrong logging in' });
  }
});

module.exports = router;