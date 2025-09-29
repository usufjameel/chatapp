"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

import { Search, Send, LogOut, MessageCircle, User } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import socket from "@/lib/socket";
import axios from "axios";

interface Message {
  sender: string;
  receiver: string;
  message: string;
  timestamp: string;
}

interface User {
  _id: string;
  name: string;
  username: string;
  email: string;
  isOnline?: boolean;
}

interface Conversation {
  _id: string;
  lastMessage: string;
  lastTimestamp: string;
}

export default function DashboardPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [selectedUserDetails, setSelectedUserDetails] = useState<User | null>(null);
  const [userCache, setUserCache] = useState<Map<string, User>>(new Map());
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [unreadCounts, setUnreadCounts] = useState<Map<string, number>>(new Map());
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [readMessages, setReadMessages] = useState<Set<string>>(new Set());
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Check if user is logged in
    const storedUsername = localStorage.getItem("username");
    const token = localStorage.getItem("token");

    if (!storedUsername || !token) {
      router.push("/login");
      return;
    }

    setUsername(storedUsername);
    
    // Connect socket and setup listeners
    if (!socket.connected) {
      socket.connect();
    }
    
    loadConversations(storedUsername);

    // Set online status via API
    axios.post(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"}/api/users/${storedUsername}/online`, {
      isOnline: true
    }).catch(error => console.error('Failed to set online status:', error));

    socket.emit("join", storedUsername);

    socket.on("receive_message", (data: Message) => {
      // Always update conversations first
      loadConversations(storedUsername);
      
      // If message is for current chat, add to messages
      if (
        (data.sender === storedUsername && data.receiver === selectedUser) ||
        (data.sender === selectedUser && data.receiver === storedUsername)
      ) {
        setMessages((prev) => [...prev, data]);
        // Mark message as read if it's from the other user
        if (data.sender === selectedUser) {
          setReadMessages(prev => new Set(prev.add(`${data.sender}-${data.timestamp}`)));
        }
      }
      
      // Handle unread counts for incoming messages
      if (data.receiver === storedUsername && data.sender !== selectedUser) {
        setUnreadCounts(prev => {
          const newCounts = new Map(prev);
          const currentCount = newCounts.get(data.sender) || 0;
          newCounts.set(data.sender, currentCount + 1);
          return newCounts;
        });
      }
    });

    socket.on("user_joined", (joinedUser: string) => {
      console.log('User joined:', joinedUser);
      setOnlineUsers(prev => new Set(prev.add(joinedUser)));
      // Refresh user details if it's the selected user
      if (joinedUser === selectedUser) {
        getUserDetails(joinedUser, true).then(details => {
          if (details) setSelectedUserDetails(details);
        });
      }
    });

    socket.on("user_left", (leftUser: string) => {
      console.log('User left:', leftUser);
      setOnlineUsers(prev => {
        const newSet = new Set(prev);
        newSet.delete(leftUser);
        return newSet;
      });
      // Refresh user details if it's the selected user
      if (leftUser === selectedUser) {
        getUserDetails(leftUser, true).then(details => {
          if (details) setSelectedUserDetails(details);
        });
      }
    });

    socket.on("online_users", (users: string[]) => {
      console.log('Online users:', users);
      setOnlineUsers(new Set(users));
    });

    socket.on("user_status_changed", (data: { username: string; isOnline: boolean }) => {
      console.log('User status changed:', data);
      // Update online users set
      setOnlineUsers(prev => {
        const newSet = new Set(prev);
        if (data.isOnline) {
          newSet.add(data.username);
        } else {
          newSet.delete(data.username);
        }
        return newSet;
      });
      
      // Update user cache with new online status
      setUserCache(prev => {
        const newCache = new Map(prev);
        const existingUser = newCache.get(data.username);
        if (existingUser) {
          newCache.set(data.username, { ...existingUser, isOnline: data.isOnline });
        }
        return newCache;
      });
      
      // Update selected user details if it's the current chat
      if (selectedUser === data.username && selectedUserDetails) {
        setSelectedUserDetails(prev => prev ? { ...prev, isOnline: data.isOnline } : null);
      }
    });

    return () => {
      socket.off("receive_message");
      socket.off("user_joined");
      socket.off("user_left");
      socket.off("online_users");
      socket.off("user_status_changed");
    };
  }, [selectedUser, router]);

  const loadConversations = async (currentUsername: string) => {
    try {
      const response = await axios.get(
        `${
          process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"
        }/api/conversations/${currentUsername}`
      );
      setConversations(response.data);
      
      // Auto-select first chat if no chat is selected and conversations exist
      if (!selectedUser && response.data.length > 0) {
        startChat(response.data[0]._id);
      }
      
      // Load user details for conversations
      response.data.forEach(async (conv: Conversation) => {
        if (!userCache.has(conv._id)) {
          const userDetails = await getUserDetails(conv._id);
          if (userDetails) {
            setUserCache(prev => new Map(prev.set(conv._id, userDetails)));
          }
        }
      });
    } catch (error) {
      console.error("Failed to load conversations:", error);
    }
  };

  const searchUsers = useCallback(
    async (query: string) => {
      if (query.length < 2) {
        setSearchResults([]);
        return;
      }
      try {
        const response = await axios.get(
          `${
            process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"
          }/api/users/search/${query}`
        );
        setSearchResults(
          response.data.filter((user: User) => user.username !== username)
        );
      } catch (error) {
        console.error("Failed to search users:", error);
      }
    },
    [username]
  );

  const loadMessages = useCallback(async () => {
    try {
      const response = await axios.get(
        `${
          process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"
        }/api/messages/${username}/${selectedUser}`
      );
      setMessages(response.data);
    } catch (error) {
      console.error("Failed to load messages:", error);
    }
  }, [username, selectedUser]);

  useEffect(() => {
    const debounce = setTimeout(() => {
      searchUsers(searchQuery);
    }, 300);
    return () => clearTimeout(debounce);
  }, [searchQuery, searchUsers]);

  useEffect(() => {
    if (selectedUser && username) {
      loadMessages();
      if (!selectedUserDetails || selectedUserDetails.username !== selectedUser) {
        getUserDetails(selectedUser).then(details => {
          if (details) setSelectedUserDetails(details);
        });
      }
    }
  }, [selectedUser, username, loadMessages, selectedUserDetails]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Track user activity
  useEffect(() => {
    if (!username) return;
    
    const trackActivity = () => {
      socket.emit('activity', username);
    };
    
    const events = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'];
    events.forEach(event => {
      document.addEventListener(event, trackActivity, true);
    });
    
    // Send activity every 30 seconds
    const interval = setInterval(trackActivity, 30000);
    
    return () => {
      events.forEach(event => {
        document.removeEventListener(event, trackActivity, true);
      });
      clearInterval(interval);
    };
  }, [username]);

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (newMessage.trim() && selectedUser) {
      socket.emit("send_message", {
        sender: username,
        receiver: selectedUser,
        message: newMessage,
      });
      setNewMessage("");
    }
  };

  const startChat = (user: string, userDetails?: User) => {
    setSelectedUser(user);
    if (userDetails) {
      setSelectedUserDetails(userDetails);
      setUserCache(prev => new Map(prev.set(user, userDetails)));
    }
    // Clear unread count when opening chat
    setUnreadCounts(prev => {
      const newCounts = new Map(prev);
      newCounts.delete(user);
      return newCounts;
    });
    setSearchQuery("");
    setSearchResults([]);
  };

  const getUserDetails = async (username: string, forceRefresh = false) => {
    if (!forceRefresh && userCache.has(username)) {
      return userCache.get(username)!;
    }
    try {
      const response = await axios.get(
        `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"}/api/users/search/${username}`
      );
      const user = response.data.find((u: User) => u.username === username);
      if (user) {
        setUserCache(prev => new Map(prev.set(username, user)));
        return user;
      }
    } catch (error) {
      console.error("Failed to get user details:", error);
    }
    return null;
  };

  const handleLogout = async () => {
    if (username) {
      // Set offline status via API
      try {
        await axios.post(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001"}/api/users/${username}/online`, {
          isOnline: false
        });
      } catch (error) {
        console.error('Failed to set offline status:', error);
      }
      socket.emit("user_logout", username);
    }
    // Clear all state
    setOnlineUsers(new Set());
    setUsername("");
    setSelectedUser("");
    setMessages([]);
    setConversations([]);
    
    localStorage.removeItem("token");
    localStorage.removeItem("username");
    socket.disconnect();
    router.push("/login");
  };

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getRandomColor = (str: string) => {
    const colors = [
      'bg-red-500', 'bg-blue-500', 'bg-green-500', 'bg-yellow-500',
      'bg-purple-500', 'bg-pink-500', 'bg-indigo-500', 'bg-orange-500',
      'bg-teal-500', 'bg-cyan-500', 'bg-lime-500', 'bg-emerald-500'
    ];
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      <header className="bg-card shadow-sm border-b px-6 py-4">
        <div className="flex justify-between items-center gap-4">
          <div className="flex items-center space-x-2">
            <MessageCircle className="h-6 w-6 text-primary" />
            <h1 className="text-xl font-semibold">Chat Dashboard</h1>
          </div>
          <div className="flex-1 max-w-md relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              className="pl-10"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 bg-card border rounded-md shadow-lg mt-1 max-h-60 overflow-y-auto z-10">
                {searchResults.map((user) => (
                  <div
                    key={user._id}
                    className="flex items-center gap-3 p-3 hover:bg-accent cursor-pointer"
                    onClick={() => startChat(user.username, user)}
                  >
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className={`${getRandomColor(user._id)} text-white`}>
                        {getInitials(user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="font-medium truncate">{user.name}</div>
                      <div className="text-sm text-muted-foreground truncate">@{user.username}</div>
                      <div className="text-xs text-muted-foreground truncate">{user.email}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={() => router.push("/profile")} variant="outline" size="sm">
              <User className="h-4 w-4 mr-2" />
              Profile
            </Button>
            <Button onClick={() => setShowLogoutDialog(true)} variant="outline" size="sm">
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar */}
        <div className="w-80 bg-card border-r overflow-y-auto">
          <div className="p-4">
            <h2 className="text-lg font-semibold mb-4">Active Chats</h2>
            <div className="space-y-2">
              {conversations.map((conv) => {
                const cachedUser = userCache.get(conv._id);
                const unreadCount = unreadCounts.get(conv._id) || 0;
                return (
                  <Card
                    key={conv._id}
                    onClick={() => startChat(conv._id)}
                    className={`p-3 cursor-pointer transition-colors relative ${
                      selectedUser === conv._id
                        ? "bg-blue-100 border-blue-600 border-2"
                        : "hover:bg-accent border"
                    }`}
                  >
                    <div className="flex items-center space-x-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className={`${getRandomColor(conv._id)} text-white`}>
                          {cachedUser ? getInitials(cachedUser.name) : getInitials(conv._id)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="font-medium truncate">
                          {cachedUser ? cachedUser.name : conv._id}
                        </div>
                        <div className="text-sm text-muted-foreground truncate">
                          {conv.lastMessage}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(conv.lastTimestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true
                          })}
                        </div>
                      </div>
                      {unreadCount > 0 && (
                        <div className="bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center font-medium">
                          {unreadCount > 9 ? '9+' : unreadCount}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
              {conversations.length === 0 && (
                <div className="p-8 text-center text-muted-foreground">
                  <MessageCircle className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p className="font-medium mb-2">No conversations yet</p>
                  <p className="text-sm">Search for users to start chatting</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Chat Area */}
        <div className="flex-1 flex flex-col">
          {selectedUser ? (
            <>
              {/* Chat Header */}
              <div className="p-4 border-b bg-card">
                <div className="flex items-center space-x-3">
                  <Avatar className="h-10 w-10">
                    <AvatarFallback className={`${getRandomColor(selectedUser)} text-white`}>
                      {selectedUserDetails ? getInitials(selectedUserDetails.name) : getInitials(selectedUser)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <h3 className="font-semibold">{selectedUserDetails ? selectedUserDetails.name : selectedUser}</h3>
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${onlineUsers.has(selectedUser) ? 'bg-green-500' : 'bg-gray-400'}`}></div>
                      <p className="text-sm text-muted-foreground">
                        {onlineUsers.has(selectedUser) ? 'Online' : 'Offline'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4">
                <div className="space-y-2">
                  {messages.map((msg, index) => {
                    const msgDate = new Date(msg.timestamp).toDateString();
                    const prevMsgDate = index > 0 ? new Date(messages[index - 1].timestamp).toDateString() : null;
                    const showDateSeparator = msgDate !== prevMsgDate;
                    const today = new Date().toDateString();
                    const yesterday = new Date(Date.now() - 86400000).toDateString();
                    
                    let dateLabel = msgDate;
                    if (msgDate === today) dateLabel = 'Today';
                    else if (msgDate === yesterday) dateLabel = 'Yesterday';
                    else dateLabel = new Date(msg.timestamp).toLocaleDateString();
                    
                    return (
                      <div key={index}>
                        {showDateSeparator && (
                          <div className="flex justify-center my-4">
                            <span className="bg-gray-200 text-gray-600 text-xs px-3 py-1 rounded-full">
                              {dateLabel}
                            </span>
                          </div>
                        )}
                        <div
                          className={`flex mb-1 ${
                            msg.sender === username ? "justify-end" : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-xs lg:max-w-md px-3 py-2 rounded-lg ${
                              msg.sender === username
                                ? "bg-blue-500 text-white"
                                : "bg-gray-200 text-gray-800"
                            }`}
                          >
                            <div className="text-sm">{msg.message}</div>
                            <div
                              className={`text-xs mt-1 flex items-center gap-1 ${
                                msg.sender === username
                                  ? "text-blue-100 justify-end"
                                  : "text-gray-500"
                              }`}
                            >
                              <span>
                                {new Date(msg.timestamp).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  hour12: true
                                })}
                              </span>

                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Message Input */}
              <div className="p-4 border-t bg-card">
                <form onSubmit={sendMessage} className="flex space-x-2">
                  <Input
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    placeholder={`Message ${selectedUserDetails ? selectedUserDetails.name : selectedUser}...`}
                    className="flex-1"
                  />
                  <Button type="submit" size="icon" className="bg-blue-500 hover:bg-blue-600">
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center bg-muted/20">
              <div className="text-center">
                <MessageCircle className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
                <h3 className="text-xl font-medium mb-2">
                  Welcome, {username}!
                </h3>
                <p className="text-muted-foreground mb-1">
                  Search for users to start a new conversation
                </p>
                <p className="text-sm text-muted-foreground">
                  or select an existing chat from the sidebar
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      
      <Dialog open={showLogoutDialog} onOpenChange={setShowLogoutDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Logout</DialogTitle>
            <DialogDescription>
              Are you sure you want to logout? You will be redirected to the login page.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowLogoutDialog(false)}>
              No, Cancel
            </Button>
            <Button onClick={() => {
              setShowLogoutDialog(false);
              handleLogout();
            }}>
              Yes, Logout
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
