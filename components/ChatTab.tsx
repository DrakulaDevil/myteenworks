import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Chat, type GroundingChunk } from "@google/genai";
import { marked } from 'marked';
import Loader from './Loader';
import { ChrisEduLogoIcon, SearchIcon, MapIcon, SendIcon } from './icons';

interface Message {
    role: 'user' | 'model';
    text: string;
    sources?: GroundingChunk[];
}

interface ChatTabProps {
    isIncognito: boolean;
}

const GroundingSources: React.FC<{ chunks: GroundingChunk[] }> = ({ chunks }) => {
    const sources = chunks
        .map(chunk => chunk.web?.uri || chunk.maps?.uri)
        .filter((uri): uri is string => !!uri);

    if (sources.length === 0) return null;

    return (
        <div className="mt-2 pt-2 border-t border-gray-600">
            <h4 className="text-xs font-bold text-gray-400 mb-1">Sources:</h4>
            <ul className="list-disc list-inside text-xs space-y-1">
                {sources.map((uri, index) => (
                    <li key={index}>
                        <a href={uri} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline break-all">
                            {new URL(uri).hostname}
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
};

const ChatTab: React.FC<ChatTabProps> = ({ isIncognito }) => {
    const [chat, setChat] = useState<Chat | null>(null);
    const [messages, setMessages] = useState<Message[]>([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [useSearch, setUseSearch] = useState(false);
    const [useMaps, setUseMaps] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(scrollToBottom, [messages]);

    useEffect(() => {
        const initChat = () => {
            let systemInstruction = "You are ChrisEdu, an expert academic assistant AI. Engage in a helpful and friendly conversation with the student. Keep responses concise unless asked for detail.";
            if (isIncognito) {
                systemInstruction = "INCOGNITO MODE: Do not refer to any previous context. Treat this as a single, isolated request.\n\n" + systemInstruction;
            }

            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const tools: any[] = [];
            if (useSearch) tools.push({ googleSearch: {} });
            if (useMaps) tools.push({ googleMaps: {} });

            const newChat = ai.chats.create({
                model: 'gemini-2.5-flash-lite',
                config: {
                    systemInstruction,
                    ...(tools.length > 0 && { tools }),
                },
            });
            setChat(newChat);
            setMessages([]);
        };
        initChat();
    }, [isIncognito, useSearch, useMaps]);

    const handleSend = async () => {
        if (!input.trim() || !chat) return;

        const userMessage: Message = { role: 'user', text: input };
        setMessages(prev => [...prev, userMessage]);
        setInput('');
        setIsLoading(true);
        setError('');

        try {
            const response = await chat.sendMessage({ message: input });
            const modelMessage: Message = {
                role: 'model',
                text: response.text,
                sources: response.candidates?.[0]?.groundingMetadata?.groundingChunks || [],
            };
            setMessages(prev => [...prev, modelMessage]);
        } catch (err) {
            console.error("Error sending message:", err);
            setError("Sorry, an error occurred. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };
    
    const ToggleButton = ({ isEnabled, onToggle, icon, label }: { isEnabled: boolean; onToggle: () => void; icon: React.ReactNode; label: string }) => (
        <button
            onClick={onToggle}
            aria-pressed={isEnabled}
            className={`flex items-center space-x-2 px-3 py-1.5 text-xs rounded-full border transition-all duration-200 ${isEnabled ? 'bg-white/20 border-white/30 text-white' : 'bg-white/5 border-gray-700 hover:bg-white/10 text-gray-400'}`}
        >
            {icon}
            <span>{label}</span>
        </button>
    );

    return (
        <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl shadow-2xl shadow-black/30 flex flex-col h-[75vh] animate-fade-in">
            <div className="p-4 border-b border-gray-700 flex justify-between items-center">
                <h2 className="text-xl font-bold font-orbitron text-white tracking-wide">CHAT</h2>
                <div className="flex items-center gap-2">
                    <ToggleButton isEnabled={useSearch} onToggle={() => setUseSearch(!useSearch)} icon={<SearchIcon />} label="Search" />
                    <ToggleButton isEnabled={useMaps} onToggle={() => setUseMaps(!useMaps)} icon={<MapIcon />} label="Maps" />
                </div>
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-6">
                {messages.map((msg, index) => (
                    <div key={index} className={`flex items-start gap-3 ${msg.role === 'user' ? 'justify-end' : ''}`}>
                        {msg.role === 'model' && <div className="w-8 h-8 flex-shrink-0 bg-gray-700 rounded-full flex items-center justify-center"><ChrisEduLogoIcon/></div>}
                        <div className={`max-w-lg p-3 rounded-2xl ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-gray-700 text-gray-200 rounded-bl-none'}`}>
                            <div className="prose prose-sm prose-invert max-w-none text-gray-200" dangerouslySetInnerHTML={{ __html: marked.parse(msg.text) }} />
                            {msg.sources && msg.sources.length > 0 && <GroundingSources chunks={msg.sources} />}
                        </div>
                    </div>
                ))}
                {isLoading && (
                    <div className="flex items-start gap-3">
                        <div className="w-8 h-8 flex-shrink-0 bg-gray-700 rounded-full flex items-center justify-center"><ChrisEduLogoIcon/></div>
                        <div className="max-w-lg p-3 rounded-2xl bg-gray-700 text-gray-200 rounded-bl-none">
                            <Loader />
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {error && <p className="p-4 text-sm text-red-400">{error}</p>}

            <div className="p-4 border-t border-gray-700">
                <div className="flex items-center bg-[#111] border border-gray-600 rounded-lg">
                    <input
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && !isLoading && handleSend()}
                        placeholder="Ask anything..."
                        className="flex-1 bg-transparent px-4 py-3 text-white placeholder-gray-500 focus:outline-none"
                        disabled={isLoading}
                    />
                    <button
                        onClick={handleSend}
                        disabled={isLoading || !input.trim()}
                        className="p-3 text-white disabled:text-gray-600 hover:text-blue-400 disabled:hover:text-gray-600 transition-colors"
                    >
                        <SendIcon />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default ChatTab;