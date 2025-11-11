
import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI } from "@google/genai";
import Loader from './Loader';
import { VideoCameraIcon, WarningIcon } from './icons';

// Extend the Window interface to include aistudio
// FIX: Fixed a TypeScript type conflict for `window.aistudio` by defining a mergeable `AIStudio` interface to align with existing global types.
declare global {
    interface AIStudio {
        hasSelectedApiKey: () => Promise<boolean>;
        openSelectKey: () => Promise<void>;
    }
    interface Window {
        aistudio?: AIStudio;
    }
}

const loadingMessages = [
    "Warming up the digital film crew...",
    "Scripting your educational masterpiece...",
    "Casting digital actors and props...",
    "Director AI is calling 'Action!'...",
    "Rendering scenes frame by frame...",
    "Adding special effects and sound...",
    "Finalizing the cut, this may take a few minutes...",
];

const VideoTab: React.FC = () => {
    const [isKeySelected, setIsKeySelected] = useState<boolean>(false);
    const [prompt, setPrompt] = useState<string>('');
    const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [loadingMessage, setLoadingMessage] = useState<string>('');
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [error, setError] = useState<string>('');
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
        if (isLoading) {
            let i = 0;
            setLoadingMessage(loadingMessages[i]);
            messageIntervalRef.current = window.setInterval(() => {
                i = (i + 1) % loadingMessages.length;
                setLoadingMessage(loadingMessages[i]);
            }, 4000);
        } else {
            if (messageIntervalRef.current) {
                clearInterval(messageIntervalRef.current);
                messageIntervalRef.current = null;
            }
        }
        return () => {
            if (messageIntervalRef.current) {
                clearInterval(messageIntervalRef.current);
            }
        };
    }, [isLoading]);

    const handleSelectKey = async () => {
        if (window.aistudio) {
            await window.aistudio.openSelectKey();
            setIsKeySelected(true); // Optimistically set to true
        } else {
            setError("AI Studio context not found. Please run this in the correct environment.");
        }
    };
    
    const handleGenerateVideo = async () => {
        if (!prompt.trim()) {
            setError("Please enter a topic for the video.");
            return;
        }
        setIsLoading(true);
        setError('');
        setVideoUrl(null);

        try {
            // FIX: Per @google/genai guidelines, do not cast API_KEY.
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            let operation = await ai.models.generateVideos({
                model: 'veo-3.1-fast-generate-preview',
                prompt: `Create a short, engaging educational video explaining the following topic for students: ${prompt}`,
                config: {
                    numberOfVideos: 1,
                    resolution: '720p',
                    aspectRatio: aspectRatio
                }
            });

            while (!operation.done) {
                await new Promise(resolve => setTimeout(resolve, 10000));
                operation = await ai.operations.getVideosOperation({ operation: operation });
            }
            
            const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
            if (downloadLink) {
                 const videoResponse = await fetch(`${downloadLink}&key=${process.env.API_KEY}`);
                 if (!videoResponse.ok) {
                     throw new Error(`Failed to fetch video: ${videoResponse.statusText}`);
                 }
                 const videoBlob = await videoResponse.blob();
                 setVideoUrl(URL.createObjectURL(videoBlob));
            } else {
                throw new Error("Video generation completed, but no download link was found.");
            }

        } catch (err: any) {
            console.error("Error generating video:", err);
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
    
    if (!isKeySelected) {
        return (
            <div className="bg-gray-800/50 rounded-lg p-6 text-center animate-fade-in space-y-4">
                <WarningIcon />
                <h2 className="text-2xl font-bold text-yellow-400">API Key Required</h2>
                <p className="text-gray-300">
                    Video generation requires a Google AI API key with billing enabled. Please select your key to continue.
                </p>
                <button
                    onClick={handleSelectKey}
                    className="bg-yellow-600 hover:bg-yellow-700 text-white font-bold py-2 px-4 rounded-lg transition-colors"
                >
                    Select API Key
                </button>
                <p className="text-xs text-gray-500">
                    For more information, visit the{' '}
                    <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="underline hover:text-yellow-400">
                         billing documentation
                    </a>.
                </p>
                {error && <p className="text-red-400 mt-4">{error}</p>}
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-gray-800/50 rounded-lg p-6 space-y-4">
                 <h2 className="text-2xl font-bold text-blue-400">Create a Video Explainer</h2>
                <textarea
                    rows={4}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="e.g., How does photosynthesis work?"
                    className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:ring-blue-500 focus:border-blue-500 placeholder-gray-500"
                    disabled={isLoading}
                />
                <div>
                    <label htmlFor="aspectRatio" className="block text-sm font-medium text-gray-300 mb-2">Aspect Ratio</label>
                    <select
                        id="aspectRatio"
                        value={aspectRatio}
                        onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
                        className="w-full bg-gray-700 border border-gray-600 rounded-lg px-3 py-2 text-white focus:ring-blue-500 focus:border-blue-500"
                        disabled={isLoading}
                    >
                        <option value="16:9">16:9 (Landscape)</option>
                        <option value="9:16">9:16 (Portrait)</option>
                    </select>
                </div>
                 <button
                    onClick={handleGenerateVideo}
                    disabled={isLoading}
                    className="w-full flex items-center justify-center bg-blue-600 hover:bg-blue-700 disabled:bg-gray-500 text-white font-bold py-3 px-4 rounded-lg transition-colors duration-200"
                >
                    {isLoading ? <Loader /> : <><VideoCameraIcon /> <span className="ml-2">Generate Video</span></>}
                </button>
            </div>

            {isLoading && (
                 <div className="bg-gray-800/50 rounded-lg p-6 text-center space-y-4">
                    <Loader />
                    <p className="text-lg font-semibold text-blue-300">{loadingMessage}</p>
                    <p className="text-sm text-gray-400">This process can take several minutes. Please be patient.</p>
                </div>
            )}
            
            {error && (
                <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg">
                    <p>{error}</p>
                </div>
            )}

            {videoUrl && (
                <div className="bg-gray-800/50 rounded-lg p-4 animate-fade-in">
                    <h3 className="text-xl font-bold text-blue-400 mb-4">Your video is ready!</h3>
                    <video src={videoUrl} controls className="w-full rounded-lg" />
                </div>
            )}
        </div>
    );
};

export default VideoTab;
