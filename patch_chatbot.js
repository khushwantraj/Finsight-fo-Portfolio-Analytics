const fs = require('fs');

const chatbotContent = `
import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessage } from '../types';
import { ChatBubbleLeftEllipsisIcon, XMarkIcon, PaperAirplaneIcon } from './Icons';

const Chatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(scrollToBottom, [messages]);

  const initializeChat = () => {
    if (messages.length === 0) {
      setMessages([{
        role: 'model',
        text: 'Hello! I am Finsight Bot. How can I help you with your financial questions today?'
      }]);
    }
  };
  
  const handleToggle = () => {
    const newIsOpen = !isOpen;
    setIsOpen(newIsOpen);
    if (newIsOpen) {
      initializeChat();
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', text: inputValue };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputValue('');
    setIsLoading(true);
    setMessages(prev => [...prev, { role: 'model', text: '' }]);

    try {
      const prompt = newMessages.map(m => \`\${m.role === 'user' ? 'User' : 'Assistant'}: \${m.text}\`).join('\\n') + '\\nAssistant: ';
      
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt,
          modelName: 'gemini-2.5-flash',
          systemInstruction: "You are Finsight Bot, a friendly and helpful AI assistant for the Finsight app. Your goal is to answer users' financial questions about the Indian market. Keep your answers concise, educational, and encouraging. Do not provide personalized financial advice."
        })
      });

      if (!response.ok) {
        throw new Error("Failed to get response");
      }
      
      const data = await response.json();
      
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1].text = data.text || "Sorry, I couldn't understand that.";
        return updated;
      });
    } catch (error) {
      console.error("Error sending message:", error);
      setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1].text = "Sorry, I encountered an error. Please try again.";
          return updated;
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <button
        onClick={handleToggle}
        className="fixed bottom-6 right-6 bg-primary-accent text-white p-4 rounded-full shadow-lg hover:bg-purple-700 transition-transform transform hover:scale-110 z-50"
        aria-label="Open Chatbot"
      >
        <span className="material-symbols-outlined">chat</span>
      </button>

      {isOpen && (
        <div className="fixed bottom-24 right-6 w-full max-w-sm h-full max-h-[600px] bg-card-dark border border-slate-700 rounded-lg shadow-2xl flex flex-col z-50 text-white">
          <header className="bg-slate-800 p-4 flex justify-between items-center rounded-t-lg">
            <h3 className="font-bold text-lg">Finsight Bot</h3>
            <button onClick={handleToggle} aria-label="Close Chatbot">
              <XMarkIcon className="h-6 w-6" />
            </button>
          </header>
          
          <div className="flex-1 p-4 overflow-y-auto bg-background-dark">
            <div className="space-y-4">
              {messages.map((msg, index) => (
                <div key={index} className={\`flex \${msg.role === 'user' ? 'justify-end' : 'justify-start'}\`}>
                  <div className={\`max-w-[80%] p-3 rounded-lg \${msg.role === 'user' ? 'bg-primary text-white' : 'bg-slate-700 text-white'}\`}>
                    {msg.text || <span className="inline-block w-2 h-4 bg-slate-500 animate-pulse rounded-sm"></span>}
                  </div>
                </div>
              ))}
              {isLoading && messages[messages.length - 1]?.role !== 'model' && (
                  <div className="flex justify-start">
                    <div className="max-w-[80%] p-3 rounded-lg bg-slate-700">
                      <div className="flex items-center space-x-1">
                          <span className="w-2 h-2 bg-slate-400 rounded-full animate-pulse delay-75"></span>
                          <span className="w-2 h-2 bg-slate-400 rounded-full animate-pulse delay-150"></span>
                          <span className="w-2 h-2 bg-slate-400 rounded-full animate-pulse delay-300"></span>
                      </div>
                    </div>
                  </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          <footer className="p-4 border-t border-slate-700">
            <form onSubmit={handleSendMessage} className="flex items-center space-x-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask a question..."
                className="flex-1 p-2 bg-slate-700 border border-slate-600 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent text-white"
                disabled={isLoading}
              />
              <button
                type="submit"
                className="bg-primary text-white p-2.5 rounded-md disabled:bg-slate-500 hover:bg-blue-700 transition-colors"
                disabled={isLoading || !inputValue.trim()}
                aria-label="Send Message"
              >
                <PaperAirplaneIcon className="h-5 w-5" />
              </button>
            </form>
          </footer>
        </div>
      )}
    </>
  );
};

export default Chatbot;
`;

fs.writeFileSync('components/Chatbot.tsx', chatbotContent);
console.log("Chatbot patched successfully!");
