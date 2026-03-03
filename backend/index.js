const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const axios = require("axios");
const crypto = require("crypto");
require("dotenv").config();

const multer = require("multer");
const FormData = require("form-data");

const Mailjet = require("node-mailjet");

const mailjet = Mailjet.apiConnect(
  process.env.MAILJET_API_KEY,
  process.env.MAILJET_SECRET_KEY
);

const app = express();
app.use(express.json());
app.use(cors());

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || "http://localhost:8000";
const BACKEND_URL = process.env.BACKEND_URL;
const SENDER_EMAIL = process.env.SENDER_EMAIL;

/* ================= DATABASE ================= */

mongoose.connect(MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => {
    console.error("❌ Mongo Error:", err.message);
    process.exit(1);
  });

/* ================= MODELS ================= */

const User = mongoose.model("User", {
  name: { type: String, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  role: { type: String, default: "legal_user" },
  isVerified: { type: Boolean, default: false },
  verificationToken: String,
  createdAt: { type: Date, default: Date.now }
});

const Chat = mongoose.model("Chat", {
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  chatId: { type: String, required: true },
  title: String,
  messages: Array,
  createdAt: { type: Date, default: Date.now }
});

/* ================= AUTH MIDDLEWARE ================= */

const auth = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ msg: "No token provided" });

  try {
    const token = header.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.userId = decoded.id;
    next();
  } catch {
    return res.status(401).json({ msg: "Invalid or expired token" });
  }
};

/* ================= EMAIL FUNCTION ================= */

async function sendVerificationEmail(user, token) {
  const verificationLink = `${BACKEND_URL}/auth/verify/${token}`;

  return mailjet.post("send", { version: "v3.1" }).request({
    Messages: [
      {
        From: {
          Email: SENDER_EMAIL,
          Name: "Legal AI System"
        },
        To: [
          {
            Email: user.email,
            Name: user.name
          }
        ],
        Subject: "Verify your Legal AI Account",
        HTMLPart: `
          <h2>Welcome to Legal AI System</h2>
          <p>Please verify your email by clicking the button below:</p>
          <a href="${verificationLink}" 
             style="padding:10px 20px;background:#1a73e8;color:white;text-decoration:none;border-radius:5px;">
             Verify Account
          </a>
          <p>If you did not create this account, ignore this email.</p>
        `
      }
    ]
  });
}

/* ================= TEST MAIL ROUTE ================= */

app.get("/test-mailjet", async (req, res) => {
  try {
    await mailjet.post("send", { version: "v3.1" }).request({
      Messages: [
        {
          From: {
            Email: SENDER_EMAIL,
            Name: "Legal AI System"
          },
          To: [
            {
              Email: SENDER_EMAIL,
              Name: "Test User"
            }
          ],
          Subject: "Mailjet Test Email",
          HTMLPart: "<h3>Mailjet is working correctly ✅</h3>"
        }
      ]
    });

    res.send("Test email sent successfully!");
  } catch (err) {
    console.error("Mailjet Error:", err);
    res.status(500).send("Failed to send test email.");
  }
});

/* ================= AUTH ROUTES ================= */

app.post("/auth/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password)
      return res.status(400).json({ msg: "All fields required" });

    // 🔐 Strong Password Validation
    const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;

    if (!passwordRegex.test(password)) {
      return res.status(400).json({
        msg: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character."
      });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing)
      return res.status(400).json({ msg: "User already exists" });

    const hashed = await bcrypt.hash(password, 10);
    const verificationToken = crypto.randomBytes(32).toString("hex");

    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hashed,
      verificationToken
    });

    await sendVerificationEmail(user, verificationToken);

    res.status(201).json({
      msg: "Signup successful. Please verify your email before logging in."
    });

  } catch (err) {
    console.error("Signup Error:", err);
    res.status(500).json({ msg: "Server error" });
  }
});

/* ================= VERIFY ROUTE ================= */

app.get("/auth/verify/:token", async (req, res) => {
  try {
    const user = await User.findOne({
      verificationToken: req.params.token
    });

    if (!user)
      return res.redirect(`${process.env.FRONTEND_URL}/verify-failed`);

    user.isVerified = true;
    user.verificationToken = undefined;
    await user.save();

    return res.redirect(`${process.env.FRONTEND_URL}/verify-success`);
  } catch {
    return res.redirect(`${process.env.FRONTEND_URL}/verify-failed`);
  }
});

/* ================= RESEND VERIFICATION ================= */

app.post("/auth/resend-verification", async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user)
      return res.status(400).json({ msg: "User not found" });

    if (user.isVerified)
      return res.status(400).json({ msg: "Account already verified" });

    const newToken = crypto.randomBytes(32).toString("hex");
    user.verificationToken = newToken;
    await user.save();

    await sendVerificationEmail(user, newToken);

    res.json({ msg: "Verification email resent." });

  } catch (err) {
    res.status(500).json({ msg: "Server error" });
  }
});

/* ================= LOGIN ================= */

app.post("/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user)
      return res.status(400).json({ msg: "Invalid credentials" });

    if (!user.isVerified)
      return res.status(403).json({ msg: "Please verify your email first." });

    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return res.status(400).json({ msg: "Invalid credentials" });

    const token = jwt.sign({ id: user._id }, JWT_SECRET, {
      expiresIn: "1d"
    });

    res.json({ token });

  } catch (err) {
    console.error("Login Error:", err);
    res.status(500).json({ msg: "Server error" });
  }
});

/* ================= CHAT ROUTES ================= */

app.post("/chat/save", auth, async (req, res) => {
  try {
    const { chatId, messages } = req.body;

    const firstUserMsg = messages.find(m => m.sender === "user");
    const title = firstUserMsg
      ? firstUserMsg.text.slice(0, 50)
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

    res.json({ msg: "Saved" });
  } catch {
    res.status(500).json({ msg: "Server error" });
  }
});

app.get("/chat/list", auth, async (req, res) => {
  const chats = await Chat.find({ userId: req.userId })
    .sort({ createdAt: -1 });
  res.json(chats);
});

app.get("/chat/:chatId", auth, async (req, res) => {
  const chat = await Chat.findOne({
    userId: req.userId,
    chatId: req.params.chatId
  });

  if (!chat)
    return res.status(404).json({ msg: "Chat not found" });

  res.json(chat);
});

app.delete("/chat/:chatId", auth, async (req, res) => {
  await Chat.deleteOne({
    userId: req.userId,
    chatId: req.params.chatId
  });

  res.json({ msg: "Deleted" });
});

/* ================= AI PROXY ================= */

app.post("/chat/ai", auth, async (req, res) => {
  try {
    const { message } = req.body;

    const response = await axios.post(
      `${AI_SERVICE_URL}/analyze-stream`,
      { case_description: message },
      { responseType: "stream", timeout: 180000 }
    );

    res.setHeader("Content-Type", "text/plain");
    response.data.pipe(res);

  } catch (err) {
    console.error("AI Error:", err.message);
    res.status(500).json({ msg: "AI service error" });
  }
});

/* ================= DOCUMENT UPLOAD PROXY ================= */

const upload = multer();

app.post("/chat/upload", auth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ msg: "No file uploaded" });
    }

    const formData = new FormData();
    formData.append("file", req.file.buffer, req.file.originalname);

    const response = await axios.post(
      `${AI_SERVICE_URL}/upload-document`,
      formData,
      {
        headers: formData.getHeaders(),
        timeout: 180000
      }
    );

    res.json(response.data);

  } catch (err) {
    console.error("Document Upload Error:", err.message);
    res.status(500).json({ msg: "Document processing failed" });
  }
});

/* ================= HEALTH ================= */

app.get("/", (req, res) => {
  res.json({ status: "Backend running" });
});

app.listen(PORT, () => {
  console.log(`🔥 Server running on http://localhost:${PORT}`);
});