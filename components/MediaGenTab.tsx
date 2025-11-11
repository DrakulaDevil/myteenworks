import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import Loader from './Loader';
import { GenerateIcon, VideoCameraIcon, EditIcon, UploadIcon, WarningIcon } from './icons';

declare global {
    interface AIStudio {
        hasSelectedApiKey: () => Promise<boolean>;
        openSelectKey: () => Promise<void>;
    }
    interface Window {
        aistudio?: AIStudio;
    }
}

type MediaMode = 'Image Gen' | 'Image Edit' | 'Video Gen';

const fileToGenerativePart = async (file: File) => {
    const base64EncodedDataPromise = new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.readAsDataURL(file);
    });
    return {
        inlineData: { data: await base64EncodedDataPromise, mimeType: file.type },
    };
};

const loadingMessages = [
    "Warming up the digital film crew...", "Scripting your masterpiece...", "Director AI is calling 'Action!'...", "Rendering scenes frame by frame...", "This may take a few minutes...",
];

const MediaGenTab: React.FC = () => {
    const [mode, setMode] = useState<MediaMode>('Image Gen');
    const [prompt, setPrompt] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [resultData, setResultData] = useState<string | null>(null);

    // Image Gen state
    const [aspectRatioImg, setAspectRatioImg] = useState<'1:1' | '16:9' | '9:16' | '4:3' | '3:4'>('1:1');

    // Image Edit state
    const [editFile, setEditFile] = useState<File | null>(null);
    const [editPreview, setEditPreview] = useState<string | null>(null);
    
    // Video Gen state
    const [isKeySelected, setIsKeySelected] = useState(false);
    const [loadingMessage, setLoadingMessage] = useState('');
    const [aspectRatioVid, setAspectRatioVid] = useState<'16:9' | '9:16'>('16:9');
    const [videoImageFile, setVideoImageFile] = useState<File | null>(null);
    const [videoImagePreview, setVideoImagePreview] = useState<string | null>(null);
    const messageIntervalRef = useRef<number | null>(null);

    useEffect(() => {
        const checkKey = async () => {
            if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
                setIsKeySelected(true);
            }
        };
        checkKey();
    }, []);

    useEffect(() => {
        if (isLoading && mode === 'Video Gen') {
            let i = 0;
            setLoadingMessage(loadingMessages[i]);
            messageIntervalRef.current = window.setInterval(() => {
                i = (i + 1) % loadingMessages.length;
                setLoadingMessage(loadingMessages[i]);
            }, 4000);
        } else {
            if (messageIntervalRef.current) clearInterval(messageIntervalRef.current);
        }
        return () => { if (messageIntervalRef.current) clearInterval(messageIntervalRef.current); };
    }, [isLoading, mode]);
    
    const handleModeChange = (newMode: MediaMode) => {
        setMode(newMode);
        setPrompt('');
        setError('');
        setResultData(null);
        setEditFile(null);
        setEditPreview(null);
        setVideoImageFile(null);
        setVideoImagePreview(null);
    }
    
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, forMode: 'Image Edit' | 'Video Gen') => {
        const file = e.target.files?.[0];
        if (file && file.type.startsWith('image/')) {
            const setFile = forMode === 'Image Edit' ? setEditFile : setVideoImageFile;
            const setPreview = forMode === 'Image Edit' ? setEditPreview : setVideoImagePreview;
            setFile(file);
            setPreview(URL.createObjectURL(file));
        } else {
            setError('Please select a valid image file.');
        }
    };

    const handleGenerate = async () => {
        if (!prompt.trim()) {
            setError('Please enter a prompt.');
            return;
        }
        setIsLoading(true);
        setError('');
        setResultData(null);

        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            switch (mode) {
                case 'Image Gen':
                    const imgResponse = await ai.models.generateImages({
                        model: 'imagen-4.0-generate-001',
                        prompt: prompt,
                        config: { numberOfImages: 1, outputMimeType: 'image/jpeg', aspectRatio: aspectRatioImg },
                    });
                    const base64Img = imgResponse.generatedImages[0].image.imageBytes;
                    setResultData(`data:image/jpeg;base64,${base64Img}`);
                    break;
                case 'Image Edit':
                    if (!editFile) { throw new Error('Please upload an image to edit.'); }
                    const imagePart = await fileToGenerativePart(editFile);
                    const textPart = { text: prompt };
                    const editResponse = await ai.models.generateContent({
                        model: 'gemini-2.5-flash-image',
                        contents: { parts: [imagePart, textPart] },
                        config: { responseModalities: [Modality.IMAGE] },
                    });
                    for (const part of editResponse.candidates[0].content.parts) {
                        if (part.inlineData) {
                            setResultData(`data:image/png;base64,${part.inlineData.data}`);
                            return;
                        }
                    }
                    throw new Error("No edited image found in response.");
                case 'Video Gen':
                    let videoPayload: any = {
                        model: 'veo-3.1-fast-generate-preview',
                        prompt: `Create a short, engaging educational video: ${prompt}`,
                        config: { numberOfVideos: 1, resolution: '720p', aspectRatio: aspectRatioVid }
                    };
                    if (videoImageFile) {
                        const { inlineData } = await fileToGenerativePart(videoImageFile);
                        videoPayload.image = { imageBytes: inlineData.data, mimeType: inlineData.mimeType };
                    }

                    let operation = await ai.models.generateVideos(videoPayload);
                    while (!operation.done) {
                        await new Promise(resolve => setTimeout(resolve, 10000));
                        operation = await ai.operations.getVideosOperation({ operation });
                    }
                    const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
                    if (downloadLink) {
                        const videoResponse = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
                        if (!videoResponse.ok) throw new Error(`Failed to fetch video: ${videoResponse.statusText}`);
                        const videoBlob = await videoResponse.blob();
                        setResultData(URL.createObjectURL(videoBlob));
                    } else {
                        throw new Error("Video generation failed to produce a download link.");
                    }
                    break;
            }
        } catch (err: any) {
            console.error(`Error in ${mode}:`, err);
            if (err.message.includes("Requested entity was not found")) {
                setError("API Key is invalid or missing permissions. Please re-select your key and ensure billing is enabled.");
                setIsKeySelected(false);
            } else {
                setError(`An error occurred: ${err.message || 'Please try again.'}`);
            }
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleSelectKey = async () => {
        if (window.aistudio) {
            await window.aistudio.openSelectKey();
            setIsKeySelected(true);
        } else {
            setError("AI Studio context not found.");
        }
    };
    
    if (mode === 'Video Gen' && !isKeySelected) {
        return (
            <div className="bg-[#1C1C1C]/80 p-6 text-center animate-fade-in space-y-4 rounded-2xl">
                <WarningIcon />
                <h2 className="text-2xl font-bold text-yellow-400">API Key Required for Veo</h2>
                <p className="text-gray-300">Video generation requires a Google AI API key with billing enabled.</p>
                <button onClick={handleSelectKey} className="bg-yellow-600 hover:bg-yellow-700 text-white font-bold py-2 px-4 rounded-lg">Select API Key</button>
                <p className="text-xs text-gray-500">
                    See <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="underline hover:text-yellow-400">billing docs</a>.
                </p>
                {error && <p className="text-red-400 mt-4">{error}</p>}
            </div>
        );
    }
    
    return (
        <div className="space-y-8 animate-fade-in">
            <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-6 md:p-8 space-y-6 shadow-2xl shadow-black/30">
                <h2 className="text-2xl font-bold font-orbitron text-white tracking-wide">MEDIA GENERATION</h2>

                <div className="flex space-x-2 bg-[#111] p-1 rounded-lg">
                    <button onClick={() => handleModeChange('Image Gen')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Image Gen' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Image Gen</button>
                    <button onClick={() => handleModeChange('Image Edit')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Image Edit' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Image Edit</button>
                    <button onClick={() => handleModeChange('Video Gen')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Video Gen' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Video Gen</button>
                </div>

                {/* File Uploaders */}
                {mode === 'Image Edit' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">Image to Edit</label>
                        {editPreview ? <img src={editPreview} className="max-h-40 mx-auto rounded-md mb-2" /> : null}
                        <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'Image Edit')} className="w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/20"/>
                    </div>
                )}
                {mode === 'Video Gen' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">Starting Image (Optional)</label>
                        {videoImagePreview ? <img src={videoImagePreview} className="max-h-40 mx-auto rounded-md mb-2" /> : null}
                        <input type="file" accept="image/*" onChange={(e) => handleFileChange(e, 'Video Gen')} className="w-full text-sm text-gray-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-white/10 file:text-white hover:file:bg-white/20"/>
                    </div>
                )}

                {/* Prompt */}
                <div>
                    <label className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">Prompt</label>
                    <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} placeholder="Describe what you want to create..." className="w-full bg-[#111] border border-gray-700 rounded-lg p-3 text-white placeholder-gray-500"/>
                </div>
                
                {/* Aspect Ratios */}
                {mode === 'Image Gen' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">Aspect Ratio</label>
                        <select value={aspectRatioImg} onChange={e => setAspectRatioImg(e.target.value as any)} className="w-full bg-[#111] border border-gray-700 rounded-lg p-2 text-white">
                            <option value="1:1">Square (1:1)</option>
                            <option value="16:9">Landscape (16:9)</option>
                            <option value="9:16">Portrait (9:16)</option>
                            <option value="4:3">Standard (4:3)</option>
                            <option value="3:4">Tall (3:4)</option>
                        </select>
                    </div>
                )}
                {mode === 'Video Gen' && (
                    <div>
                        <label className="block text-sm font-medium text-gray-400 mb-2">Aspect Ratio</label>
                        <select value={aspectRatioVid} onChange={e => setAspectRatioVid(e.target.value as any)} className="w-full bg-[#111] border border-gray-700 rounded-lg p-2 text-white">
                            <option value="16:9">Landscape (16:9)</option>
                            <option value="9:16">Portrait (9:16)</option>
                        </select>
                    </div>
                )}

                <button onClick={handleGenerate} disabled={isLoading} className="w-full flex items-center justify-center bg-white hover:bg-gray-200 disabled:bg-gray-500 text-black font-bold py-3 px-4 rounded-lg uppercase">
                    {isLoading ? <Loader /> : <><GenerateIcon/> <span className="ml-2">Generate</span></>}
                </button>
            </div>
            
            {error && <div className="bg-red-900/50 p-3 rounded-lg text-red-300">{error}</div>}

            {isLoading && mode === 'Video Gen' && (
                <div className="bg-[#1C1C1C]/80 p-6 text-center space-y-4 rounded-2xl">
                    <Loader />
                    <p className="text-lg font-semibold text-blue-300">{loadingMessage}</p>
                </div>
            )}
            
            {resultData && (
                <div className="bg-[#1C1C1C]/80 p-4 rounded-2xl">
                    <h3 className="text-xl font-bold text-white mb-4 font-orbitron tracking-wide">RESULT</h3>
                    {mode === 'Video Gen' ? 
                        <video src={resultData} controls className="w-full rounded-lg" /> :
                        <img src={resultData} alt="Generated result" className="w-full rounded-lg" />
                    }
                </div>
            )}
        </div>
    );
};

export default MediaGenTab;