import React, { useState, useRef, useEffect } from "react";
import { MessageSquare, Send, Sparkles, X, User, ArrowDown, HelpCircle } from "lucide-react";
import { ChatMessage, CommunityIssue } from "../types";

interface CivicAssistantProps {
  issues: CommunityIssue[];
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_QUERIES = [
  "What is the highest priority issue right now?",
  "What issues exist on Grand Avenue?",
  "How can I earn a Volunteer Badge?",
  "Tell me about the water main leak status."
];

export default function CivicAssistant({ issues, isOpen, onClose }: CivicAssistantProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "model",
      content: "Hello! I am your AI Civic Assistant. I can help you monitor complaints, lookup resolving progress, search nearby issues, or learn how to earn points. Ask me anything!",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend: string) => {
    if (!textToSend.trim() || isLoading) return;

    const userMsg: ChatMessage = {
      id: Math.random().toString(),
      role: "user",
      content: textToSend,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages(prev => [...prev, userMsg]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: textToSend,
          chatHistory: messages.map(m => ({ role: m.role, content: m.content })),
          issuesContext: issues.map(iss => ({
            category: iss.category,
            status: iss.status,
            severity: iss.severity,
            priorityScore: iss.priorityScore,
            address: iss.location.address,
            reporter: iss.reporterName,
            createdAt: iss.createdAt,
            department: iss.department
          }))
        })
      });

      const data = await response.json();
      const modelMsg: ChatMessage = {
        id: Math.random().toString(),
        role: "model",
        content: data.reply || "I'm sorry, I'm having trouble retrieving database context right now.",
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages(prev => [...prev, modelMsg]);

    } catch (err) {
      console.error(err);
      setMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          role: "model",
          content: "I apologize, but I encountered an error connecting to the municipal chatbot system.",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-6 right-6 z-50 w-96 h-[550px] bg-[#0c0c0e] border border-slate-800 rounded-2xl shadow-2xl flex flex-col justify-between overflow-hidden">
      {/* Header */}
      <div className="bg-gradient-to-r from-indigo-500 to-purple-600 p-4 text-white flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2">
          <div className="bg-white/20 p-1.5 rounded-lg backdrop-blur-sm">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div className="text-left">
            <h3 className="text-sm font-bold text-white tracking-tight">AI Civic Assistant</h3>
            <p className="text-[10px] text-indigo-200 font-medium leading-none">Powered by Gemini AI</p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="text-white hover:bg-white/10 rounded-full p-1.5 transition"
        >
          <X className="w-4.5 h-4.5" />
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#09090b]/40">
        {messages.map((msg) => {
          const isModel = msg.role === "model";
          return (
            <div
              key={msg.id}
              className={`flex gap-2.5 max-w-[85%] ${isModel ? "mr-auto text-left" : "ml-auto flex-row-reverse text-right"}`}
            >
              {/* Avatar circle */}
              <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                isModel ? "bg-indigo-600 text-white" : "bg-indigo-950 text-indigo-300 border border-indigo-500/30"
              }`}>
                {isModel ? <Sparkles className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
              </div>

              {/* Message Bubble */}
              <div>
                <div className={`p-3 rounded-2xl text-xs leading-relaxed ${
                  isModel 
                    ? "bg-[#09090b] text-slate-100 rounded-tl-none border border-slate-800" 
                    : "bg-indigo-600 text-white rounded-tr-none font-medium shadow-md border border-indigo-500/20 shadow-indigo-950/40"
                }`}>
                  {msg.content.split("\n").map((para, i) => (
                    <p key={i} className={i > 0 ? "mt-1.5" : ""}>
                      {para}
                    </p>
                  ))}
                </div>
                <span className="text-[8px] text-slate-500 font-mono mt-1 block">
                  {msg.timestamp}
                </span>
              </div>
            </div>
          );
        })}
        {isLoading && (
          <div className="flex gap-2.5 mr-auto max-w-[85%] text-left animate-pulse">
            <div className="w-7 h-7 rounded-full bg-slate-850 flex items-center justify-center">
              <Sparkles className="w-3.5 h-3.5 text-slate-500" />
            </div>
            <div>
              <div className="p-3 bg-[#09090b] border border-slate-800 text-slate-400 rounded-2xl rounded-tl-none text-xs">
                AI is fetching current database context...
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Suggestions and Input box */}
      <div className="bg-[#0c0c0e] border-t border-slate-850 p-3 space-y-3">
        {/* Suggested Quick Queries */}
        <div className="space-y-1.5 text-left">
          <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <HelpCircle className="w-3 h-3 text-indigo-400" />
            Quick Suggestion Questions:
          </span>
          <div className="flex flex-wrap gap-1">
            {QUICK_QUERIES.map((query, index) => (
              <button
                key={index}
                onClick={() => handleSendMessage(query)}
                className="text-[10px] px-2.5 py-1 bg-[#09090b] hover:bg-[#121216] text-slate-300 rounded-lg border border-slate-800 text-left truncate max-w-full transition"
              >
                {query}
              </button>
            ))}
          </div>
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSendMessage(input);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your civic question..."
            className="flex-1 px-3 py-2 bg-[#09090b] border border-slate-800 rounded-xl text-xs text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 transition"
          />
          <button
            type="submit"
            disabled={!input.trim() || isLoading}
            className="p-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 text-white disabled:text-slate-600 rounded-xl font-bold transition shadow-md cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
