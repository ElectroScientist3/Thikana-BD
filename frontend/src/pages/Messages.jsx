import { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { API_BASE } from "../config/api";
import toast from "react-hot-toast";

const getAuthHeaders = () => ({
	Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
	"Content-Type": "application/json",
});

function Messages() {
	const [conversations, setConversations] = useState([]);
	const [selectedConversationId, setSelectedConversationId] = useState(null);
	const [messages, setMessages] = useState([]);
	const [draft, setDraft] = useState("");
	const [loading, setLoading] = useState(true);
	const [messagesLoading, setMessagesLoading] = useState(false);
	const [sending, setSending] = useState(false);
	const [isTyping, setIsTyping] = useState(false);
	const socketRef = useRef(null);
	const typingTimeoutRef = useRef(null);
	const selectedConversationRef = useRef(null);
	const messagesEndRef = useRef(null);

	const currentUser = useMemo(() => {
		try {
			return JSON.parse(localStorage.getItem("user") || "{}");
		} catch {
			return {};
		}
	}, []);

	const currentUserId = currentUser.id || currentUser._id;
	const selectedConversation = conversations.find(
		(conversation) => conversation._id === selectedConversationId
	);
	const otherUser = selectedConversation?.otherUser;
	const otherUserId = otherUser?._id || otherUser?.id || otherUser;

	useEffect(() => {
		selectedConversationRef.current = selectedConversationId;
	}, [selectedConversationId]);

	useEffect(() => {
		const loadConversations = async () => {
			try {
				const response = await fetch(`${API_BASE}/api/conversations`, {
					headers: getAuthHeaders(),
				});
				const data = await response.json();
				if (!response.ok) throw new Error(data.msg || "Unable to load conversations");
				const nextConversations = data.conversations || [];
				setConversations(nextConversations);
				if (nextConversations.length) setSelectedConversationId(nextConversations[0]._id);
			} catch (error) {
				console.error("Conversation load error:", error);
			} finally {
				setLoading(false);
			}
		};

		loadConversations();
	}, []);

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
			if (currentUserId) socket.emit("join-conversation", { conversationId: selectedConversationRef.current });
		});

		socket.on("connect_error", (error) => {
			console.error("Socket connection error:", error);
			toast.error("Connection error. Trying to reconnect...");
		});

		socket.on("new-message", (message) => {
			const conversationId = String(message.conversationId);
			if (conversationId === String(selectedConversationRef.current)) {
				setMessages((previous) => (
					previous.some((item) => item._id === message._id) ? previous : [...previous, message]
				));
			}

			setConversations((previous) => previous
				.map((conversation) => conversation._id === conversationId
					? {
							...conversation,
							lastMessage: message.text,
							updatedAt: message.createdAt,
							unreadCount: conversationId === String(selectedConversationRef.current)
								? 0
								: (conversation.unreadCount || 0) + 1,
						}
					: conversation)
				.sort((first, second) => new Date(second.updatedAt) - new Date(first.updatedAt))
			);
		});

		socket.on("typing", ({ conversationId, isTyping: typing }) => {
			if (String(conversationId) === String(selectedConversationRef.current)) {
				setIsTyping(Boolean(typing));
			}
		});

		return () => {
			clearTimeout(typingTimeoutRef.current);
			socket.disconnect();
		};
	}, [currentUserId]);

	useEffect(() => {
		if (!selectedConversationId) return;

		const loadMessages = async () => {
			setMessagesLoading(true);
			try {
				const response = await fetch(`${API_BASE}/api/conversations/${selectedConversationId}/messages`, {
					headers: getAuthHeaders(),
				});
				const data = await response.json();
				if (!response.ok) throw new Error(data.msg || "Unable to load messages");
				setMessages(data.messages || []);
				setConversations((previous) => previous.map((conversation) => (
					conversation._id === selectedConversationId
						? { ...conversation, unreadCount: 0 }
						: conversation
				)));
			} catch (error) {
				console.error("Message load error:", error);
				setMessages([]);
			} finally {
				setMessagesLoading(false);
			}
		};

		setIsTyping(false);
		loadMessages();
		socketRef.current?.emit("join-conversation", {
			conversationId: selectedConversationId,
		});
	}, [selectedConversationId, currentUserId]);

	useEffect(() => {
		messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
	}, [messages, isTyping]);

	const handleDraftChange = (event) => {
		const value = event.target.value;
		setDraft(value);
		if (!selectedConversationId || !otherUserId) return;

		const eventName = value.trim() ? "typing" : "stop-typing";
		socketRef.current?.emit(eventName, {
			conversationId: selectedConversationId,
			receiverId: otherUserId,
			...(eventName === "typing" ? { isTyping: true } : {}),
		});
		clearTimeout(typingTimeoutRef.current);
		if (value.trim()) {
			typingTimeoutRef.current = setTimeout(() => {
				socketRef.current?.emit("stop-typing", {
					conversationId: selectedConversationId,
					receiverId: otherUserId,
				});
			}, 1200);
		}
	};

	const handleSend = (event) => {
		event?.preventDefault();
		if (!draft.trim() || !selectedConversationId || !otherUserId || sending) return;

		if (!socketRef.current?.connected) {
			toast.error("Connection lost. Please wait...");
			return;
		}

		setSending(true);
		const messageText = draft.trim();
		setDraft("");

		socketRef.current.emit("stop-typing", {
			conversationId: selectedConversationId,
			receiverId: otherUserId,
		});

		socketRef.current.emit("send-message", {
			conversationId: selectedConversationId,
			senderId: currentUserId,
			receiverId: otherUserId,
			listingId: selectedConversation?.propertyId?._id || selectedConversation?.propertyId,
			text: messageText,
		}, (response) => {
			setSending(false);
			if (response?.success) {
				toast.success("Message sent!");
			} else {
				toast.error(response?.error || "Failed to send message");
				setDraft(messageText);
			}
		});
	};

	return (
		<div className="min-h-full bg-slate-100 p-4 sm:p-6">
			<div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-6xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
				<aside className="flex w-full max-w-sm flex-col border-r border-slate-200 bg-slate-50">
					<div className="border-b border-slate-200 bg-slate-950 px-5 py-6 text-white">
						<p className="text-xs font-semibold uppercase tracking-[0.25em] text-indigo-200">Inbox</p>
						<h1 className="mt-2 text-2xl font-bold">Messages</h1>
						<p className="mt-1 text-sm text-slate-300">Your property conversations</p>
					</div>
					<div className="flex-1 overflow-y-auto p-3">
						{loading ? (
							<p className="p-4 text-sm text-slate-500">Loading conversations...</p>
						) : conversations.length === 0 ? (
							<p className="p-4 text-sm text-slate-500">No conversations yet.</p>
						) : (
							conversations.map((conversation) => {
								const name = conversation.otherUser?.name || "Property contact";
								const unreadCount = conversation.unreadCount || 0;
								return (
									<button
										key={conversation._id}
										type="button"
										onClick={() => setSelectedConversationId(conversation._id)}
										className={`mb-2 w-full rounded-2xl border p-4 text-left transition ${selectedConversationId === conversation._id ? "border-indigo-500 bg-indigo-50" : "border-transparent bg-white hover:border-slate-300"}`}
									>
										<div className="flex items-start justify-between gap-3">
											<span className="font-semibold text-slate-900">{name}</span>
											{unreadCount > 0 && (
												<span className="min-w-6 rounded-full bg-red-500 px-2 py-0.5 text-center text-xs font-bold text-white">
													{unreadCount}
												</span>
											)}
										</div>
										<p className="mt-1 line-clamp-2 text-sm text-slate-500">
											{conversation.lastMessage || "Start the conversation"}
										</p>
									</button>
								);
							})
						)}
					</div>
				</aside>

				<main className="flex min-w-0 flex-1 flex-col bg-white">
					{selectedConversation ? (
						<>
							<header className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-7">
								<div>
									<h2 className="font-bold text-slate-900">{otherUser?.name || "Property contact"}</h2>
									<p className="text-xs text-slate-500">Property conversation</p>
								</div>
								<span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">Active</span>
							</header>

							<div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-5 sm:p-7">
								{messagesLoading ? (
									<p className="text-sm text-slate-500">Loading messages...</p>
								) : messages.length === 0 ? (
									<div className="flex h-full items-center justify-center text-sm text-slate-500">No messages yet. Start the conversation.</div>
								) : (
									messages.map((message, index) => {
										const isMine = String(message.senderId?._id || message.senderId) === String(currentUserId);
										return (
											<div key={message._id || `${message.createdAt}-${index}`} className={`flex ${isMine ? "justify-end" : "justify-start"}`}>
												<div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm ${isMine ? "rounded-br-md bg-indigo-600 text-white" : "rounded-bl-md border border-slate-200 bg-white text-slate-700"}`}>
													<p className="whitespace-pre-wrap break-words">{message.text}</p>
													<time className={`mt-1 block text-[11px] ${isMine ? "text-indigo-100" : "text-slate-400"}`}>
														{message.createdAt ? new Date(message.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
													</time>
												</div>
											</div>
										);
									})
								)}
								{isTyping && <p className="text-xs italic text-slate-500">{otherUser?.name || "User"} is typing...</p>}
								<div ref={messagesEndRef} />
							</div>

							<form onSubmit={handleSend} className="border-t border-slate-200 bg-white p-4 sm:p-5">
								<div className="flex gap-3">
									<input
										value={draft}
										onChange={handleDraftChange}
										onKeyDown={(event) => {
											if (event.key === "Enter" && !event.shiftKey) handleSend(event);
										}}
										placeholder="Write a message..."
										className="min-w-0 flex-1 rounded-2xl border border-slate-300 px-4 py-3 text-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
									/>
									<button type="submit" disabled={sending || !draft.trim()} className="rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
										Send
									</button>
								</div>
							</form>
						</>
					) : (
						<div className="flex flex-1 items-center justify-center p-8 text-center text-slate-500">
							Select a conversation to start messaging.
						</div>
					)}
				</main>
			</div>
		</div>
	);
}

export default Messages;
