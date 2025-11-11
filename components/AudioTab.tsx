import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, LiveSession, LiveServerMessage, Modality, Blob } from "@google/genai";
import Loader from './Loader';
import { AudioIcon, StopIcon } from './icons';

// Fix: Add global type for webkitAudioContext to support Safari and older browsers, resolving TypeScript error.
declare global {
    interface Window {
        webkitAudioContext: typeof AudioContext;
    }
}

type AudioMode = 'Transcription' | 'Live Conversation';

function encode(bytes: Uint8Array): string {
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

const AudioTab: React.FC = () => {
    const [mode, setMode] = useState<AudioMode>('Transcription');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    
    // Transcription state
    const [isRecording, setIsRecording] = useState(false);
    const [transcript, setTranscript] = useState('');
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<globalThis.Blob[]>([]);

    // Live API state
    const [isLive, setIsLive] = useState(false);
    const [liveTranscript, setLiveTranscript] = useState<{ role: 'user' | 'model'; text: string }[]>([]);
    const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

    const handleModeChange = (newMode: AudioMode) => {
        if(isRecording) stopRecording();
        if(isLive) stopLiveConversation();
        setMode(newMode);
        setError('');
    }

    // --- Transcription Logic ---
    const startRecording = async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            mediaRecorderRef.current = new MediaRecorder(stream);
            audioChunksRef.current = [];
            mediaRecorderRef.current.ondataavailable = event => {
                audioChunksRef.current.push(event.data);
            };
            mediaRecorderRef.current.onstop = handleTranscription;
            mediaRecorderRef.current.start();
            setIsRecording(true);
            setTranscript('');
            setError('');
        } catch (err) {
            console.error("Error starting recording:", err);
            setError("Could not access microphone. Please grant permission.");
        }
    };

    const stopRecording = () => {
        if (mediaRecorderRef.current) {
            mediaRecorderRef.current.stop();
            setIsRecording(false);
            // Get the tracks from the stream and stop them
            mediaRecorderRef.current.stream.getTracks().forEach(track => track.stop());
        }
    };
    
    const handleTranscription = async () => {
        setIsLoading(true);
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = async () => {
            const base64Audio = (reader.result as string).split(',')[1];
            try {
                const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
                const response = await ai.models.generateContent({
                    model: 'gemini-2.5-flash',
                    contents: {
                        parts: [{ inlineData: { mimeType: 'audio/webm', data: base64Audio } }, {text: "Transcribe this audio."}]
                    }
                });
                setTranscript(response.text);
            } catch (err) {
                console.error("Error during transcription:", err);
                setError("Failed to transcribe audio.");
            } finally {
                setIsLoading(false);
            }
        };
    };

    // --- Live API Logic ---
    const startLiveConversation = async () => {
        setIsLive(true);
        setLiveTranscript([]);
        setError('');
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
            
            let currentInput = '', currentOutput = '';
            
            sessionPromiseRef.current = ai.live.connect({
                model: 'gemini-2.5-flash-native-audio-preview-09-2025',
                callbacks: {
                    onopen: () => {
                        audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
                        sourceRef.current = audioContextRef.current.createMediaStreamSource(streamRef.current!);
                        scriptProcessorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);

                        scriptProcessorRef.current.onaudioprocess = (e) => {
                            const inputData = e.inputBuffer.getChannelData(0);
                            const l = inputData.length;
                            const int16 = new Int16Array(l);
                            for (let i = 0; i < l; i++) {
                                int16[i] = inputData[i] * 32768;
                            }
                            const pcmBlob: Blob = {
                                data: encode(new Uint8Array(int16.buffer)),
                                mimeType: 'audio/pcm;rate=16000',
                            };
                            sessionPromiseRef.current?.then(session => session.sendRealtimeInput({ media: pcmBlob }));
                        };
                        sourceRef.current.connect(scriptProcessorRef.current);
                        scriptProcessorRef.current.connect(audioContextRef.current.destination);
                    },
                    onmessage: (message: LiveServerMessage) => {
                        if (message.serverContent?.inputTranscription) {
                            currentInput += message.serverContent.inputTranscription.text;
                        }
                        if (message.serverContent?.outputTranscription) {
                            currentOutput += message.serverContent.outputTranscription.text;
                        }
                        if (message.serverContent?.turnComplete) {
                            const fullInput = currentInput;
                            const fullOutput = currentOutput;
                            setLiveTranscript(prev => [...prev, {role: 'user', text: fullInput}, {role: 'model', text: fullOutput}]);
                            currentInput = '';
                            currentOutput = '';
                        }
                    },
                    onerror: (e: ErrorEvent) => {
                        console.error("Live API Error:", e);
                        setError("A connection error occurred.");
                        stopLiveConversation();
                    },
                    onclose: (e: CloseEvent) => {
                       stopLiveConversation();
                    },
                },
                config: {
                    responseModalities: [Modality.AUDIO],
                    inputAudioTranscription: {},
                    outputAudioTranscription: {},
                }
            });

        } catch (err) {
            console.error("Failed to start live session:", err);
            setError("Could not start live conversation. Check microphone permissions.");
            setIsLive(false);
        }
    };
    
    const stopLiveConversation = () => {
        sessionPromiseRef.current?.then(session => session.close());
        streamRef.current?.getTracks().forEach(track => track.stop());
        scriptProcessorRef.current?.disconnect();
        sourceRef.current?.disconnect();
        audioContextRef.current?.close();
        
        sessionPromiseRef.current = null;
        streamRef.current = null;
        audioContextRef.current = null;
        scriptProcessorRef.current = null;
        sourceRef.current = null;

        setIsLive(false);
    };
    
    useEffect(() => {
      // Cleanup on component unmount
      return () => {
        if(isLive) stopLiveConversation();
      }
    }, [isLive]);


    return (
        <div className="space-y-8 animate-fade-in">
            <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-6 md:p-8 space-y-6 shadow-2xl shadow-black/30">
                <h2 className="text-2xl font-bold font-orbitron text-white tracking-wide">AUDIO TOOLS</h2>

                <div className="flex space-x-2 bg-[#111] p-1 rounded-lg">
                    <button onClick={() => handleModeChange('Transcription')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Transcription' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Transcription</button>
                    <button onClick={() => handleModeChange('Live Conversation')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Live Conversation' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Live Conversation</button>
                </div>

                {mode === 'Transcription' && (
                    <div className="text-center space-y-4">
                        <p className="text-gray-400">Record audio from your microphone and get a transcript.</p>
                        <button
                            onClick={isRecording ? stopRecording : startRecording}
                            className={`w-full flex items-center justify-center font-bold py-3 px-4 rounded-lg transition-all duration-200 text-lg ${isRecording ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-white hover:bg-gray-200 text-black'}`}
                        >
                            {isRecording ? <><StopIcon /> <span className="ml-2">Stop Recording</span></> : <><AudioIcon /> <span className="ml-2">Start Recording</span></>}
                        </button>
                    </div>
                )}
                
                {mode === 'Live Conversation' && (
                    <div className="text-center space-y-4">
                        <p className="text-gray-400">Have a real-time spoken conversation with the AI.</p>
                        <button
                             onClick={isLive ? stopLiveConversation : startLiveConversation}
                             className={`w-full flex items-center justify-center font-bold py-3 px-4 rounded-lg transition-all duration-200 text-lg ${isLive ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-white hover:bg-gray-200 text-black'}`}
                        >
                            {isLive ? <><StopIcon /> <span className="ml-2">End Conversation</span></> : <><AudioIcon /> <span className="ml-2">Start Conversation</span></>}
                        </button>
                    </div>
                )}
            </div>

            {error && <div className="bg-red-900/50 p-3 rounded-lg text-red-300">{error}</div>}

            {isLoading && <div className="text-center p-4"><Loader /></div>}
            
            {transcript && (
                <div className="bg-[#1C1C1C]/80 p-6 rounded-2xl">
                    <h3 className="text-xl font-bold font-orbitron text-white mb-2">Transcript</h3>
                    <p className="text-gray-300 whitespace-pre-wrap">{transcript}</p>
                </div>
            )}
            
            {isLive && (
                 <div className="bg-[#1C1C1C]/80 p-6 rounded-2xl h-96 overflow-y-auto">
                    <h3 className="text-xl font-bold font-orbitron text-white mb-4">Live Conversation</h3>
                    <div className="space-y-4">
                        {liveTranscript.map((entry, index) => (
                            <div key={index} className={`p-3 rounded-lg ${entry.role === 'user' ? 'bg-blue-900/50' : 'bg-gray-700/50'}`}>
                                <p className={`font-bold capitalize ${entry.role === 'user' ? 'text-blue-300' : 'text-gray-300'}`}>{entry.role}</p>
                                <p className="text-white">{entry.text}</p>
                            </div>
                        ))}
                         <div className="text-center text-gray-400">
                            <p>Speaking...</p>
                         </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AudioTab;