import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import Home from "./Home";
import Auth from "./Auth";
import Chatbot from "./Chatbot";
import VerifySuccess from "./VerifySuccess";

export default function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/chatbot" element={<Chatbot />} />
        <Route path="/verify-success" element={<VerifySuccess />} />
      </Routes>
    </Router>
  );
}