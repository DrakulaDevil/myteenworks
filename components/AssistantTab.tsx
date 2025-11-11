import React, { useState } from 'react';
import { GoogleGenAI, Modality, type GroundingChunk } from "@google/genai";
import Loader from './Loader';
import { GenerateIcon, SearchIcon, MapIcon, BrainIcon, VolumeUpIcon } from './icons';
import { marked } from 'marked';

// Fix: Add global type for webkitAudioContext to support Safari and older browsers.
declare global {
    interface Window {
        webkitAudioContext: typeof AudioContext;
    }
}

// Fix: Add helper function to decode base64 audio data as per @google/genai guidelines.
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

// Fix: Add helper function to decode raw PCM audio into an AudioBuffer as per @google/genai guidelines.
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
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
}


type TaskType = "Homework Help" | "Text Analysis" | "Project Ideas" | "Essay Writing";

interface AssistantTabProps {
    isIncognito: boolean;
}

const GroundingSources: React.FC<{ chunks: GroundingChunk[] }> = ({ chunks }) => {
    const sources = chunks
        .map(chunk => chunk.web?.uri || chunk.maps?.uri)
        .filter((uri): uri is string => !!uri);

    if (sources.length === 0) return null;

    return (
        <div className="mt-4 pt-4 border-t border-gray-700">
            <h4 className="text-sm font-bold text-gray-400 mb-2">Sources:</h4>
            <ul className="list-disc list-inside text-sm space-y-1">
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


const AssistantTab: React.FC<AssistantTabProps> = ({ isIncognito }) => {
    const [prompt, setPrompt] = useState<string>('');
    const [task, setTask] = useState<TaskType>('Homework Help');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [result, setResult] = useState<string>('');
    const [error, setError] = useState<string>('');
    const [sources, setSources] = useState<GroundingChunk[]>([]);
    
    // New state for features
    const [useThinking, setUseThinking] = useState(false);
    const [useSearch, setUseSearch] = useState(false);
    const [useMaps, setUseMaps] = useState(false);
    const [isSpeaking, setIsSpeaking] = useState(false);

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            setError("Please enter a topic or question.");
            return;
        }
        setIsLoading(true);
        setResult('');
        setError('');
        setSources([]);

        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            
            let userPrompt = `Task: ${task}.\nRequest: "${prompt}"`;
            let systemInstruction = `You are ChrisEdu, an expert academic assistant for students. Your motto is "My Notes Are Bakwass Can You Explain Me ?.". Provide a comprehensive, well-structured, and clear explanation suitable for a student who finds their own notes confusing. Use markdown for formatting. If the user asks for a diagram, use Google Search to find descriptive information or links to images of diagrams, and present that information clearly.`;

            if (isIncognito) {
                systemInstruction = "INCOGNITO MODE: Do not refer to any previous context. Treat this as a single, isolated request.\n\n" + systemInstruction;
            }

            const tools: any[] = [];
            if (useSearch) tools.push({ googleSearch: {} });
            if (useMaps) tools.push({ googleMaps: {} });

            const model = useSearch || useMaps ? 'gemini-2.5-flash' : 'gemini-2.5-pro';
            
            const response = await ai.models.generateContent({
                model: model,
                contents: userPrompt,
                config: {
                    systemInstruction: systemInstruction,
                    ...(useThinking && !useSearch && !useMaps && { thinkingConfig: { thinkingBudget: 32768 } }),
                    ...(tools.length > 0 && { tools: tools }),
                }
            });

            setResult(response.text);
            if (response.candidates?.[0]?.groundingMetadata?.groundingChunks) {
                setSources(response.candidates[0].groundingMetadata.groundingChunks);
            }

        } catch (err) {
            console.error("Error generating content:", err);
            setError("Sorry, something went wrong. Please check your API key and try again.");
        } finally {
            setIsLoading(false);
        }
    };
    
    // Fix: Updated handleTextToSpeech to correctly process raw PCM audio data from Gemini API.
    // The previous implementation incorrectly treated the audio as MP3.
    const handleTextToSpeech = async () => {
        if (!result || isSpeaking) return;
        setIsSpeaking(true);
        setError('');
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const response = await ai.models.generateContent({
                model: "gemini-2.5-flash-preview-tts",
                contents: [{ parts: [{ text: result }] }],
                config: {
                    responseModalities: [Modality.AUDIO],
                    speechConfig: {
                        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
                    },
                },
            });
    
            const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
                const outputAudioContext = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 24000 });
                const audioBuffer = await decodeAudioData(
                    decode(base64Audio),
                    outputAudioContext,
                    24000,
                    1
                );
                const source = outputAudioContext.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputAudioContext.destination);
                source.start();
                source.onended = () => {
                    setIsSpeaking(false);
                    outputAudioContext.close();
                };
            } else {
                 throw new Error("No audio data received.");
            }
        } catch (err) {
            console.error("Error with TTS:", err);
            setError("Sorry, could not play audio.");
            setIsSpeaking(false);
        }
    };
    
    const ToggleButton = ({ isEnabled, onToggle, icon, label }: { isEnabled: boolean; onToggle: () => void; icon: React.ReactNode; label: string }) => (
        <button
            onClick={onToggle}
            aria-pressed={isEnabled}
            className={`flex items-center space-x-2 px-3 py-2 text-sm rounded-lg border transition-all duration-200 ${isEnabled ? 'bg-white/20 border-white/30 text-white' : 'bg-white/5 border-gray-700 hover:bg-white/10 text-gray-400'}`}
        >
            {icon}
            <span>{label}</span>
        </button>
    );

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-6 md:p-8 space-y-6 shadow-2xl shadow-black/30">
                <h2 className="text-2xl font-bold font-orbitron text-white tracking-wide">ASSISTANT CONSOLE</h2>
                
                <div className="flex flex-wrap gap-2 md:gap-4">
                    <ToggleButton isEnabled={useThinking} onToggle={() => setUseThinking(!useThinking)} icon={<BrainIcon />} label="Thinking Mode" />
                    <ToggleButton isEnabled={useSearch} onToggle={() => setUseSearch(!useSearch)} icon={<SearchIcon />} label="Google Search" />
                    <ToggleButton isEnabled={useMaps} onToggle={() => setUseMaps(!useMaps)} icon={<MapIcon />} label="Google Maps" />
                </div>
                
                <div>
                    <label htmlFor="task" className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">Task</label>
                    <select
                        id="task"
                        value={task}
                        onChange={(e) => setTask(e.target.value as TaskType)}
                        className="w-full bg-[#111] border border-gray-700 rounded-lg px-4 py-3 text-white focus:ring-2 focus:ring-white focus:border-white transition-all"
                    >
                        <option>Homework Help</option>
                        <option>Text Analysis</option>
                        <option>Project Ideas</option>
                        <option>Essay Writing</option>
                    </select>
                </div>

                <div>
                    <label htmlFor="prompt" className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">Prompt</label>
                    <textarea
                        id="prompt"
                        rows={6}
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={`e.g., "Explain the causes of World War I in a simple way"`}
                        className="w-full bg-[#111] border border-gray-700 rounded-lg px-4 py-3 text-white focus:ring-2 focus:ring-white focus:border-white placeholder-gray-600 transition-all"
                        disabled={isLoading}
                    />
                </div>

                <button
                    onClick={handleGenerate}
                    disabled={isLoading}
                    className="w-full flex items-center justify-center bg-white hover:bg-gray-200 disabled:bg-gray-500 text-black font-bold py-3 px-4 rounded-lg transition-all duration-200 uppercase tracking-wider text-lg transform hover:scale-[1.02] disabled:scale-100"
                >
                    {isLoading ? <Loader /> : <><GenerateIcon /> <span className="ml-2">Generate</span></>}
                </button>
            </div>

            {error && (
                <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg">
                    <p>{error}</p>
                </div>
            )}

            {result && (
                 <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-6 md:p-8 animate-fade-in mt-8 shadow-2xl shadow-black/30">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-xl font-bold text-white font-orbitron tracking-wide">RESPONSE</h3>
                        <button 
                            onClick={handleTextToSpeech} 
                            disabled={isSpeaking}
                            className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-50 transition-colors"
                            title="Read response aloud"
                        >
                            {isSpeaking ? <Loader /> : <VolumeUpIcon />}
                        </button>
                    </div>
                    <div className="prose prose-invert max-w-none text-gray-300 whitespace-pre-wrap leading-relaxed" dangerouslySetInnerHTML={{ __html: marked.parse(result) }}>
                    </div>
                    {sources.length > 0 && <GroundingSources chunks={sources} />}
                </div>
            )}
        </div>
    );
};

export default AssistantTab;