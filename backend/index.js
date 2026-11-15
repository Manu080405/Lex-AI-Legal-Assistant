
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const axios = require("axios");
require("dotenv").config();

const multer = require("multer");
const FormData = require("form-data");

const app = express();

// ============================================================
// CONFIGURATION
// ============================================================

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;
const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://localhost:8000";

app.use(express.json());

app.use(cors({
  origin: process.env.FRONTEND_URL || true,
  methods: ["GET", "POST", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));

// ============================================================
// DATABASE
// ============================================================

mongoose.connect(MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => {
    console.error("MongoDB Connection Error:", err.message);
    process.exit(1);
  });

// ============================================================
// MODELS
// ============================================================

const User = mongoose.model("User", {
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    unique: true,
    required: true,
    lowercase: true,
    trim: true
  },
  password: {
    type: String,
    required: true
  },
  organization: {
    type: String,
    default: ""
  },
  role: {
    type: String,
    default: "legal_user"
  },
  isVerified: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Chat = mongoose.model("Chat", {
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true
  },
  chatId: {
    type: String,
    required: true
  },
  title: String,
  messages: Array,
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// ============================================================
// AUTH MIDDLEWARE
// ============================================================

const auth = (req, res, next) => {
  const header = req.headers.authorization;

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({
      msg: "No valid token provided"
    });
  }

  try {
    const token = header.split(" ")[1];

    const decoded = jwt.verify(token, JWT_SECRET);

    req.userId = decoded.id;

    next();
  } catch (err) {
    return res.status(401).json({
      msg: "Invalid or expired token"
    });
  }
};

// ============================================================
// PASSWORD VALIDATION
// ============================================================

const passwordRegex =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

// ============================================================
// SIGNUP
// ============================================================

app.post("/auth/signup", async (req, res) => {
  try {
    const { name, email, password, organization } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        msg: "Name, email and password are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        msg: "Please enter a valid email address."
      });
    }

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        msg: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
      });
    }

    const existing = await User.findOne({
      email: normalizedEmail
    });

    if (existing) {
      return res.status(409).json({
        msg: "User already exists. Please log in."
      });
    }

    const hashed = await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashed,
      organization: organization?.trim() || "",
      isVerified: true
    });

    return res.status(201).json({
      msg: "Signup successful. You can now log in.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        organization: user.organization
      }
    });

  } catch (err) {
    console.error("Signup Error:", err);

    if (err.code === 11000) {
      return res.status(409).json({
        msg: "An account with this email already exists."
      });
    }

    return res.status(500).json({
      msg: "Server error during signup."
    });
  }
});

// ============================================================
// LOGIN
// ============================================================

app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        msg: "Email and password are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    const user = await User.findOne({
      email: normalizedEmail
    });

    if (!user) {
      return res.status(401).json({
        msg: "Invalid email or password."
      });
    }

    const match = await bcrypt.compare(
      password,
      user.password
    );

    if (!match) {
      return res.status(401).json({
        msg: "Invalid email or password."
      });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user._id },
      JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.json({
      msg: "Login successful.",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        organization: user.organization,
        role: user.role
      }
    });

  } catch (err) {
    console.error("Login Error:", err);

    return res.status(500).json({
      msg: "Server error during login."
    });
  }
});

// ============================================================
// CHAT ROUTES
// ============================================================

app.post("/chat/save", auth, async (req, res) => {
  try {
    const { chatId, messages } = req.body;

    if (!chatId || !Array.isArray(messages)) {
      return res.status(400).json({
        msg: "Valid chat ID and messages are required."
      });
    }

    const firstUserMsg = messages.find(
      (m) => m.sender === "user"
    );

    const title = firstUserMsg
      ? String(firstUserMsg.text || "").slice(0, 50)
      : "New Legal Discussion";

    const existing = await Chat.findOne({
      userId: req.userId,
      chatId
    });

    if (existing) {
      existing.messages = messages;
      existing.title = title;

      await existing.save();
    } else {
      await Chat.create({
        userId: req.userId,
        chatId,
        title,
        messages
      });
    }

    return res.json({
      msg: "Chat saved successfully."
    });

  } catch (err) {
    console.error("Chat Save Error:", err);

    return res.status(500).json({
      msg: "Failed to save chat."
    });
  }
});

// Get all chats
app.get("/chat/list", auth, async (req, res) => {
  try {
    const chats = await Chat.find({
      userId: req.userId
    }).sort({ createdAt: -1 });

    return res.json(chats);

  } catch (err) {
    console.error("Chat List Error:", err);

    return res.status(500).json({
      msg: "Failed to retrieve chats."
    });
  }
});

// Get individual chat
app.get("/chat/:chatId", auth, async (req, res) => {
  try {
    const chat = await Chat.findOne({
      userId: req.userId,
      chatId: req.params.chatId
    });

    if (!chat) {
      return res.status(404).json({
        msg: "Chat not found."
      });
    }

    return res.json(chat);

  } catch (err) {
    return res.status(500).json({
      msg: "Failed to retrieve chat."
    });
  }
});

// Delete chat
app.delete("/chat/:chatId", auth, async (req, res) => {
  try {
    await Chat.deleteOne({
      userId: req.userId,
      chatId: req.params.chatId
    });

    return res.json({
      msg: "Chat deleted successfully."
    });

  } catch (err) {
    return res.status(500).json({
      msg: "Failed to delete chat."
    });
  }
});

// ============================================================
// AI PROXY
// ============================================================

app.post("/chat/ai", auth, async (req, res) => {
  try {
    const { message } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({
        msg: "Message is required."
      });
    }

    const response = await axios.post(
      `${AI_SERVICE_URL}/analyze-stream`,
      {
        case_description: message
      },
      {
        responseType: "stream",
        timeout: 180000
      }
    );

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("X-Accel-Buffering", "no");

    response.data.on("error", (err) => {
      console.error("AI Stream Error:", err.message);
      if (!res.headersSent) {
        res.status(502).end("AI service stream failed.");
      } else {
        res.end();
      }
    });

    response.data.pipe(res);

  } catch (err) {
    console.error("AI Error:", err.message);

    return res.status(500).json({
      msg: "AI service error."
    });
  }
});

// ============================================================
// DOCUMENT UPLOAD PROXY
// ============================================================

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024
  }
});

app.post(
  "/chat/upload",
  auth,
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          msg: "No file uploaded."
        });
      }

      const formData = new FormData();

      formData.append(
        "file",
        req.file.buffer,
        req.file.originalname
      );

      const response = await axios.post(
        `${AI_SERVICE_URL}/upload-document`,
        formData,
        {
          headers: formData.getHeaders(),
          timeout: 180000,
          maxBodyLength: Infinity
        }
      );

      return res.json(response.data);

    } catch (err) {
      console.error(
        "Document Upload Error:",
        err.message
      );

      return res.status(500).json({
        msg: "Document processing failed."
      });
    }
  }
);

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/", (req, res) => {
  res.json({
    status: "Backend running",
    service: "Legal Chatbot API"
  });
});

// ============================================================
// SERVER
// ============================================================

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
