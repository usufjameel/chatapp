# ChatApp - Real-time Messaging

A modern real-time chat application built with Next.js, Hono, Socket.IO, and MongoDB featuring one-to-one messaging, user profiles, and real-time online status.

## ✨ Features

### Frontend Features
- **User Authentication**: Login/Register with JWT tokens
- **Real-time Chat Interface**: One-to-one messaging with Socket.IO
- **User Search**: Find users by name, username, or email
- **Online Status**: Real-time online/offline indicators
- **Message History**: Persistent chat history with timestamps
- **Unread Messages**: Badge counters for unread messages
- **Auto-select Chat**: Automatically opens first conversation
- **Profile Management**: Update name and email
- **Logout Confirmation**: Modal dialog for logout confirmation
- **Responsive Design**: Mobile-friendly with Tailwind CSS
- **Modern UI**: shadcn/ui components with clean design
- **Date Separators**: Today/Yesterday/Date labels in chat
- **WhatsApp-style Bubbles**: Message styling with timestamps
- **Random Avatars**: Colorful avatar fallbacks with initials

### Backend Features
- **JWT Authentication**: Secure user authentication
- **Real-time Messaging**: Socket.IO for instant messaging
- **User Management**: Registration, login, profile updates
- **Online Status Tracking**: Database-based with auto-offline
- **Message Persistence**: MongoDB storage for chat history
- **User Search API**: Search users across multiple fields
- **Conversation API**: Fetch chat history and conversations
- **Activity Tracking**: User activity monitoring
- **Socket Events**: Join, message, status change broadcasting
- **Auto-cleanup**: Users go offline after 1 minute inactivity

## 🛠 Tech Stack

- **Frontend**: Next.js 15, React 19, TypeScript, Tailwind CSS, Socket.IO Client, shadcn/ui, Radix UI
- **Backend**: Hono, Socket.IO, Node.js 20, TypeScript, Mongoose
- **Database**: MongoDB with authentication
- **Deployment**: Docker & Docker Compose with multi-stage builds

## 🚀 Quick Start

### Using Docker (Recommended)

1. **Clone and navigate to the project:**
   ```bash
   git clone <repository-url>
   cd chat-app
   ```

2. **Start all services:**
   ```bash
   docker-compose up --build -d
   ```

3. **Access the application:**
   - **Frontend**: http://localhost:3000
   - **Backend API**: http://localhost:3001
   - **MongoDB**: localhost:27017

### Docker Commands

```bash
# Start all services in background
docker-compose up -d

# Build and start services
docker-compose up --build

# Stop all services
docker-compose down

# View logs
docker-compose logs -f

# Rebuild specific service
docker-compose up --build frontend
docker-compose up --build backend

# Remove all containers and volumes
docker-compose down -v
```

## 💻 Development

### Backend Development
```bash
cd backend
npm install          # Install dependencies
npm run dev          # Start development server (port 3001)
npm run build        # Build TypeScript
npm start            # Start production server
npm run lint         # Run ESLint
```

### Frontend Development
```bash
cd frontend
npm install          # Install dependencies
npm run dev          # Start development server (port 3000)
npm run build        # Build for production
npm start            # Start production server
npm run lint         # Run ESLint
```

## 🔧 Environment Variables

### Backend (.env)
Create `backend/.env` file:
```env
# Database Configuration
MONGODB_URI=mongodb://admin:password@localhost:27017/chatapp?authSource=admin

# JWT Configuration
JWT_SECRET=your-super-secret-jwt-key-change-in-production

# Server Configuration (optional)
PORT=3001
NODE_ENV=development
```

### Frontend (.env.local)
Create `frontend/.env.local` file:
```env
# API Configuration
NEXT_PUBLIC_API_URL=http://localhost:3001

# Next.js Configuration (optional)
NEXT_PUBLIC_APP_NAME=ChatApp
```

### Docker Environment
The `docker-compose.yml` includes default environment variables:
- MongoDB: `admin/password`
- JWT Secret: `your-secret-key` (change in production)
- Ports: Frontend (3000), Backend (3001), MongoDB (27017)

## 📡 API Endpoints

### Authentication
- `POST /api/auth/register` - User registration (name, username, email, password)
- `POST /api/auth/login` - User login (username/email, password)

### Users
- `GET /api/users/search/:query` - Search users by name, username, or email
- `PUT /api/users/:username` - Update user profile (name, email)
- `POST /api/users/:username/online` - Update online status

### Messages & Conversations
- `GET /api/conversations/:username` - Get user's conversations
- `GET /api/messages/:user1/:user2` - Get chat history between two users

## 🔌 Socket Events

### Client to Server
- `join` - User joins chat room
- `send_message` - Send a message to another user
- `activity` - Track user activity (heartbeat)
- `user_logout` - User explicitly logs out

### Server to Client
- `receive_message` - Receive a new message
- `user_joined` - User came online
- `user_left` - User went offline
- `online_users` - List of currently online users
- `user_status_changed` - Real-time online status updates

## 🐳 Docker Services

### Services Configuration
- **mongodb**: MongoDB 7.0 with authentication
  - Port: 27017
  - Database: `chatapp`
  - Credentials: `admin/password`

- **backend**: Hono API server with Socket.IO
  - Port: 3001
  - Node.js 20 Alpine
  - Multi-stage build for optimization

- **frontend**: Next.js application
  - Port: 3000
  - Node.js 20 Alpine
  - Standalone output for production

## 🔐 Default Credentials

**MongoDB Database:**
- Username: `admin`
- Password: `password`
- Database: `chatapp`

**JWT Secret:**
- Default: `your-secret-key`
- ⚠️ **Important**: Change in production!

## 📱 Usage

1. **Register**: Create account with name, username, email, password
2. **Login**: Sign in with username/email and password
3. **Search Users**: Find other users to start conversations
4. **Chat**: Send real-time messages with online status
5. **Profile**: Update your name and email in profile settings
6. **Auto-features**: First chat auto-selected, real-time status updates

## 🏗 Project Structure

```
chat-app/
├── backend/                 # Hono API server
│   ├── src/
│   │   ├── models/         # MongoDB schemas
│   │   ├── routes/         # API routes
│   │   └── index.ts        # Main server file
│   └── package.json
├── frontend/               # Next.js application
│   ├── src/
│   │   ├── app/           # App router pages
│   │   ├── components/    # UI components
│   │   └── lib/           # Utilities
│   └── package.json
└── docker-compose.yml      # Docker services
```