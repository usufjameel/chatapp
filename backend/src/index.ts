import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { Server, Socket } from 'socket.io';
import mongoose from 'mongoose';
import { cors } from 'hono/cors';
import auth from './routes/auth.js';
import { Message } from './models/Message.js';
import { User } from './models/User.js';

interface SocketWithUsername extends Socket {
  username?: string;
}

const app = new Hono();

app.use('/*', cors({
  origin: '*',
  credentials: true,
}));

app.route('/api/auth', auth);

app.get('/api/users/search/:query', async (c) => {
  try {
    const { query } = c.req.param();
    const users = await User.find(
      { 
        $or: [
          { name: { $regex: query, $options: 'i' } },
          { username: { $regex: query, $options: 'i' } },
          { email: { $regex: query, $options: 'i' } }
        ]
      },
      'name username email isOnline'
    ).limit(10);
    return c.json(users);
  } catch (error) {
    return c.json({ error: 'Failed to search users' }, 500);
  }
});

app.get('/api/conversations/:username', async (c) => {
  try {
    const { username } = c.req.param();
    const conversations = await Message.aggregate([
      {
        $match: {
          $or: [{ sender: username }, { receiver: username }]
        }
      },
      {
        $group: {
          _id: {
            $cond: [
              { $eq: ['$sender', username] },
              '$receiver',
              '$sender'
            ]
          },
          lastMessage: { $last: '$message' },
          lastTimestamp: { $last: '$timestamp' }
        }
      },
      { $sort: { lastTimestamp: -1 } }
    ]);
    return c.json(conversations);
  } catch (error) {
    return c.json({ error: 'Failed to fetch conversations' }, 500);
  }
});

app.get('/api/messages/:user1/:user2', async (c) => {
  try {
    const { user1, user2 } = c.req.param();
    const messages = await Message.find({
      $or: [
        { sender: user1, receiver: user2 },
        { sender: user2, receiver: user1 }
      ]
    }).sort({ timestamp: 1 }).limit(100);
    return c.json(messages);
  } catch (error) {
    return c.json({ error: 'Failed to fetch messages' }, 500);
  }
});

app.post('/api/users/:username/online', async (c) => {
  try {
    const { username } = c.req.param();
    const { isOnline } = await c.req.json();
    
    const user = await User.findOneAndUpdate(
      { username },
      { isOnline, lastActivity: new Date() },
      { new: true }
    );
    
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    // Broadcast status change to all connected clients
    io.emit('user_status_changed', { username, isOnline });
    
    console.log(`API: Updated ${username} online status to ${isOnline}`);
    return c.json({ success: true, isOnline: user.isOnline });
  } catch (error) {
    return c.json({ error: 'Failed to update online status' }, 500);
  }
});

app.put('/api/users/:username', async (c) => {
  try {
    const { username } = c.req.param();
    const { name, email } = await c.req.json();
    
    const user = await User.findOneAndUpdate(
      { username },
      { name, email },
      { new: true }
    );
    
    if (!user) {
      return c.json({ error: 'User not found' }, 404);
    }
    
    return c.json({ success: true, user });
  } catch (error) {
    return c.json({ error: 'Failed to update profile' }, 500);
  }
});

const server = serve({
  fetch: app.fetch,
  port: 3001,
});

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Auto-offline users after 1 minute of inactivity
setInterval(async () => {
  try {
    const oneMinuteAgo = new Date(Date.now() - 60000);
    const usersToOffline = await User.find(
      { isOnline: true, lastActivity: { $lt: oneMinuteAgo } },
      'username'
    );
    
    if (usersToOffline.length > 0) {
      await User.updateMany(
        { isOnline: true, lastActivity: { $lt: oneMinuteAgo } },
        { isOnline: false }
      );
      
      // Broadcast status changes for auto-offlined users
      usersToOffline.forEach(user => {
        io.emit('user_status_changed', { username: user.username, isOnline: false });
      });
    }
  } catch (error) {
    console.error('Error updating offline users:', error);
  }
}, 30000); // Check every 30 seconds

io.on('connection', (socket: SocketWithUsername) => {
  console.log('User connected:', socket.id);

  socket.on('join', async (username: string) => {
    try {
      socket.username = username;
      
      // Check if user exists first
      const userExists = await User.findOne({ username });
      if (!userExists) {
        console.error(`User ${username} not found in database`);
        return;
      }
      
      // Update user status to online
      const updateResult = await User.findOneAndUpdate(
        { username },
        { isOnline: true, lastActivity: new Date() },
        { new: true, upsert: false }
      );
      
      console.log(`Updated user ${username} online status:`, updateResult?.isOnline);
      
      // Get all online users from database
      const onlineUsers = await User.find({ isOnline: true }, 'username');
      const onlineUsernames = onlineUsers.map(u => u.username);
      
      socket.broadcast.emit('user_joined', username);
      socket.emit('online_users', onlineUsernames);
      
      // Broadcast status change to all clients
      io.emit('user_status_changed', { username, isOnline: true });
      
      console.log(`User ${username} joined. Online users:`, onlineUsernames);
    } catch (error) {
      console.error('Error in join event:', error);
    }
  });

  socket.on('send_message', async (data: { sender: string; receiver: string; message: string }) => {
    try {
      console.log('Received message:', data);
      const message = new Message({
        sender: data.sender,
        receiver: data.receiver,
        message: data.message,
      });
      await message.save();
      console.log('Message saved:', message);
      
      // Send to both sender and receiver
      io.emit('receive_message', {
        sender: data.sender,
        receiver: data.receiver,
        message: data.message,
        timestamp: message.timestamp,
      });
      console.log('Message emitted to clients');
    } catch (error) {
      console.error('Error saving message:', error);
    }
  });

  socket.on('user_logout', async (username: string) => {
    try {
      const userExists = await User.findOne({ username });
      if (!userExists) {
        console.error(`User ${username} not found for logout`);
        return;
      }
      
      const updateResult = await User.findOneAndUpdate(
        { username },
        { isOnline: false },
        { new: true, upsert: false }
      );
      console.log(`Updated user ${username} offline status:`, updateResult?.isOnline);
      socket.broadcast.emit('user_left', username);
      
      // Broadcast status change to all clients
      io.emit('user_status_changed', { username, isOnline: false });
      
      console.log(`User ${username} logged out`);
    } catch (error) {
      console.error('Error in logout event:', error);
    }
  });

  socket.on('activity', async (username: string) => {
    try {
      await User.findOneAndUpdate(
        { username },
        { lastActivity: new Date() }
      );
    } catch (error) {
      console.error('Error updating activity:', error);
    }
  });

  socket.on('disconnect', async () => {
    if (socket.username) {
      try {
        const userExists = await User.findOne({ username: socket.username });
        if (!userExists) {
          console.error(`User ${socket.username} not found for disconnect`);
          return;
        }
        
        const updateResult = await User.findOneAndUpdate(
          { username: socket.username },
          { isOnline: false },
          { new: true, upsert: false }
        );
        console.log(`Updated user ${socket.username} offline status on disconnect:`, updateResult?.isOnline);
        socket.broadcast.emit('user_left', socket.username);
        
        // Broadcast status change to all clients
        io.emit('user_status_changed', { username: socket.username, isOnline: false });
        
        console.log(`User ${socket.username} disconnected`);
      } catch (error) {
        console.error('Error in disconnect event:', error);
      }
    }
    console.log('Socket disconnected:', socket.id);
  });
});

mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/chatapp')
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

console.log('Server running on port 3001');