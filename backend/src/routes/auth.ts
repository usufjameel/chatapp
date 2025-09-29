import { Hono } from 'hono';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

const auth = new Hono();

auth.post('/register', async (c) => {
  try {
    const { name, username, email, password } = await c.req.json();
    
    const existingUser = await User.findOne({ $or: [{ email }, { username }] });
    if (existingUser) {
      return c.json({ error: 'User already exists' }, 400);
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ name, username, email, password: hashedPassword });
    await user.save();

    const token = jwt.sign({ userId: user._id, username }, process.env.JWT_SECRET || 'secret');
    return c.json({ token, username });
  } catch (error) {
    return c.json({ error: 'Registration failed' }, 500);
  }
});

auth.post('/login', async (c) => {
  try {
    const { email, password } = await c.req.json();
    
    const user = await User.findOne({ email });
    if (!user || !await bcrypt.compare(password, user.password)) {
      return c.json({ error: 'Invalid credentials' }, 401);
    }

    // Update online status on login
    await User.findByIdAndUpdate(user._id, {
      isOnline: true,
      lastActivity: new Date()
    });

    const token = jwt.sign({ userId: user._id, username: user.username }, process.env.JWT_SECRET || 'secret');
    return c.json({ token, username: user.username });
  } catch (error) {
    return c.json({ error: 'Login failed' }, 500);
  }
});

export default auth;