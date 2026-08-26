import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { API_BASE } from "../config/api";
import toast from "react-hot-toast";

const authHeaders = () => {
  const token = localStorage.getItem("token");
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
};

function Message() {
  const [conversations, setConversations] = useState([]);
  const [selectedConversationId, setSelectedConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false);
  const socketRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const currentUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);
  const currentUserId = currentUser.id || currentUser._id;

  const fetchConversations = async () => {
    try {
      const response = await fetch(`${API_BASE}/api/messages/conversations`, {
        headers: authHeaders(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || "Failed to load conversations");

      setConversations(data.conversations || []);
      if (!selectedConversationId && (data.conversations || []).length) {
        setSelectedConversationId(data.conversations[0]._id);
      }
    } catch (error) {
      console.error("Conversation load error:", error);
    }
  };

  const fetchMessages = async (conversationId) => {
    if (!conversationId) return;

    try {
      const response = await fetch(`${API_BASE}/api/messages/${conversationId}`, {
        headers: authHeaders(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.msg || "Failed to load messages");
      setMessages(data.messages || []);
    } catch (error) {
      console.error("Message load error:", error);
      setMessages([]);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem("token");
    const socket = io(API_BASE, {
      transports: ["websocket"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionAttempts: 5,
      auth: {
        token,
      },
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      if (currentUserId) {
        socket.emit("join-conversation", { conversationId: selectedConversationId });
      }
    });

    socket.on("connect_error", (error) => {
      console.error("Socket connection error:", error);
      toast.error("Connection error. Trying to reconnect...");
    });

    socket.on("new-message", (message) => {
      const incomingConversationId = message.conversationId;

      setMessages((prev) => {
        const alreadyExists = prev.some((item) => item._id === message._id);
        return alreadyExists ? prev : [...prev, message];
      });

      setConversations((prev) =>
        prev
          .map((conversation) =>
            conversation._id === incomingConversationId
              ? {
                  ...conversation,
                  lastMessage: message.text,
                  updatedAt: message.createdAt,
                  unreadCount:
                    incomingConversationId === selectedConversationId
                      ? 0
                      : (conversation.unreadCount || 0) + 1,
                }
              : conversation
          )
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      );
    });

    socket.on("typing", ({ conversationId, isTyping }) => {
      if (conversationId === selectedConversationId) {
        setIsOtherUserTyping(Boolean(isTyping));
      }
    });

    return () => {
      socket.disconnect();
      clearTimeout(typingTimeoutRef.current);
    };
  }, [currentUserId, selectedConversationId]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      await fetchConversations();
      setLoading(false);
    };

    load();
  }, []);

  useEffect(() => {
    if (selectedConversationId) {
      setIsOtherUserTyping(false);
      fetchMessages(selectedConversationId);
      if (socketRef.current && currentUserId) {
        socketRef.current.emit("join-conversation", {
          conversationId: selectedConversationId,
        });
      }
    }
  }, [selectedConversationId, currentUserId]);

  const handleTyping = (event) => {
    const value = event.target.value;
    setNewMessage(value);
    const receiverId = selectedConversation?.otherUser?._id || selectedConversation?.otherUser?.id || selectedConversation?.otherUser;
    if (!receiverId || !selectedConversationId) return;

    socketRef.current?.emit("typing", {
      conversationId: selectedConversationId,
      receiverId,
      isTyping: Boolean(value.trim()),
    });
    clearTimeout(typingTimeoutRef.current);
    if (value.trim()) {
      typingTimeoutRef.current = setTimeout(() => {
        socketRef.current?.emit("typing", {
          conversationId: selectedConversationId,
          receiverId,
          isTyping: false,
        });
      }, 1200);
    }
  };

  const handleSendMessage = async () => {
    if (!selectedConversationId || !newMessage.trim() || !socketRef.current?.connected) {
      if (!socketRef.current?.connected) {
        toast.error("Connection lost. Please wait...");
      }
      return;
    }

    const selected = conversations.find((conversation) => conversation._id === selectedConversationId);
    const receiverId = selected?.otherUser?._id || selected?.otherUser?.id || selected?.otherUser;

    if (!receiverId) {
      toast.error("Unable to send message. Invalid recipient.");
      return;
    }

    setSending(true);
    const messageText = newMessage.trim();
    setNewMessage("");

    socketRef.current.emit(
      "send-message",
      {
        conversationId: selectedConversationId,
        senderId: currentUserId,
        receiverId,
        listingId: selected?.propertyId?._id || selected?.propertyId,
        text: messageText,
      },
      (response) => {
        setSending(false);
        if (response?.success) {
          toast.success("Message sent!");
        } else {
          toast.error(response?.error || "Failed to send message");
          setNewMessage(messageText);
        }
      }
    );
  };

  const selectedConversation = conversations.find((conversation) => conversation._id === selectedConversationId);

  return (
    <div className="p-6 md:p-8">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-900 px-6 py-6 text-white">
          <div className="text-xs uppercase tracking-[0.3em] text-indigo-100">Messages</div>
          <h1 className="text-3xl font-bold mt-2">Property Owner Communication</h1>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[0.95fr_1.05fr] gap-0">
          <aside className="border-b xl:border-b-0 xl:border-r border-slate-200 bg-slate-50 p-5">
            <div className="text-xs uppercase tracking-[0.24em] text-slate-500">Recent chats</div>
            <div className="mt-4 space-y-3">
              {loading ? (
                <div className="text-sm text-slate-500">Loading conversations...</div>
              ) : conversations.length === 0 ? (
                <div className="text-sm text-slate-500">No conversations yet.</div>
              ) : (
                conversations.map((chat) => {
                  const name = chat?.otherUser?.name || "Property contact";
                  return (
                    <button
                      key={chat._id}
                      type="button"
                      onClick={() => setSelectedConversationId(chat._id)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        selectedConversationId === chat._id
                          ? "border-indigo-600 bg-indigo-50"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="font-semibold text-slate-900">{name}</div>
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-500 line-clamp-2">{chat.lastMessage}</div>
                        {chat.unreadCount > 0 && (
                          <span className="shrink-0 rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-bold text-white">
                            {chat.unreadCount}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="p-5 flex flex-col min-h-[480px]">
            {selectedConversation ? (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 min-h-[380px] flex flex-col">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{selectedConversation.otherUser?.name || "Property contact"}</div>
                      <div className="text-xs text-slate-500">Latest conversation</div>
                    </div>
                    <span className="rounded-full bg-emerald-100 text-emerald-700 px-3 py-1 text-xs font-semibold">Online</span>
                  </div>

                  <div className="space-y-3 flex-1 overflow-y-auto">
                    {messages.length === 0 ? (
                      <div className="text-sm text-slate-500">No messages in this conversation yet.</div>
                    ) : (
                      messages.map((msg, idx) => {
                        const isMine = String(msg.senderId?._id || msg.senderId) === String(currentUserId);
                        return (
                          <div
                            key={msg._id || `${msg.text}-${idx}`}
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                              isMine ? "ml-auto bg-indigo-700 text-white" : "bg-white border border-slate-200 text-slate-700"
                            }`}
                          >
                            <div>{msg.text}</div>
                            <div className={`mt-1 text-[11px] ${isMine ? "text-indigo-100" : "text-slate-400"}`}>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {isOtherUserTyping && <div className="mt-2 text-xs italic text-slate-500">Typing...</div>}
                </div>

                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={handleTyping}
                    placeholder="Type your message..."
                    className="flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    onKeyDown={(event) => {
                      if (event.key === "Enter") handleSendMessage();
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleSendMessage}
                    disabled={sending || !newMessage.trim()}
                    className="rounded-xl bg-indigo-700 px-4 py-3 text-white text-sm font-medium disabled:opacity-60"
                  >
                    {sending ? "Sending..." : "Send"}
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 text-slate-500 min-h-[380px]">
                Select a conversation to start messaging.
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

export default Message;
