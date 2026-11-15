
import { useState, useRef, useEffect, useCallback } from "react";
import { v4 as uuidv4 } from "uuid";
import Layout from "./Layout";
import "./Chatbot.css";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:4000"
).replace(/\/$/, "");

const AI_URL = (
  import.meta.env.VITE_AI_URL || "http://localhost:8000"
).replace(/\/$/, "");

export default function Chatbot() {
  const token = sessionStorage.getItem("token");

  const [messages, setMessages] = useState([]);
  const [showSidebar, setShowSidebar] = useState(false);
  const [chatId, setChatId] = useState(() => uuidv4());
  const [chatList, setChatList] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  /* ================= AUTO SCROLL ================= */

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "end"
    });
  }, [messages, isTyping, isUploading]);

  /* ================= FETCH CHATS ================= */

  const fetchChats = useCallback(async () => {
    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/chat/list`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error("Unable to fetch conversations");
      }

      const data = await response.json();

      const validChats = (Array.isArray(data) ? data : []).filter((chat) => {
        if (Array.isArray(chat.messages)) {
          return chat.messages.some(
            (message) =>
              message.text?.trim() &&
              ["user", "bot"].includes(message.sender)
          );
        }

        if (typeof chat.messageCount === "number") {
          return chat.messageCount > 0;
        }

        // The backend should exclude empty conversations from summary-only results.
        return Boolean(chat.title && chat.title !== "New Chat");
      });

      setChatList(validChats);
    } catch (error) {
      console.error("Failed to fetch chats:", error);
    }
  }, [token]);

  useEffect(() => {
    fetchChats();
  }, [fetchChats]);

  /* ================= SAVE CHAT ================= */

  const saveChat = async (updatedMessages, currentChatId) => {
    if (!token) return;

    const hasUserMessage = updatedMessages.some(
      (message) => message.sender === "user" && message.text?.trim()
    );

    const hasBotResponse = updatedMessages.some(
      (message) => message.sender === "bot" && message.text?.trim()
    );

    // Never save a blank or incomplete conversation.
    if (!hasUserMessage || !hasBotResponse) return;

    try {
      const firstUserMessage = updatedMessages.find(
        (message) => message.sender === "user" && message.text?.trim()
      );

      const rawTitle = firstUserMessage.text.trim();
      const title =
        rawTitle.length > 50 ? `${rawTitle.slice(0, 50)}...` : rawTitle;

      const response = await fetch(`${API_URL}/chat/save`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          chatId: currentChatId,
          messages: updatedMessages,
          title
        })
      });

      if (!response.ok) {
        throw new Error("Failed to save conversation");
      }

      await fetchChats();
    } catch (error) {
      console.error("Failed to save chat:", error);
    }
  };

  /* ================= DELETE CHAT ================= */

  const deleteChat = async (id) => {
    if (isTyping || isUploading) return;

    try {
      const response = await fetch(`${API_URL}/chat/${id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error("Failed to delete conversation");
      }

      setChatList((previous) =>
        previous.filter((chat) => chat.chatId !== id)
      );

      if (chatId === id) {
        newChat();
      }
    } catch (error) {
      console.error("Failed to delete chat:", error);
    }
  };

  /* ================= LOAD CHAT ================= */

  const loadChat = async (id) => {
    if (isTyping || isUploading) return;

    try {
      const response = await fetch(`${API_URL}/chat/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (!response.ok) {
        throw new Error("Unable to load conversation");
      }

      const data = await response.json();

      setChatId(id);
      setMessages(Array.isArray(data.messages) ? data.messages : []);
      setInputValue("");
      setHasInteracted(true);
      setShowSidebar(false);
    } catch (error) {
      console.error("Failed to load chat:", error);
    }
  };

  /* ================= NEW CHAT ================= */

  const newChat = () => {
    if (isTyping || isUploading) return;

    setChatId(uuidv4());
    setMessages([]);
    setInputValue("");
    setHasInteracted(false);
    setShowSidebar(false);
  };

  /* ================= FORMAT LEGAL ANALYSIS ================= */

  const formatLegalAnalysis = (text) => {
    if (!text) return "";

    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");

    return escaped
      .replace(/^### (.*?)$/gm, '<h3 class="analysis-h3">$1</h3>')
      .replace(/^## (.*?)$/gm, '<h2 class="analysis-h2">$1</h2>')
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/^---+$/gm, '<hr class="analysis-hr">')
      .replace(
        /CONFIDENCE LEVEL: (High|Moderate|Limited)/g,
        '<div class="confidence-level confidence-$1">CONFIDENCE LEVEL: $1</div>'
      )
      .replace(/\n/g, "<br/>");
  };

  /* ================= SEND MESSAGE ================= */

  const handleSend = async (event) => {
    event.preventDefault();

    const text = inputValue.trim();

    if (!text || isTyping || isUploading) return;

    const currentChatId = chatId;

    setHasInteracted(true);
    setShowSidebar(false);

    const userMessage = {
      id: uuidv4(),
      text,
      sender: "user",
      timestamp: new Date().toISOString()
    };

    const messagesBeforeResponse = [...messages, userMessage];
    const botId = uuidv4();

    setMessages([
      ...messagesBeforeResponse,
      {
        id: botId,
        text: "",
        sender: "bot",
        timestamp: new Date().toISOString(),
        isStreaming: true
      }
    ]);

    setInputValue("");
    setIsTyping(true);

    try {
      const response = await fetch(`${AI_URL}/analyze-stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          case_description: text
        })
      });

      if (!response.ok) {
        throw new Error(`AI request failed (${response.status})`);
      }

      if (!response.body) {
        throw new Error("Streaming response is unavailable");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");

      let botText = "";

      while (true) {
        const { done, value } = await reader.read();

        if (done) break;

        botText += decoder.decode(value, { stream: true });

        setMessages((previous) =>
          previous.map((message) =>
            message.id === botId
              ? {
                  ...message,
                  text: botText,
                  formattedText: formatLegalAnalysis(botText)
                }
              : message
          )
        );
      }

      botText += decoder.decode();

      if (!botText.trim()) {
        throw new Error("The AI service returned an empty response");
      }

      const botMessage = {
        id: botId,
        text: botText,
        formattedText: formatLegalAnalysis(botText),
        sender: "bot",
        timestamp: new Date().toISOString()
      };

      const finalMessages = [...messagesBeforeResponse, botMessage];

      setMessages(finalMessages);
      await saveChat(finalMessages, currentChatId);
    } catch (error) {
      console.error("AI Error:", error);

      const errorMessage = {
        id: uuidv4(),
        text: "The legal analysis service could not complete your request. Please try again.",
        sender: "bot",
        timestamp: new Date().toISOString()
      };

      setMessages([...messagesBeforeResponse, errorMessage]);
    } finally {
      setIsTyping(false);
    }
  };

  /* ================= FILE UPLOAD ================= */

  const uploadFile = () => {
    if (isTyping || isUploading) return;
    fileInputRef.current?.click();
  };

  const handleFileUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const extension = file.name
      .slice(file.name.lastIndexOf("."))
      .toLowerCase();

    if (![".pdf", ".txt"].includes(extension)) {
      alert("Currently supported formats: PDF and TXT.");
      event.target.value = "";
      return;
    }

    const currentChatId = chatId;
    const messagesBeforeUpload = [...messages];

    setHasInteracted(true);
    setShowSidebar(false);
    setIsUploading(true);

    const userMessage = {
      id: uuidv4(),
      text: `Uploaded document: ${file.name}`,
      sender: "user",
      timestamp: new Date().toISOString()
    };

    setMessages([...messagesBeforeUpload, userMessage]);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API_URL}/chat/upload`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`
        },
        body: formData
      });

      if (!response.ok) {
        throw new Error("Document upload failed");
      }

      const data = await response.json();

      const botMessage = {
        id: uuidv4(),
        text: `Document processed successfully. ${
          data.chunks ?? "The document"
        } chunks indexed. You can now ask questions based on this document.`,
        sender: "bot",
        timestamp: new Date().toISOString()
      };

      const finalMessages = [
        ...messagesBeforeUpload,
        userMessage,
        botMessage
      ];

      setMessages(finalMessages);
      await saveChat(finalMessages, currentChatId);
    } catch (error) {
      console.error("Upload Error:", error);

      const errorMessage = {
        id: uuidv4(),
        text: "Document processing failed. Please try again.",
        sender: "bot",
        timestamp: new Date().toISOString()
      };

      setMessages([
        ...messagesBeforeUpload,
        userMessage,
        errorMessage
      ]);
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  };

  /* ================= STREAMING STATE ================= */

  const hasStreamingText = messages.some(
    (message) => message.isStreaming && message.text?.length > 0
  );

  /* ================= UI ================= */

  return (
    <Layout>
      <div className="chatbot-page">
        <div className="chatbot-container">

          <header className="chatbot-header">
            <div className="chatbot-heading">
              <span className="chatbot-eyebrow">
                LEGAL RESEARCH WORKSPACE
              </span>

              <h1>BNS Legal Assistant</h1>

              <p>
                Research legal provisions, examine case facts and explore
                IPC-to-BNS mapping with AI-assisted retrieval.
              </p>
            </div>

            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setShowSidebar((previous) => !previous)}
              aria-expanded={showSidebar}
              aria-controls="chat-history-sidebar"
            >
              <span className="toggle-icon" aria-hidden="true">
                {showSidebar ? "✕" : "☰"}
              </span>
              <span>{showSidebar ? "Hide history" : "Chat history"}</span>
            </button>
          </header>

          <div
            className={`chatbot-main ${
              showSidebar ? "with-sidebar" : "full-chat"
            }`}
          >
            {/* HISTORY SIDEBAR */}

            <aside
              id="chat-history-sidebar"
              className={`chat-sidebar ${
                showSidebar ? "visible" : "hidden"
              }`}
              aria-hidden={!showSidebar}
            >
              <div className="sidebar-top">
                <div className="sidebar-title-row">
                  <h2>Workspace</h2>
                  <button
                    type="button"
                    className="sidebar-close-btn"
                    onClick={() => setShowSidebar(false)}
                    aria-label="Close history"
                  >
                    ×
                  </button>
                </div>

                <button
                  type="button"
                  className="new-chat-btn"
                  onClick={newChat}
                  disabled={isTyping || isUploading}
                >
                  <span>＋</span>
                  New Conversation
                </button>
              </div>

              <section className="sidebar-section">
                <h3>Conversation History</h3>

                <div className="chat-list">
                  {chatList.length === 0 ? (
                    <div className="empty-state">
                      <span>◷</span>
                      <p>No conversations yet</p>
                      <small>Your saved chats will appear here.</small>
                    </div>
                  ) : (
                    chatList.map((chat) => (
                      <div key={chat.chatId} className="chat-item">
                        <button
                          type="button"
                          className={`chat-item-btn ${
                            chatId === chat.chatId ? "active" : ""
                          }`}
                          onClick={() => loadChat(chat.chatId)}
                          title={chat.title}
                          disabled={isTyping || isUploading}
                        >
                          <span className="chat-icon">▤</span>
                          <span className="chat-title-text">
                            {chat.title || "Untitled conversation"}
                          </span>
                        </button>

                        <button
                          type="button"
                          className="chat-delete-btn"
                          onClick={() => deleteChat(chat.chatId)}
                          aria-label="Delete conversation"
                          title="Delete conversation"
                          disabled={isTyping || isUploading}
                        >
                          ×
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>

              <section className="sidebar-section upload-section">
                <h3>Documents</h3>

                <button
                  type="button"
                  className="upload-btn"
                  onClick={uploadFile}
                  disabled={isTyping || isUploading}
                >
                  <span>＋</span>
                  Upload document
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  hidden
                  accept=".pdf,.txt"
                  onChange={handleFileUpload}
                />

                <p className="upload-hint">
                  Supported formats: PDF and TXT
                </p>
              </section>

              <section className="sidebar-info">
                <span className="info-symbol">i</span>
                <div>
                  <strong>About this assistant</strong>
                  <p>
                    Uses BGE embeddings and FAISS-based retrieval to find
                    relevant legal material for your query.
                  </p>
                </div>
              </section>
            </aside>

            {/* BACKDROP */}

            {showSidebar && (
              <button
                type="button"
                className="sidebar-backdrop"
                aria-label="Close conversation history"
                onClick={() => setShowSidebar(false)}
              />
            )}

            {/* CHAT PANEL */}

            <section className="chat-interface">
              <div className="messages-container">
                <div className="messages-wrapper">

                  {messages.length === 0 ? (
                    <div className="welcome-screen">
                      <div className="welcome-icon">⚖</div>

                      <span className="welcome-eyebrow">
                        AI-ASSISTED LEGAL RESEARCH
                      </span>

                      <h2>How can I help with your case?</h2>

                      <p>
                        Describe the facts of a case or ask about a provision
                        under the Bharatiya Nyaya Sanhita.
                      </p>

                      <div className="example-queries">
                        <button
                          type="button"
                          className="example-query-btn"
                          onClick={() =>
                            setInputValue(
                              "A person intentionally stabbed another causing death. What are the legal implications under BNS?"
                            )
                          }
                        >
                          <span>01</span>
                          <span>Intentional stabbing causing death</span>
                          <span>↗</span>
                        </button>

                        <button
                          type="button"
                          className="example-query-btn"
                          onClick={() =>
                            setInputValue(
                              "Someone took money from a bank account using stolen credentials. What BNS sections apply?"
                            )
                          }
                        >
                          <span>02</span>
                          <span>Bank fraud using stolen credentials</span>
                          <span>↗</span>
                        </button>

                        <button
                          type="button"
                          className="example-query-btn"
                          onClick={() =>
                            setInputValue(
                              "A person was threatened with death if they didn't transfer property. Analyze under BNS."
                            )
                          }
                        >
                          <span>03</span>
                          <span>Criminal intimidation for property</span>
                          <span>↗</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    messages
                      .filter(
                        (message) =>
                          !(message.isStreaming && !message.text)
                      )
                      .map((message) => (
                        <div
                          key={message.id}
                          className={`message-item ${message.sender}`}
                        >
                          <div className="message-avatar">
                            {message.sender === "bot" ? "⚖" : "Y"}
                          </div>

                          <div className="message-bubble">
                            <div className="message-sender">
                              {message.sender === "bot"
                                ? "Legal Assistant"
                                : "You"}
                            </div>

                            {message.sender === "bot" ? (
                              <div
                                className="message-text formatted-analysis"
                                dangerouslySetInnerHTML={{
                                  __html:
                                    message.formattedText ||
                                    formatLegalAnalysis(message.text)
                                }}
                              />
                            ) : (
                              <div className="message-text">
                                {message.text}
                              </div>
                            )}

                            <div className="message-time">
                              {new Date(message.timestamp).toLocaleTimeString(
                                [],
                                {
                                  hour: "2-digit",
                                  minute: "2-digit"
                                }
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                  )}

                  {(isUploading || (isTyping && !hasStreamingText)) && (
                    <div
                      className="message-item bot processing-message"
                      role="status"
                      aria-live="polite"
                    >
                      <div className="message-avatar">⚖</div>

                      <div className="processing-card">
                        <div className="processing-dots">
                          <span />
                          <span />
                          <span />
                        </div>

                        <div className="processing-copy">
                          <strong>
                            {isUploading
                              ? "Processing document"
                              : "Analyzing your case"}
                          </strong>
                          <span>
                            {isUploading
                              ? "Extracting and indexing document content..."
                              : "Retrieving relevant legal provisions and preparing your analysis..."}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* MESSAGE INPUT */}

              <form className="chat-input-form" onSubmit={handleSend}>
                <div className="chat-input-wrapper">
                  <input
                    type="text"
                    className="chat-input-field"
                    value={inputValue}
                    onChange={(event) => setInputValue(event.target.value)}
                    placeholder="Describe your case or ask a legal question..."
                    disabled={isTyping || isUploading}
                    autoComplete="off"
                  />

                  <button
                    type="submit"
                    className="chat-send-btn"
                    disabled={
                      !inputValue.trim() || isTyping || isUploading
                    }
                  >
                    {isTyping
                      ? "Analyzing..."
                      : isUploading
                        ? "Uploading..."
                        : "Analyze"}
                    <span>→</span>
                  </button>
                </div>

                <p className="input-helper">
                  AI-generated legal research can contain errors. Verify
                  applicable provisions and consult a qualified legal
                  professional.
                </p>
              </form>

              <footer className="chat-footer">
                <span>LEXAI</span>
                <span>Legal research assistant · BNS 2023</span>
              </footer>
            </section>
          </div>
        </div>
      </div>
    </Layout>
  );
}
