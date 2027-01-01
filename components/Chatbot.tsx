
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
        className="editorial-dock-btn fixed bottom-6 right-5 sm:right-8 bg-[#9A3412] dark:bg-[#EA580C] text-white z-50 print:hidden"
        aria-label="Open Chatbot"
      >
        <span className="material-symbols-outlined text-[20px]">chat</span>
      </button>

      {isOpen && (
        <div className="fixed bottom-20 right-5 sm:right-8 w-[calc(100%-2.5rem)] max-w-sm h-[70vh] max-h-[560px] bg-white dark:bg-[#1C1D20] border-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 rounded-none shadow-[6px_6px_0_rgba(28,29,31,0.22)] flex flex-col z-50 text-[#1C1D1F] dark:text-[#F3EFE6] overflow-hidden print:hidden">
          <header className="bg-[#1C1D1F] dark:bg-[#0E0E10] text-[#F7F5F0] px-4 py-3 flex justify-between items-center border-b border-[#1C1D1F] dark:border-[#F3EFE6]/20">
            <div>
              <h3 className="font-serif text-xl font-bold leading-none">
                Fin<em className="text-[#FDBA74]">Sight</em> Bot
              </h3>
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-[#A8A29E] mt-1">
                Research Assistant
              </p>
            </div>
            <button onClick={handleToggle} aria-label="Close Chatbot" className="text-[#F7F5F0]/75 hover:text-white p-1">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </header>
          
          <div className="flex-1 p-4 overflow-y-auto bg-[#F7F5F0] dark:bg-[#141416]">
            <div className="space-y-3">
              {messages.map((msg, index) => (
                <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] p-3 rounded-none text-sm leading-relaxed ${msg.role === 'user' ? 'bg-[#1C1D1F] dark:bg-[#EA580C] text-[#F7F5F0]' : 'bg-white dark:bg-[#1C1D20] border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/15 text-[#1C1D1F] dark:text-[#F3EFE6]'}`}>
                    <div>{msg.text || <span className="inline-block w-2 h-4 bg-[#9A3412]/50 animate-pulse"></span>}</div>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 space-y-1 font-mono text-[10px] text-[#5A5D64] dark:text-[#A8A29E]">
                        <p className="font-bold uppercase tracking-[0.08em]">Sources:</p>
                        {msg.sources.slice(0, 3).map((src, sIdx) => (
                          <a
                            key={sIdx}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-[#9A3412] dark:text-[#F97316] underline"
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
                    <div className="max-w-[80%] p-3 rounded-none bg-white dark:bg-[#1C1D20] border border-[#1C1D1F]/20 dark:border-[#F3EFE6]/15">
                      <div className="flex items-center space-x-1">
                          <span className="w-1.5 h-1.5 bg-[#9A3412] animate-pulse delay-75"></span>
                          <span className="w-1.5 h-1.5 bg-[#9A3412] animate-pulse delay-150"></span>
                          <span className="w-1.5 h-1.5 bg-[#9A3412] animate-pulse delay-300"></span>
                      </div>
                    </div>
                  </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          </div>

          <footer className="p-3 bg-white dark:bg-[#1C1D20] border-t border-[#1C1D1F]/20 dark:border-[#F3EFE6]/15">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask a research question..."
                className="form-input flex-1 text-xs"
                disabled={isLoading}
              />
              <button
                type="submit"
                className="editorial-btn-accent px-3 py-2"
                disabled={isLoading || !inputValue.trim()}
                aria-label="Send Message"
              >
                <PaperAirplaneIcon className="h-4 w-4" />
              </button>
            </form>
          </footer>
        </div>
      )}
    </>
  );
};

export default Chatbot;
