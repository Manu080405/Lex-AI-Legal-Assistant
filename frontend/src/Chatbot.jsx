import { useState, useRef, useEffect } from "react";
import { v4 as uuidv4 } from "uuid";
import Layout from "./Layout";
import "./Chatbot.css";

export default function Chatbot() {
  const token = sessionStorage.getItem("token");

  const [messages, setMessages] = useState([]);
  const [showSidebar, setShowSidebar] = useState(false);
  const [chatId, setChatId] = useState(uuidv4());
  const [chatList, setChatList] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  /* ================= AUTO SCROLL ================= */
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  /* ================= FETCH CHATS ================= */
  useEffect(() => {
    if (token) fetchChats();
  }, [token]);

  const fetchChats = async () => {
    try {
      const res = await fetch("http://localhost:4000/chat/list", {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      setChatList(data);
    } catch (error) {
      console.error("Failed to fetch chats:", error);
    }
  };

  /* ================= SAVE CHAT ================= */
  const saveChat = async (updatedMessages) => {
    try {
      const firstUserMsg = updatedMessages.find(msg => msg.sender === "user");
      const title = firstUserMsg ? firstUserMsg.text.substring(0, 50) + "..." : "New Chat";
      
      await fetch("http://localhost:4000/chat/save", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ 
          chatId, 
          messages: updatedMessages,
          title 
        })
      });
      fetchChats();
    } catch (error) {
      console.error("Failed to save chat:", error);
    }
  };

  /* ================= DELETE ================= */
  const deleteChat = async (id) => {
    try {
      await fetch(`http://localhost:4000/chat/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` }
      });

      await fetchChats();

      if (chatId === id) newChat();
    } catch (error) {
      console.error("Failed to delete chat:", error);
    }
  };

  /* ================= LOAD ================= */
  const loadChat = async (id) => {
    try {
      const res = await fetch(`http://localhost:4000/chat/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();

      setChatId(id);
      setMessages(data.messages);
      setShowSidebar(true);
      setHasInteracted(true);
    } catch (error) {
      console.error("Failed to load chat:", error);
    }
  };

  /* ================= NEW CHAT ================= */
  const newChat = () => {
    setChatId(uuidv4());
    setMessages([]);
    setShowSidebar(false);
    setHasInteracted(false);
    setInputValue("");
  };

  /* ================= FORMAT LEGAL ANALYSIS ================= */
  const formatLegalAnalysis = (text) => {
    if (!text) return "";
    
    // First, escape any HTML to prevent XSS
    const escaped = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
    
    // Then apply formatting
    let formatted = escaped
      // Headers
      .replace(/## (.*?)(\n|$)/g, '<h2 class="analysis-h2">$1</h2>')
      .replace(/### (.*?)(\n|$)/g, '<h3 class="analysis-h3">$1</h3>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      // Lists
      .replace(/•/g, '•')
      .replace(/- /g, '• ')
      // Line breaks
      .replace(/\n\n/g, '<br/><br/>')
      .replace(/\n/g, '<br/>');

    // Format section headers
    formatted = formatted.replace(/---+/g, '<hr class="analysis-hr">');
    
    // Format confidence levels
    formatted = formatted.replace(/CONFIDENCE LEVEL: (High|Moderate|Limited)/g, 
      '<div class="confidence-level confidence-$1">CONFIDENCE LEVEL: $1</div>');

    // Format numbered lists
    formatted = formatted.replace(/(\d+\.) /g, '<span class="analysis-number">$1</span> ');

    return formatted;
  };

  /* ================= SEND MESSAGE ================= */
  const handleSend = async (e) => {
    e.preventDefault();
    if (!inputValue.trim() || isTyping) return;

    if (!hasInteracted) {
      setShowSidebar(true);
      setHasInteracted(true);
    }

    const userMsg = {
      id: Date.now(),
      text: inputValue,
      sender: "user",
      timestamp: new Date()
    };

    const updatedMessages = [...messages, userMsg];
    setMessages(updatedMessages);
    setInputValue("");
    setIsTyping(true);

    // Create a placeholder bot message ID
    const botId = Date.now() + 1;
    
    // Add placeholder bot message
    setMessages(prev => [
      ...prev,
      {
        id: botId,
        text: "",
        sender: "bot",
        timestamp: new Date(),
        isStreaming: true
      }
    ]);

    try {
      const response = await fetch("http://localhost:8000/analyze-stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ case_description: userMsg.text })
      });

      if (!response.ok) throw new Error("AI request failed");

      const reader = response.body.getReader();
      const decoder = new TextDecoder("utf-8");

      let botText = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        botText += chunk;

        // Update the placeholder message with streaming content
        setMessages(prev =>
          prev.map(msg =>
            msg.id === botId
              ? { 
                  ...msg, 
                  text: botText,
                  formattedText: formatLegalAnalysis(botText)
                }
              : msg
          )
        );
      }

      // Final update to remove streaming flag
      setMessages(prev =>
        prev.map(msg =>
          msg.id === botId
            ? { 
                ...msg, 
                text: botText,
                formattedText: formatLegalAnalysis(botText),
                isStreaming: false 
              }
            : msg
        )
      );

      setIsTyping(false);

      const finalMessages = [
        ...updatedMessages,
        {
          id: botId,
          text: botText,
          formattedText: formatLegalAnalysis(botText),
          sender: "bot",
          timestamp: new Date()
        }
      ];

      saveChat(finalMessages);

    } catch (error) {
      console.error("AI Error:", error);
      
      // First, turn off typing indicator
      setIsTyping(false);
      
      // Then remove the streaming placeholder message
      setMessages(prev => prev.filter(msg => msg.id !== botId));
      
      // Finally add error message
      const errorMsg = {
        id: Date.now() + 2,
        text: "⚠️ Error connecting to legal analysis service. Please try again.",
        sender: "bot",
        timestamp: new Date()
      };
      
      setMessages(prev => [...prev, errorMsg]);
      
      // Save the conversation with error message
      saveChat([...updatedMessages, errorMsg]);
    }
  };

  /* ================= FILE UPLOAD ================= */
  const uploadFile = () => {
    fileInputRef.current.click();
  };

const handleFileUpload = async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  if (!hasInteracted) {
    setShowSidebar(true);
    setHasInteracted(true);
  }

  const userMessage = {
    id: Date.now(),
    text: `📄 Uploaded document: ${file.name}`,
    sender: "user",
    timestamp: new Date()
  };

  setMessages(prev => [...prev, userMessage]);
  setIsTyping(true);

  const formData = new FormData();
  formData.append("file", file);

  try {
    const response = await fetch("http://localhost:4000/chat/upload", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: formData
    });

    if (!response.ok) throw new Error("Upload failed");

    const data = await response.json();

    const botMessage = {
      id: Date.now() + 1,
      text: `Document processed successfully. ${data.chunks} chunks indexed. You can now ask questions based on this document.`,
      sender: "bot",
      timestamp: new Date()
    };

    setMessages(prev => [...prev, botMessage]);

  } catch (error) {
    console.error("Upload Error:", error);

    setMessages(prev => [
      ...prev,
      {
        id: Date.now() + 1,
        text: "⚠️ Document processing failed.",
        sender: "bot",
        timestamp: new Date()
      }
    ]);
  }

  setIsTyping(false);
};

  return (
    <Layout>
      <div className="chatbot-page">
        <div className="chatbot-container">
          
          {/* Header */}
          <div className="chatbot-header">
            <h1>
              <span className="shimmer-text">⚖️ BNS Legal Assistant</span>
            </h1>
            <p>RAG-powered legal analysis • IPC to BNS mapping • Semantic search</p>
          </div>

          <div className={`chatbot-main ${showSidebar ? 'with-sidebar' : 'full-chat'}`}>

            {/* Left Panel - Sidebar */}
            <div className={`chat-sidebar ${showSidebar ? 'visible' : 'hidden'}`}>
              
              {/* New Chat Button */}
              <div className="sidebar-section">
                <button className="new-chat-btn" onClick={newChat}>
                  <span className="new-chat-icon">+</span>
                  <span className="new-chat-text">New Conversation</span>
                </button>
              </div>
              
              {/* Previous Chats */}
              <div className="sidebar-section">
                <h3>
                  <span className="section-icon">📋</span>
                  Previous Chats
                </h3>
                <div className="chat-list">
                  {chatList.length === 0 ? (
                    <div className="empty-state">
                      <span className="empty-icon">💬</span>
                      <p>No saved chats</p>
                    </div>
                  ) : (
                    chatList.map(chat => (
                      <div key={chat.chatId} className="chat-item">
                        <button
                          className={`chat-item-btn ${chatId === chat.chatId ? 'active' : ''}`}
                          onClick={() => loadChat(chat.chatId)}
                        >
                          <span className="chat-icon">📄</span>
                          <span className="chat-title-text">{chat.title || "Untitled Chat"}</span>
                        </button>
                        <button
                          className="chat-delete-btn"
                          onClick={() => deleteChat(chat.chatId)}
                          aria-label="Delete chat"
                        >
                          ×
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Document Upload */}
              <div className="sidebar-section">
                <h3>
                  <span className="section-icon">📁</span>
                  Upload Document
                </h3>
                <button className="upload-btn" onClick={uploadFile}>
                  Choose File
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  style={{ display: "none" }}
                  accept=".pdf,.doc,.docx,.txt"
                  onChange={handleFileUpload}
                />
                <p className="upload-hint">
                  PDF, DOC, DOCX, TXT
                </p>
              </div>

              {/* Info Section */}
              <div className="sidebar-section info-section">
                <h3>
                  <span className="section-icon">ℹ️</span>
                  About
                </h3>
                <p className="info-text">
                  RAG system using BGE-large embeddings and FAISS for semantic search.
                  Retrieves top 8 relevant sections with similarity threshold 0.40.
                </p>
              </div>
            </div>

            {/* Right Panel - Chat Interface */}
            <div className="chat-interface">
              
              {/* Messages Area */}
              <div className="messages-container">
                <div className="messages-wrapper">
                  {messages.length === 0 ? (
                    <div className="welcome-screen">
                      <div className="welcome-icon">⚖️</div>
                      <h2>BNS Legal Assistant</h2>
                      <p>Describe your case for professional legal analysis</p>
                      <div className="example-queries">
                        <button 
                          className="example-query-btn"
                          onClick={() => setInputValue("A person intentionally stabbed another causing death. What are the legal implications under BNS?")}
                        >
                          "Intentional stabbing causing death"
                        </button>
                        <button 
                          className="example-query-btn"
                          onClick={() => setInputValue("Someone took money from a bank account using stolen credentials. What BNS sections apply?")}
                        >
                          "Bank fraud with stolen credentials"
                        </button>
                        <button 
                          className="example-query-btn"
                          onClick={() => setInputValue("A person was threatened with death if they didn't transfer property. Analyze under BNS.")}
                        >
                          "Criminal intimidation for property"
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {messages.map((msg) => (
                        <div key={msg.id} className={`message-item ${msg.sender}`}>
                          <div className="message-avatar">
                            {msg.sender === "bot" ? "⚖️" : "👤"}
                          </div>
                          <div className="message-bubble">
                            {msg.sender === "bot" ? (
                              <div 
                                className="message-text formatted-analysis"
                                dangerouslySetInnerHTML={{ 
                                  __html: msg.formattedText || formatLegalAnalysis(msg.text) 
                                }}
                              />
                            ) : (
                              <div className="message-text">{msg.text}</div>
                            )}
                            <div className="message-time">
                              {new Date(msg.timestamp).toLocaleTimeString([], { 
                                hour: '2-digit', 
                                minute: '2-digit' 
                              })}
                            </div>
                          </div>
                        </div>
                      ))}
                      
                      {/* {isTyping && (
                        <div className="message-item bot">
                          <div className="message-avatar">⚖️</div>
                          <div className="typing-indicator">
                            <span></span>
                            <span></span>
                            <span></span>
                          </div>
                        </div>
                      )} */}
                    </>
                  )}
                  
                  <div ref={messagesEndRef} />
                </div>
              </div>

              {/* Input Form */}
              <form className="chat-input-form" onSubmit={handleSend}>
                <input
                  type="text"
                  className="chat-input-field"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Describe your case for legal analysis..."
                  autoFocus
                />
                <button 
                  type="submit" 
                  className="chat-send-btn"
                  disabled={!inputValue.trim() || isTyping}
                >
                  {isTyping ? 'Analyzing...' : 'Analyze'}
                </button>
              </form>

              {/* Footer Note */}
              <div className="chat-footer">
                <p className="disclaimer">
                  RAG-based legal analysis • Retrieves from 358 BNS sections • Similarity threshold 0.40
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}