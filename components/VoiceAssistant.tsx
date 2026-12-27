

import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, Blob, FunctionDeclaration, Type } from '@google/genai';
import { MicrophoneIcon, StopIcon } from './Icons';
import { ExpenseCategory, Page, Expense } from '../types';


interface VoiceAssistantProps {
    expenses: Expense[];
    onAddExpense: (expense: { name: string; amount: number; category: ExpenseCategory }) => void;
    onAddInvestment: (investment: { name: string; type: string; quantity: number; purchasePrice: number }) => void;
    onUpdateIncome: (amount: number) => void;
    onUpdateBudget: (category: ExpenseCategory, amount: number) => void;
    onRemoveExpense: (id: string) => void;
    onUpdateExpense: (expense: Expense) => void;
    onNavigate: (page: Page) => void;
}

const mapCategory = (cat: string): ExpenseCategory => {
    const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const target = normalize(cat);
    for (const c of Object.values(ExpenseCategory)) {
        if (normalize(c) === target) return c;
    }
    // Fallback: try to match partials
    if (target.includes('food')) return ExpenseCategory.FOOD;
    if (target.includes('transport')) return ExpenseCategory.TRANSPORTATION;
    if (target.includes('bill') || target.includes('util')) return ExpenseCategory.BILLS_UTILITIES;
    if (target.includes('health')) return ExpenseCategory.HEALTHCARE;
    if (target.includes('shop')) return ExpenseCategory.SHOPPING;
    if (target.includes('rent')) return ExpenseCategory.HOUSING;
    
    return ExpenseCategory.OTHER; 
};

const mapPage = (input: string): Page => {
    const s = input.toLowerCase();
    if (s.includes('invest') || s.includes('portfolio')) return 'investments';
    if (s.includes('inflation')) return 'inflation';
    if (s.includes('reality') || s.includes('check')) return 'realityCheck';
    if (s.includes('ai') || s.includes('advisor')) return 'ai';
    if (s.includes('tool') || s.includes('emergency')) return 'tools';
    if (s.includes('account') || s.includes('profile')) return 'account';
    return 'dashboard';
};

const VoiceAssistant: React.FC<VoiceAssistantProps> = ({ 
    expenses, 
    onAddExpense, 
    onAddInvestment, 
    onUpdateIncome, 
    onUpdateBudget,
    onRemoveExpense,
    onUpdateExpense,
    onNavigate
}) => {
    const [isActive, setIsActive] = useState(false);
    const [status, setStatus] = useState<string>('');
    const [isProcessing, setIsProcessing] = useState(false);
    
    // Refs for audio handling
    const audioContextRef = useRef<AudioContext | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const processorRef = useRef<ScriptProcessorNode | null>(null);
    const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
    const outputAudioContextRef = useRef<AudioContext | null>(null);
    const nextStartTimeRef = useRef<number>(0);
    const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
    const sessionRef = useRef<Promise<any> | null>(null);
    
    // Keep a ref to expenses to access the latest state inside the socket callback
    const expensesRef = useRef(expenses);
    useEffect(() => {
        expensesRef.current = expenses;
    }, [expenses]);

    // Helper functions for audio processing
    const createBlob = (data: Float32Array): Blob => {
        const l = data.length;
        const int16 = new Int16Array(l);
        for (let i = 0; i < l; i++) {
            // Clamp values to -1 to 1 range before converting to PCM16
            const val = Math.max(-1, Math.min(1, data[i]));
            int16[i] = val * 32767;
        }
        
        let binary = '';
        const bytes = new Uint8Array(int16.buffer);
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        const base64 = btoa(binary);

        return {
            data: base64,
            mimeType: 'audio/pcm;rate=16000',
        };
    };

    const decode = (base64: string) => {
        const binaryString = atob(base64);
        const len = binaryString.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
        }
        return bytes;
    };

    const decodeAudioData = async (
        data: Uint8Array,
        ctx: AudioContext,
        sampleRate: number,
        numChannels: number,
    ): Promise<AudioBuffer> => {
        const dataInt16 = new Int16Array(data.buffer);
        const frameCount = dataInt16.length / numChannels;
        const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

        for (let channel = 0; channel < numChannels; channel++) {
            const channelData = buffer.getChannelData(channel);
            for (let i = 0; i < frameCount; i++) {
                channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
            }
        }
        return buffer;
    };


    const startSession = async () => {
        let runtimeApiKey = '';
        try {
            const keyRes = await fetch('/api/key');
            if (keyRes.ok) {
                const keyData = (await keyRes.json()) as { apiKey?: string };
                runtimeApiKey = keyData.apiKey || '';
            }
        } catch {
            runtimeApiKey = '';
        }

        if (!runtimeApiKey) {
            setStatus('Missing API Key');
            return;
        }
        
        // Ensure any previous session is cleaned up
        await stopSession();
        
        setIsActive(true);
        setStatus('Connecting...');
        setIsProcessing(true);

        try {
            const ai = new GoogleGenAI({ apiKey: runtimeApiKey });
            
            // Initialize audio contexts
            audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
            outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
            nextStartTimeRef.current = 0;
            
            // Get microphone stream
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;

            const tools: [{ functionDeclarations: FunctionDeclaration[] }] = [
                {
                    functionDeclarations: [
                        {
                            name: 'addExpense',
                            description: 'Add a new expense transaction.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    description: { type: Type.STRING, description: 'Description of the expense' },
                                    amount: { type: Type.NUMBER, description: 'Amount in INR' },
                                    category: { type: Type.STRING, description: 'Category (Housing, Food, etc.)' }
                                },
                                required: ['description', 'amount', 'category']
                            }
                        },
                        {
                            name: 'addInvestment',
                            description: 'Add a new investment to the portfolio.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    name: { type: Type.STRING, description: 'Name (e.g., Reliance Stock)' },
                                    type: { type: Type.STRING, description: 'Type (Stocks, Mutual Funds, etc.)' },
                                    quantity: { type: Type.NUMBER, description: 'Quantity' },
                                    price: { type: Type.NUMBER, description: 'Price per unit' }
                                },
                                required: ['name', 'type', 'quantity', 'price']
                            }
                        },
                        {
                            name: 'updateIncome',
                            description: 'Update the user\'s monthly post-tax income.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    amount: { type: Type.NUMBER, description: 'New monthly income' }
                                },
                                required: ['amount']
                            }
                        },
                        {
                            name: 'navigate',
                            description: 'Navigate to a specific page in the application.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    page: { type: Type.STRING, description: 'Page name: Dashboard, Portfolio, Inflation, Reality Check, AI Advisor, Tools, Account' }
                                },
                                required: ['page']
                            }
                        },
                        {
                            name: 'updateBudget',
                            description: 'Set or update the budget limit for a specific expense category.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    category: { type: Type.STRING, description: 'Category to set budget for' },
                                    amount: { type: Type.NUMBER, description: 'Budget amount' }
                                },
                                required: ['category', 'amount']
                            }
                        },
                        {
                            name: 'deleteExpense',
                            description: 'Delete an existing expense. Finds the expense by name.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    name: { type: Type.STRING, description: 'Name/Description of the expense to delete' }
                                },
                                required: ['name']
                            }
                        },
                        {
                            name: 'modifyExpense',
                            description: 'Modify an existing expense. Finds by name and updates details.',
                            parameters: {
                                type: Type.OBJECT,
                                properties: {
                                    currentName: { type: Type.STRING, description: 'Current name of the expense to find' },
                                    newName: { type: Type.STRING, description: 'New name (optional)' },
                                    newAmount: { type: Type.NUMBER, description: 'New amount (optional)' },
                                    newCategory: { type: Type.STRING, description: 'New category (optional)' }
                                },
                                required: ['currentName']
                            }
                        }
                    ]
                }
            ];

            const sessionPromise = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        setStatus('Listening...');
                        setIsProcessing(false);
                        
                        // Setup input stream
                        if (audioContextRef.current && streamRef.current) {
                            const source = audioContextRef.current.createMediaStreamSource(streamRef.current);
                            sourceRef.current = source;
                            
                            const processor = audioContextRef.current.createScriptProcessor(4096, 1, 1);
                            processorRef.current = processor;
                            
                            processor.onaudioprocess = (e) => {
                                // Stop processing if session is closed or inactive
                                if (!sessionRef.current) return;

                                const inputData = e.inputBuffer.getChannelData(0);
                                const pcmBlob = createBlob(inputData);
                                sessionPromise.then(async (session) => {
                                    // Double check if session is still valid inside promise
                                    if (sessionRef.current) {
                                        try {
                                            await session.sendRealtimeInput({ media: pcmBlob });
                                        } catch (err) {
                                            console.debug("Error sending audio input:", err);
                                        }
                                    }
                                }).catch(() => {
                                    // Ignore errors if session disconnected
                                });
                            };
                            
                            source.connect(processor);
                            processor.connect(audioContextRef.current.destination);
                        }
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        if (message.toolCall?.functionCalls) {
                            for (const fc of message.toolCall.functionCalls) {
                                let result = "Action executed successfully.";
                                try {
                                    if (fc.name === 'addExpense') {
                                        const args = fc.args as any;
                                        const category = mapCategory(args.category);
                                        onAddExpense({
                                            name: args.description,
                                            amount: Number(args.amount),
                                            category: category
                                        });
                                        result = `Added expense: ${args.description} of ₹${args.amount} in ${category}`;
                                        setStatus('Added Expense');
                                    } else if (fc.name === 'addInvestment') {
                                        const args = fc.args as any;
                                        onAddInvestment({
                                            name: args.name,
                                            type: args.type,
                                            quantity: Number(args.quantity),
                                            purchasePrice: Number(args.price)
                                        });
                                        result = `Added investment: ${args.quantity} units of ${args.name} at ₹${args.price}`;
                                        setStatus('Added Investment');
                                    } else if (fc.name === 'updateIncome') {
                                        const args = fc.args as any;
                                        onUpdateIncome(Number(args.amount));
                                        result = `Updated monthly income to ₹${args.amount}`;
                                        setStatus('Updated Income');
                                    } else if (fc.name === 'navigate') {
                                        const args = fc.args as any;
                                        const page = mapPage(args.page);
                                        onNavigate(page);
                                        result = `Navigated to ${page}`;
                                        setStatus(`Go to ${page}`);
                                    } else if (fc.name === 'updateBudget') {
                                        const args = fc.args as any;
                                        const category = mapCategory(args.category);
                                        onUpdateBudget(category, Number(args.amount));
                                        result = `Updated budget for ${category} to ₹${args.amount}`;
                                        setStatus('Updated Budget');
                                    } else if (fc.name === 'deleteExpense') {
                                        const args = fc.args as any;
                                        const targetName = args.name.toLowerCase();
                                        // Look into current expenses ref
                                        const expenseToDelete = expensesRef.current.find(e => e.name.toLowerCase().includes(targetName));
                                        
                                        if (expenseToDelete) {
                                            onRemoveExpense(expenseToDelete.id);
                                            result = `Deleted expense: ${expenseToDelete.name}`;
                                            setStatus('Deleted Expense');
                                        } else {
                                            result = `Could not find an expense named ${args.name}`;
                                            setStatus('Not Found');
                                        }
                                    } else if (fc.name === 'modifyExpense') {
                                        const args = fc.args as any;
                                        const targetName = args.currentName.toLowerCase();
                                        const expenseToMod = expensesRef.current.find(e => e.name.toLowerCase().includes(targetName));

                                        if (expenseToMod) {
                                            const updates: any = {};
                                            if (args.newName) updates.name = args.newName;
                                            if (args.newAmount) updates.amount = Number(args.newAmount);
                                            if (args.newCategory) updates.category = mapCategory(args.newCategory);
                                            
                                            onUpdateExpense({ ...expenseToMod, ...updates });
                                            result = `Updated expense: ${expenseToMod.name}`;
                                            setStatus('Updated Expense');
                                        } else {
                                            result = `Could not find an expense named ${args.currentName}`;
                                            setStatus('Not Found');
                                        }
                                    }
                                } catch (e) {
                                    console.error("Tool execution error", e);
                                    result = "Failed to execute action.";
                                    setStatus('Error');
                                }

                                sessionPromise.then(async (session) => {
                                    if (sessionRef.current) {
                                        try {
                                            await session.sendToolResponse({
                                                functionResponses: {
                                                    id: fc.id,
                                                    name: fc.name,
                                                    response: { result: result },
                                                }
                                            });
                                        } catch(err) {
                                            console.debug("Error sending tool response:", err);
                                        }
                                    }
                                });
                                setTimeout(() => setStatus('Listening...'), 2000);
                            }
                        }

                        const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
                        if (base64Audio && outputAudioContextRef.current) {
                            setStatus('Speaking...');
                            const ctx = outputAudioContextRef.current;
                            nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                            
                            try {
                                const audioBuffer = await decodeAudioData(
                                    decode(base64Audio),
                                    ctx,
                                    24000,
                                    1
                                );
                                const source = ctx.createBufferSource();
                                source.buffer = audioBuffer;
                                source.connect(ctx.destination);
                                source.onended = () => {
                                    sourcesRef.current.delete(source);
                                    if (sourcesRef.current.size === 0) setStatus('Listening...');
                                };
                                source.start(nextStartTimeRef.current);
                                nextStartTimeRef.current += audioBuffer.duration;
                                sourcesRef.current.add(source);
                            } catch (e) {
                                console.error("Error decoding/playing audio", e);
                            }
                        }

                        const interrupted = message.serverContent?.interrupted;
                        if (interrupted) {
                            sourcesRef.current.forEach(source => source.stop());
                            sourcesRef.current.clear();
                            nextStartTimeRef.current = 0;
                            setStatus('Listening...');
                        }
                    },
                    onclose: (e) => {
                        console.log('Session closed by server', e);
                        setStatus('Disconnected');
                        stopSession();
                    },
                    onerror: (e) => {
                        console.debug('Session error:', e);
                        // Do not automatically stop session on every error to avoid transient network glitches
                        // killing the session immediately, unless it's a fatal error.
                        // However, many SDK errors are fatal.
                        // For now, we just log it and rely on onclose to handle termination if the socket dies.
                        if (isActive) {
                             setStatus('Error');
                        }
                    }
                },
                config: {
                    tools: tools,
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
                    },
                    systemInstruction: `You are the Finsight Voice Assistant.
                    
                    CAPABILITIES:
                    1. NAVIGATION: Users can ask to go to specific pages (Dashboard, Portfolio, etc.).
                    2. BUDGETS: You can set or update category budgets (e.g., "Set food budget to 5000").
                    3. EXPENSES: You can add, delete, or modify expenses. 
                       - To delete/modify, ask for the expense name.
                    4. INVESTMENTS: You can add investments.
                    5. INCOME: You can update monthly income.
                    
                    Always confirm actions verbally. Be concise.`,
                }
            });
            
            sessionRef.current = sessionPromise;

            // Catch immediate connection errors to prevent unhandled rejections
            sessionPromise.catch(err => {
                console.error("Session connection failed:", err);
                if (sessionRef.current === sessionPromise) {
                     setStatus("Connection Failed");
                     stopSession();
                }
            });

        } catch (error) {
            console.error('Failed to start session:', error);
            setStatus('Connection Failed');
            setIsProcessing(false);
            setTimeout(() => setIsActive(false), 2000);
        }
    };

    const stopSession = async () => {
        // Cleanup audio resources immediately
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        if (sourceRef.current) {
            sourceRef.current.disconnect();
            sourceRef.current = null;
        }
        if (processorRef.current) {
            processorRef.current.disconnect();
            processorRef.current = null;
        }
        if (audioContextRef.current) {
            audioContextRef.current.close();
            audioContextRef.current = null;
        }
        if (outputAudioContextRef.current) {
            outputAudioContextRef.current.close();
            outputAudioContextRef.current = null;
        }

        // Close session safely
        if (sessionRef.current) {
            const currentSessionPromise = sessionRef.current;
            sessionRef.current = null; // Mark as closed
            try {
                const session = await currentSessionPromise;
                await session.close();
            } catch (e) {
                // Ignore errors during close if session was already failing
                console.debug('Session close handled:', e);
            }
        }
        
        if (isActive) {
            setIsActive(false);
            setStatus('');
            setIsProcessing(false);
        }
    };

    return (
        <div className="fixed bottom-6 right-24 z-50 flex flex-col items-end gap-2 print:hidden">
            {isActive && (
                <div className="bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-700 rounded-lg p-3 shadow-xl animate-fade-in-out mb-2 w-48">
                     <div className="flex items-center gap-2 mb-1">
                        <div className={`w-2 h-2 rounded-full ${status === 'Speaking...' ? 'bg-emerald-500 animate-pulse' : 'bg-red-500'}`}></div>
                        <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">{status || 'Live'}</span>
                     </div>
                     <p className="text-xs text-slate-500 dark:text-slate-400">Finsight Voice Assistant</p>
                </div>
            )}
            
            <button
                onClick={isActive ? stopSession : startSession}
                disabled={isProcessing}
                className={`p-4 rounded-full shadow-lg transition-all duration-300 transform hover:scale-110 flex items-center justify-center ${
                    isActive 
                    ? 'bg-red-500 hover:bg-red-600 text-white animate-pulse ring-4 ring-red-500/30' 
                    : 'bg-primary hover:bg-blue-600 text-white'
                }`}
                aria-label={isActive ? "Stop Voice Assistant" : "Start Voice Assistant"}
            >
                {isProcessing ? (
                    <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : isActive ? (
                    <StopIcon className="h-6 w-6" />
                ) : (
                    <MicrophoneIcon className="h-6 w-6" />
                )}
            </button>
        </div>
    );
};

export default VoiceAssistant;