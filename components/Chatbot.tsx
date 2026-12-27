
import React, { useState, useRef, useEffect } from 'react';
import type { ChatMessage, GroundingSource, PersonalFinanceData } from '../types';
import type { GeminiCallMeta } from '../services/geminiService';
import { XMarkIcon, PaperAirplaneIcon } from './Icons';

interface ChatbotProps {
  data?: PersonalFinanceData;
  geminiMeta?: GeminiCallMeta;
}

interface BotMessage extends ChatMessage {
  sources?: GroundingSource[];
}

const Chatbot: React.FC<ChatbotProps> = ({ data, geminiMeta }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<BotMessage[]>([]);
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
        text: 'Hello! I am Finsight Bot, your Indian market financial research assistant. Ask me about inflation, portfolio allocation, or macro terms.'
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

    const userMessage: BotMessage = { role: 'user', text: inputValue };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputValue('');
    setIsLoading(true);
    setMessages(prev => [...prev, { role: 'model', text: '' }]);

    try {
      const prompt = newMessages.map(m => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n') + '\nAssistant: ';
      const contextSnippet = data
        ? `\nDeterministic Engine Context (INR base): Monthly Income=${data.postTaxIncome}, Monthly Expenses=${data.totalExpenses}, Savings Rate=${data.savingsRate.toFixed(1)}%, Personal Inflation=${data.personalInflation.toFixed(2)}%, Portfolio Value=${data.totalInvestmentValue}, Portfolio CAGR=${data.investmentCAGR.toFixed(2)}%.`
        : '';

      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          modelName: 'gemini-helium',
          tools: [{ type: 'google_search' }],
          systemInstruction:
            "You are Finsight Bot, an educational financial research assistant for the Indian market. FinSight's deterministic engine calculates all portfolio/inflation figures—never invent numbers, stock prices, or rupee estimates. Keep answers concise and not regulated financial advice." +
            contextSnippet
        })
      });

      const payload = (await response.json()) as {
        text?: string;
        sources?: GroundingSource[];
        error?: string;
      };

      if (!response.ok) {
        const errMsg = payload.error || `Gemini request failed (${response.status})`;
        geminiMeta?.onError?.(errMsg, response.status === 429);
        throw new Error(errMsg);
      }

      geminiMeta?.onSuccess?.();
      setMessages(prev => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: 'model',
          text: payload.text || "Sorry, I couldn't understand that.",
          sources: Array.isArray(payload.sources) ? payload.sources : [],
        };
        return updated;
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to reach Gemini assistant.';
      geminiMeta?.onError?.(msg, msg.includes('429'));
      setMessages(prev => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: 'model',
            text: `Research assistant unavailable: ${msg}`,
          };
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
        className="fixed bottom-6 right-6 bg-[#0B1426] dark:bg-[#2563EB] text-white p-4 rounded-full shadow-lg hover:bg-[#162238] dark:hover:bg-blue-700 transition-transform transform hover:scale-105 z-50 border border-slate-700 dark:border-blue-500/40 print:hidden"
        aria-label="Open Chatbot"
      >
        <span className="material-symbols-outlined">chat</span>
      </button>

      {isOpen && (
        <div className="fixed bottom-24 right-6 w-[calc(100%-3rem)] max-w-sm h-full max-h-[600px] bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl flex flex-col z-50 text-slate-900 dark:text-white overflow-hidden print:hidden">
          <header className="bg-[#0B1426] text-white p-4 flex justify-between items-center border-b border-slate-800">
            <h3 className="font-bold text-base">Finsight Research Bot</h3>
            <button onClick={handleToggle} aria-label="Close Chatbot" className="text-slate-300 hover:text-white">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </header>
          
          <div className="flex-1 p-4 overflow-y-auto bg-[#F7F9FC] dark:bg-[#080F1C]">
            <div className="space-y-4">
              {messages.map((msg, index) => (
                <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[80%] p-3 rounded-lg text-sm ${msg.role === 'user' ? 'bg-[#2563EB] text-white' : 'bg-white dark:bg-[#172338] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100'}`}>
                    <div>{msg.text || <span className="inline-block w-2 h-4 bg-slate-400 animate-pulse rounded-sm"></span>}</div>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                        <p className="font-semibold">Sources:</p>
                        {msg.sources.slice(0, 3).map((src, sIdx) => (
                          <a
                            key={sIdx}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-[#2563EB] dark:text-sky-300 hover:underline"
                          >
                            {src.title || src.uri}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {isLoading && messages[messages.length - 1]?.role !== 'model' && (
                  <div className="flex justify-start">
                    <div className="max-w-[80%] p-3 rounded-lg bg-white dark:bg-[#172338] border border-slate-200 dark:border-slate-700">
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

          <footer className="p-3 bg-white dark:bg-[#111B2E] border-t border-slate-200 dark:border-slate-700">
            <form onSubmit={handleSendMessage} className="flex items-center space-x-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask a question..."
                className="flex-1 p-2 bg-slate-50 dark:bg-[#0B1426] border border-slate-300 dark:border-slate-700 rounded-md focus:ring-2 focus:ring-primary focus:border-transparent text-sm text-slate-900 dark:text-white"
                disabled={isLoading}
              />
              <button
                type="submit"
                className="bg-[#2563EB] text-white p-2.5 rounded-md disabled:bg-slate-400 dark:disabled:bg-slate-600 hover:bg-blue-700 transition-colors"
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
