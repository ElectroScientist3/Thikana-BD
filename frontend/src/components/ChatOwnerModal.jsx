import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { API_BASE } from "../config/api";

const QUICK_QUESTIONS = [
  "Is gas available?",
  "What is the service charge?",
  "When can I visit?",
];

const authHeaders = () => ({
  Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
  "Content-Type": "application/json",
});

const getId = (value) => String(value?._id || value?.id || value || "");

const playNotificationSound = () => {
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  if (!AudioContext) return;
  const context = new AudioContext();
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.frequency.value = 740;
  gain.gain.setValueAtTime(0.0001, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.08, context.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.16);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + 0.16);
  oscillator.addEventListener("ended", () => context.close());
};

function ChatOwnerModal({ listing, listingId: providedListingId, ownerId: providedOwnerId, tenantId: providedTenantId, conversationId: initialConversationId, onClose }) {
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending] = useState(false);
  const [typingUserName, setTypingUserName] = useState("");
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const conversationIdRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const currentUser = JSON.parse(localStorage.getItem("user") || "{}");
  const currentUserId = getId(currentUser);

  useEffect(() => {
    let active = true;
    const socket = io(API_BASE, {
      transports: ["websocket"],
      auth: { token: localStorage.getItem("token") },
    });
    socketRef.current = socket;

    const loadChat = async () => {
      try {
        let nextConversation = initialConversationId ? { _id: initialConversationId } : null;
        if (!nextConversation) {
          const listingId = getId(providedListingId || listing);
          const ownerId = getId(providedOwnerId || listing.owner_id || listing.ownerId || listing.owner);
          const tenantId = getId(providedTenantId || currentUserId);
          console.log("CONVO_PARAMS:", { listingId, ownerId, tenantId });
          if (!listingId || !ownerId || !tenantId) {
            console.warn("Cannot start conversation: missing listing, owner, or tenant ID", {
              listingId,
              ownerId,
              tenantId,
            });
            throw new Error("Conversation requires valid listing, owner, and tenant IDs");
          }

          const startResponse = await fetch(`${API_BASE}/api/conversations/start`, {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({
              listingId,
              listing_id: listingId,
              propertyId: listingId,
              ownerId,
              tenantId,
            }),
          });
          const startData = await startResponse.json();
          if (!startResponse.ok) {
            console.error("Start conversation response:", {
              status: startResponse.status,
              data: startData,
            });
            throw new Error(startData.msg || startData.error || "Unable to start conversation");
          }
          nextConversation = startData.conversation;
        }
        if (!active) return;

        const resolvedConversationId = getId(nextConversation);
        if (!resolvedConversationId) {
          throw new Error("Conversation was created without a valid ID");
        }
        setConversation(nextConversation);
        conversationIdRef.current = resolvedConversationId;
        socket.emit("join_chat", { conversationId: resolvedConversationId });
        socket.emit("join_room", resolvedConversationId);

        const messagesResponse = await fetch(
          `${API_BASE}/api/messages/${resolvedConversationId}`,
          { headers: authHeaders() }
        );
        const messagesData = await messagesResponse.json();
        if (!messagesResponse.ok) throw new Error(messagesData.msg || "Unable to load messages");
        if (active) {
          if (messagesData.conversation) setConversation(messagesData.conversation);
          setMessages((previous) => {
            const loadedMessages = messagesData.messages || [];
            const loadedKeys = new Set(loadedMessages.map((message) => message.id || message._id));
            const pendingMessages = previous.filter((message) => (
              message.pending && !loadedKeys.has(message.id || message._id)
            ));
            return [...loadedMessages, ...pendingMessages];
          });
        }
      } catch (error) {
        console.error("Start/fetch conversation error:", error);
        if (active) toast.error(error.message || "Unable to open chat");
      } finally {
        if (active) setLoading(false);
      }
    };

    const handleConnect = () => {
      if (conversationIdRef.current) socket.emit("join_chat", { conversationId: conversationIdRef.current });
    };
    const handleReceiveMessage = (message) => {
      if (String(message.conversationId) !== String(conversationIdRef.current)) return;
      setMessages((previous) => {
        const messageId = message.id || message._id;
        if (previous.some((item) => (item.id || item._id) === messageId)) return previous;
        const pendingIndex = previous.findIndex((item) => item.pending && item.text === message.text && getId(item.senderId) === getId(message.senderId));
        if (pendingIndex === -1) return [...previous, message];
        const nextMessages = [...previous];
        nextMessages[pendingIndex] = message;
        return nextMessages;
      });
      if (getId(message.senderId) !== currentUserId) playNotificationSound();
    };
    const handleUserTyping = (userName) => setTypingUserName(userName || "Owner");
    const handleUserStoppedTyping = () => setTypingUserName("");
    socket.on("connect", handleConnect);
    socket.on("receive_message", handleReceiveMessage);
    socket.on("user_typing", handleUserTyping);
    socket.on("user_stopped_typing", handleUserStoppedTyping);

    loadChat();
    return () => {
      active = false;
      clearTimeout(typingTimeoutRef.current);
      socket.off("connect", handleConnect);
      socket.off("receive_message", handleReceiveMessage);
      socket.off("user_typing", handleUserTyping);
      socket.off("user_stopped_typing", handleUserStoppedTyping);
      socket.disconnect();
    };
  }, [initialConversationId, listing, providedListingId, providedOwnerId, providedTenantId, currentUserId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = (customText = null) => {
    if (customText && typeof customText.preventDefault === "function") {
      customText.preventDefault();
      customText = null;
    }

    const textToSend = typeof customText === "string" ? customText : draft;
    if (!textToSend || !textToSend.trim()) {
      console.log("Empty message, not sending.");
      return;
    }
    if (!conversation) return;

    const timestamp = new Date().toISOString();
    const receiverId = getId(conversation.senderId) === currentUserId
      ? conversation.receiverId
      : conversation.senderId;
    const newMsg = {
      id: Date.now(),
      _id: `pending-${Date.now()}`,
      conversationId: conversation._id,
      senderId: currentUserId,
      receiverId,
      listingId: listing._id,
      text: textToSend.trim(),
      createdAt: timestamp,
      pending: true,
    };

    setMessages((previous) => [...previous, newMsg]);
    setDraft("");

    const socket = socketRef.current;
    try {
      if (socket) socket.emit("send_message", newMsg);
    } catch (error) {
      console.error("Message emit error:", error);
    }
  };

  const handleDraftChange = (event) => {
    const value = event.target.value;
    setDraft(value);
    if (!conversation) return;

    clearTimeout(typingTimeoutRef.current);
    if (!value.trim()) {
      socketRef.current?.emit("stop_typing", { conversationId: conversation._id });
      return;
    }

    socketRef.current?.emit("typing", {
      conversationId: conversation._id,
      userName: currentUser.name || "Tenant",
    });
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("stop_typing", { conversationId: conversation._id });
    }, 2000);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-end justify-end bg-slate-950/45 p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Chat with owner">
      <div className="flex h-[min(720px,calc(100vh-1.5rem))] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl sm:h-[min(720px,calc(100vh-3rem))]">
        <header className="flex items-start justify-between bg-slate-950 px-5 py-4 text-white">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300">Private listing chat</p>
            <h2 className="mt-1 text-lg font-bold">Chat with {listing.owner_name || "Owner"}</h2>
            <p className="mt-1 text-xs text-slate-300">{listing.title}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-full px-2 text-2xl leading-none text-slate-300 hover:bg-white/10 hover:text-white" aria-label="Close chat">&times;</button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
          {loading ? (
            <p className="text-center text-sm text-slate-500">Opening conversation...</p>
          ) : messages.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-5 text-center text-sm text-slate-500">Ask the owner about this property.</div>
          ) : messages.map((message) => {
            const isMine = getId(message.senderId) === currentUserId;
            return (
              <div key={message.id || message._id} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[84%] rounded-2xl px-4 py-3 text-sm shadow-sm ${isMine ? "rounded-br-md bg-indigo-600 text-white" : "rounded-bl-md border border-slate-200 bg-white text-slate-700"}`}>
                  <p className="whitespace-pre-wrap break-words">{message.text}</p>
                  <time className={`mt-1 block text-[10px] ${isMine ? "text-indigo-100" : "text-slate-400"}`}>
                    {new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    {message.pending ? "  Sending..." : ""}
                  </time>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        <div className="border-t border-slate-200 bg-white p-4">
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {QUICK_QUESTIONS.map((question) => (
              <button key={question} type="button" onClick={() => handleSendMessage(question)} className="shrink-0 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-100">{question}</button>
            ))}
          </div>
          {typingUserName && <p className="mb-2 text-xs italic text-slate-500">{typingUserName} is typing...</p>}
          <form onSubmit={handleSendMessage} className="flex gap-2">
            <input value={draft} onChange={handleDraftChange} onKeyDown={(event) => {
              if (event.key === "Enter") handleSendMessage(event);
            }} placeholder="Write a message..." className="min-w-0 flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100" aria-label="Message" />
            <button type="button" onClick={handleSendMessage} disabled={!draft.trim() || sending || loading} className="rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">Send</button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default ChatOwnerModal;
