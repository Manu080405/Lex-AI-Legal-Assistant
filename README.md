
<<<<<<< HEAD
<div align="center">

<img src="https://img.shields.io/badge/version-1.0.0--beta-blue?style=for-the-badge" alt="Version"/>
<img src="https://img.shields.io/badge/license-Research%20%26%20Education-green?style=for-the-badge" alt="License"/>
<img src="https://img.shields.io/badge/status-Active-brightgreen?style=for-the-badge" alt="Status"/>
<img src="https://img.shields.io/badge/branch-adii-orange?style=for-the-badge" alt="Branch"/>

# ⚖️ LexAI

### AI-Powered Legal Research & Analysis System for Indian Criminal Law

*Semantic search and intelligent analysis of the Bharatiya Nyaya Sanhita (BNS) with IPC-to-BNS transition mapping*

---

[Features](#-features) · [Architecture](#-architecture) · [Tech Stack](#-tech-stack) · [Setup](#-setup--installation) · [API Docs](#-api-documentation) · [Usage](#-usage-guide) · [Disclaimer](#️-disclaimer)

</div>

---

## 📌 Overview

**LexAI** is an intelligent Retrieval-Augmented Generation (RAG) system designed to assist in understanding and analyzing criminal law provisions in India. It provides semantic search and detailed analysis of the **Bharatiya Nyaya Sanhita (BNS)** — India's new criminal code — with intelligent IPC-to-BNS mapping to facilitate the transition from the legacy Indian Penal Code.

The system combines advanced natural language processing, vector similarity search, and large language models to deliver comprehensive legal insights, including applicable sections, essential offense ingredients, legal reasoning, and prescribed punishments.

> ⚠️ **Disclaimer**: LexAI is a research prototype. It must **not** be used as a substitute for professional legal advice. Always consult qualified legal professionals for actual legal matters.

---

## ✨ Features

### 🔍 Semantic Search
- Search across **358+ BNS sections** using natural language queries
- Find relevant legal provisions based on case descriptions
- Similarity scoring with configurable thresholds *(default: 0.30)*
- Fast retrieval using **FAISS vector indexing**

### 📚 Comprehensive Knowledge Base
- **358 BNS Sections** fully indexed and searchable
- **500+ IPC Sections** mapped to their BNS equivalents
- **20 Chapters** covering all offense categories
- Complete statutory text with explanations, illustrations, and exceptions
- Bidirectional IPC ↔ BNS mapping

### 🤖 AI-Powered Legal Analysis
- Automatic query reformulation for improved search accuracy
- LLM-based analysis generation covering:
  - Relevant BNS section identification
  - Essential ingredients of the offense
  - Legal reasoning and precedents
  - Prescribed punishments and penalties
- Real-time **streaming responses** for interactive analysis

### 💬 Interactive Chatbot Interface
- Multi-turn conversations with legal context awareness
- Persistent chat history with search and filtering
- Suggested prompts to guide legal research
- Specialized legal response renderer with expandable sections
- Real-time thinking animations during processing

### 🔐 User Authentication & Management
- Secure **JWT-based authentication** (2-hour token expiry)
- Email provider validation (Gmail, Yahoo, Outlook, Hotmail)
- Strong password enforcement (uppercase, lowercase, numbers, special chars)
- **Bcrypt** password hashing with salt rounds
- Persistent user profiles and chat history

### 🗂️ IPC to BNS Migration Guide
- Side-by-side navigation between old IPC and new BNS provisions
- Clear mapping of corresponding sections and their differences
- Built to help legal professionals transition to the new code

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Frontend (React)                      │
│      Chatbot Interface │ Auth │ Home │ Chat History      │
└─────────────────────────┬───────────────────────────────┘
                          │ HTTP / Axios
┌─────────────────────────▼───────────────────────────────┐
│                  Backend (Express.js)                    │
│     Auth │ Chat Management │ API Orchestration           │
│     /signup  /login  /chats  /analyze-case               │
└─────────────────────────┬───────────────────────────────┘
                          │ HTTP / Axios
┌─────────────────────────▼───────────────────────────────┐
│             AI Service (FastAPI + Python)                │
│     Query Reformulation │ FAISS Retrieval │ LLM          │
│     Semantic Search │ Legal Analysis │ Streaming         │
└─────────────────────────┬───────────────────────────────┘
              ┌───────────┴───────────┐
              │ File I/O              │ DB Queries
┌─────────────▼──────────┐  ┌────────▼──────────────────┐
│   Knowledge Base        │  │        MongoDB             │
│  FAISS Index            │  │  User Profiles             │
│  BNS Sections (358)     │  │  Chat History              │
│  IPC-BNS Mapping (500+) │  │  Metadata                  │
└────────────────────────┘  └───────────────────────────┘
```

### 🔄 Data Flow Pipeline

```
User Input
    │
    ▼
Backend (Auth + Request Handling)
    │
    ▼
Query Reformulation  ──── LLM
    │
    ▼
FAISS Semantic Search  ──── BNS Embeddings
    │
    ▼
Top-k Sections Retrieved (k=5, threshold=0.30)
    │
    ▼
LLM Legal Analysis Generation (Streaming)
    │
    ▼
Frontend Renderer  ──── Chat Persistence (MongoDB)
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 19.2.0, Vite, React Router DOM 7.12.0, Axios 1.13.2 |
| **Backend** | Node.js, Express.js 5.2.1, JWT, bcryptjs |
| **Database** | MongoDB 9.1.3 |
| **AI / ML** | FastAPI, FAISS, Sentence Transformers (`BAAI/bge-large-en-v1.5`) |
| **LLM** | Ollama (Gemma model) |
| **Data** | JSON files for BNS sections and IPC-BNS mappings |
| **Python** | 3.8+ |

---

## 📁 Project Structure

```
mini_project/
│
├── frontend/                        # React frontend application
│   ├── src/
│   │   ├── App.jsx                  # Main app component with routes
│   │   ├── main.jsx                 # React entry point
│   │   ├── Chatbot.jsx              # Main chatbot interface
│   │   ├── Home.jsx                 # Landing page with feature showcase
│   │   ├── Auth.jsx                 # Login / Signup component
│   │   ├── Layout.jsx               # Navigation wrapper
│   │   ├── ProtectedRoute.jsx       # Auth protection wrapper
│   │   ├── *.css                    # Component-specific styles
│   │   └── assets/                  # Images and static files
│   ├── package.json
│   ├── vite.config.js
│   └── index.html
│
├── backend/                         # Express.js backend server
│   ├── index.js                     # Main server
│   │   ├── Auth routes              # /signup, /login
│   │   ├── Chat routes              # /chats, /chats/:id
│   │   ├── AI integration           # /analyze-case, /analyze-case-stream
│   │   ├── Auth middleware
│   │   └── Error handling
│   ├── package.json
│   └── .env                         # Environment variables (not committed)
│
├── ai-service/legal_rag/            # Python ML pipeline
│   ├── main.py                      # FastAPI application entry point
│   ├── pipeline.py                  # RAG pipeline (streaming + non-streaming)
│   ├── retriever.py                 # FAISS-based semantic search
│   ├── llm_ollama.py                # LLM integration (Gemma)
│   ├── requirements.txt             # Python dependencies
│   ├── faiss_max.bin                # Pre-computed FAISS index
│   ├── faiss_max.pkl                # Index metadata
│   ├── bns_max.json                 # BNS sections database
│   ├── bns_ipc_map_updated.json     # IPC-to-BNS mapping
│   ├── embeddings_max.pkl           # Pre-computed embeddings
│   └── venv/                        # Python virtual environment
│
├── bns_ipc_map_updated.json         # Root-level reference mapping
├── README.md
└── .gitignore
```

---

## ⚙️ Setup & Installation

### Prerequisites

- **Node.js** 16+ and npm
- **Python** 3.8+
- **MongoDB** (local or cloud instance)
- **Ollama** (for LLM inference)

---

### 1. Frontend Setup

```bash
cd frontend
npm install
```

Create `.env` in the `frontend/` directory:

```env
VITE_API_URL=http://localhost:5000
```

---

### 2. Backend Setup

```bash
cd backend
npm install
```

Create `.env` in the `backend/` directory:

```env
MONGODB_URI=mongodb://localhost:27017/lexai
JWT_SECRET=your_secret_key_here
PORT=5000
AI_SERVICE_URL=http://localhost:8000
```

---

### 3. AI Service Setup

```bash
cd ai-service/legal_rag
python -m venv venv

# Activate virtual environment
source venv/bin/activate          # macOS / Linux
venv\Scripts\activate             # Windows

pip install -r requirements.txt
```

Ensure Ollama is running with the Gemma model:

```bash
ollama run gemma
```

---

### 🚀 Running the Application

Open three separate terminals:

```bash
# Terminal 1 — AI Service (http://localhost:8000)
cd ai-service/legal_rag
source venv/bin/activate
python main.py

# Terminal 2 — Backend (http://localhost:5000)
cd backend
npm start

# Terminal 3 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

Visit **http://localhost:5173** to access LexAI.

---

## 📡 API Documentation

### Authentication

#### `POST /api/auth/signup`
Create a new user account.

```json
// Request
{
  "email": "user@gmail.com",
  "password": "SecurePass123!",
  "fullName": "John Doe"
}

// Response
{
  "token": "<jwt_token>",
  "user": { "id": "...", "email": "...", "fullName": "..." }
}
```

#### `POST /api/auth/login`
Authenticate an existing user.

```json
// Request
{
  "email": "user@gmail.com",
  "password": "SecurePass123!"
}

// Response
{
  "token": "<jwt_token>",
  "user": { "id": "...", "email": "...", "fullName": "..." }
}
```

---

### Chat Management

> All chat endpoints require `Authorization: Bearer <token>`

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/chats` | Retrieve all chats for the authenticated user |
| `POST` | `/api/chats` | Create a new chat |
| `GET` | `/api/chats/:id` | Get a specific chat by ID |
| `PUT` | `/api/chats/:id` | Update title or add a message |
| `DELETE` | `/api/chats/:id` | Delete a chat |

---

### AI Analysis

#### `POST /api/analyze-case`
Get a complete legal analysis for a case description.

```json
// Request
{
  "caseDescription": "A stole B's property worth ₹5000..."
}

// Response
{
  "relevantSections": [
    { "section": "BNS 304", "score": 0.95 }
  ],
  "analysis": {
    "sections": "...",
    "ingredients": "...",
    "reasoning": "...",
    "punishment": "..."
  }
}
```

#### `POST /api/analyze-case-stream`
Same request format — response is **streamed** as Server-Sent Events for real-time display.

---

## 📖 Usage Guide

### For Lawyers & Legal Professionals
1. Sign up and log in with your email
2. Describe your case or legal scenario in natural language
3. LexAI returns the most relevant BNS sections with similarity scores
4. Review structured analysis: applicable sections, offense ingredients, legal reasoning, punishments
5. Save analyses in persistent chat history
6. Use IPC-to-BNS mapping for code transition reference

### For Law Students
1. Explore the **Home** page to understand the BNS structure
2. Test case scenarios through the chatbot
3. Learn how different sections apply to real-world situations
4. Review explanations and legal reasoning in an accessible format

### For Researchers
1. Leverage semantic search to find related provisions across the BNS
2. Analyze legal patterns across sections and chapters
3. Use IPC-BNS mapping for comparative legal research
4. Export chat history for documentation and annotation

---

## 🔑 Key Algorithms

### Semantic Search (FAISS)
- Pre-trained **Sentence Transformer** embeddings (`BAAI/bge-large-en-v1.5`)
- Converts case descriptions to dense vector embeddings
- Cosine similarity search against indexed BNS section embeddings
- Returns top-5 sections above similarity threshold (0.30)

### Query Reformulation
- LLM rephrases user queries for better semantic alignment with legal text
- Handles legal terminology normalization and ambiguity resolution
- Improves relevance of retrieved sections significantly

### Legal Analysis Generation
- **Ollama Gemma** generates structured legal analysis
- Output sections: applicable provisions, ingredients, reasoning, punishment
- Full **streaming support** for real-time progressive display

---

## 📊 Performance Metrics

| Operation | Latency |
|-----------|---------|
| FAISS Search (358 sections) | ~50–100ms |
| Query Reformulation (LLM) | ~500–1000ms |
| Legal Analysis Generation | ~2–5s (streamed) |
| Auth API Requests | ~100–200ms |
| Chat History Retrieval (MongoDB) | <50ms |

---

## 🔒 Security

### ✅ Implemented
- JWT-based authentication with 2-hour token expiry
- Password hashing with **bcrypt** (10 salt rounds)
- Email provider validation
- CORS middleware configuration
- Protected API endpoints with auth middleware

### ⚠️ Recommendations for Production
- Enforce HTTPS/TLS for all communications
- Implement rate limiting on authentication endpoints
- Add request validation and input sanitization
- Enable MongoDB authentication and at-rest encryption
- Implement audit logging for sensitive operations
- Add CSRF protection
- Consider OAuth2 for third-party access

---

## 🗺️ Roadmap

### ✅ Completed
- Core RAG pipeline with semantic search
- 358 BNS sections fully indexed
- 500+ IPC-to-BNS mappings
- JWT user authentication system
- Chatbot interface with auto-scrolling
- Chat persistence in MongoDB
- Streaming response support
- Query reformulation
- Legal response renderer with section expansion

### 🔄 In Progress
- Embedding optimization for all sections
- Performance improvements

### 📋 Planned
- Case law summaries and precedent analysis
- Sentencing guidelines integration
- Advanced filtering and sorting
- Export functionality (PDF, Word)
- Multi-language support
- Mobile app version
- Offline mode support

---

## 🛠️ Troubleshooting

**AI Service not responding**
```bash
ollama list
ollama run gemma
curl http://localhost:8000/docs
```

**MongoDB connection issues**
```bash
mongod --version
# Verify MONGODB_URI in backend/.env
# Format: mongodb://localhost:27017/lexai
```

**CORS errors**
- Confirm `VITE_API_URL` in frontend `.env` matches the backend URL exactly
- Review CORS configuration in `backend/index.js`

**Chat history not saving**
- Ensure MongoDB is connected and running
- Check that JWT token has not expired (2-hour limit)
- Verify auth middleware is applied to all chat endpoints

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes with clear, descriptive commit messages
4. Test across all three services (frontend, backend, AI service)
5. Submit a pull request with a clear description of the changes

Please ensure your code follows existing project conventions and includes relevant comments.

---

## 📜 Citation

```
LexAI: An AI-Powered Legal Research System for Indian Criminal Law
Bharatiya Nyaya Sanhita (BNS) Analysis and IPC Mapping
Version 1.0.0 (Beta) — March 2026
```

---

## ⚠️ Disclaimer

LexAI is an **AI-powered research and educational tool**. It is **not** a substitute for professional legal advice. The system may contain errors or incomplete information, and all legal information should be independently verified by a qualified legal professional before being relied upon.

---

<div align="center">

**Last Updated**: March 2, 2026 &nbsp;|&nbsp; **Version**: 1.0.0 (Beta) &nbsp;|&nbsp; **Branch**: adii

*Built for legal research and education purposes*

</div>
=======

```
Legal-Chatbot
├─ ai-service
│  ├─ app.py
│  ├─ appdemo.py
│  └─ __pycache__
│     └─ app.cpython-313.pyc
├─ backend
│  ├─ chat-history
│  ├─ index.js
│  ├─ package-lock.json
│  └─ package.json
├─ frontend
│  ├─ eslint.config.js
│  ├─ index.html
│  ├─ package-lock.json
│  ├─ package.json
│  ├─ public
│  │  └─ vite.svg
│  ├─ README.md
│  ├─ src
│  │  ├─ App.css
│  │  ├─ App.jsx
│  │  ├─ assets
│  │  │  └─ react.svg
│  │  ├─ Auth.css
│  │  ├─ Auth.jsx
│  │  ├─ Chatbot.css
│  │  ├─ Chatbot.jsx
│  │  ├─ Home.css
│  │  ├─ Home.jsx
│  │  ├─ index.css
│  │  ├─ Layout.css
│  │  ├─ Layout.jsx
│  │  ├─ main.jsx
│  │  ├─ VerifySuccess.css
│  │  └─ VerifySuccess.jsx
│  └─ vite.config.js
└─ README.md

```
>>>>>>> 8e301c1 (Updated to Newest Version)
