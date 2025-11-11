import React, { useState } from 'react';
import { GoogleGenAI } from "@google/genai";
import { marked } from 'marked';
import Loader from './Loader';
import { GenerateIcon, UploadIcon } from './icons';

type VisionMode = 'Image' | 'Video';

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

const VisionTab: React.FC = () => {
    const [mode, setMode] = useState<VisionMode>('Image');
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [prompt, setPrompt] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);
    const [result, setResult] = useState<string>('');
    const [error, setError] = useState('');

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile) {
            if ((mode === 'Image' && !selectedFile.type.startsWith('image/')) ||
                (mode === 'Video' && !selectedFile.type.startsWith('video/'))) {
                setError(`Please select a valid ${mode.toLowerCase()} file.`);
                return;
            }
            setFile(selectedFile);
            setPreview(URL.createObjectURL(selectedFile));
            setError('');
            setResult('');
        }
    };
    
    const handleModeChange = (newMode: VisionMode) => {
        setMode(newMode);
        setFile(null);
        setPreview(null);
        setResult('');
        setError('');
        setPrompt('');
    };

    const handleAnalyze = async () => {
        if (!file) {
            setError(`Please upload an ${mode.toLowerCase()} to analyze.`);
            return;
        }
        if (!prompt.trim()) {
            setError('Please enter a prompt.');
            return;
        }

        setIsLoading(true);
        setError('');
        setResult('');

        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
            const modelName = mode === 'Image' ? 'gemini-2.5-flash' : 'gemini-2.5-pro';
            
            const filePart = await fileToGenerativePart(file);
            const textPart = { text: prompt };
            
            const response = await ai.models.generateContent({
                model: modelName,
                contents: { parts: [textPart, filePart] },
            });
            
            setResult(response.text);

        } catch (err) {
            console.error(`Error analyzing ${mode}:`, err);
            setError(`Sorry, an error occurred while analyzing the ${mode.toLowerCase()}.`);
        } finally {
            setIsLoading(false);
        }
    };
    
    const Dropzone = () => (
        <div
            className="w-full p-6 border-2 border-dashed border-gray-600 rounded-lg text-center cursor-pointer hover:border-gray-400 transition-colors"
            onClick={() => document.getElementById('file-upload')?.click()}
        >
            <input
                id="file-upload"
                type="file"
                className="hidden"
                accept={mode === 'Image' ? 'image/*' : 'video/*'}
                onChange={handleFileChange}
            />
            <div className="flex flex-col items-center justify-center space-y-2 text-gray-400">
                <UploadIcon />
                <p>Click to upload or drag & drop</p>
                <p className="text-xs">
                    {mode === 'Image' ? 'PNG, JPG, GIF up to 10MB' : 'MP4, MOV, AVI up to 50MB'}
                </p>
            </div>
        </div>
    );


    return (
        <div className="space-y-8 animate-fade-in">
            <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-6 md:p-8 space-y-6 shadow-2xl shadow-black/30">
                <h2 className="text-2xl font-bold font-orbitron text-white tracking-wide">VISION ANALYSIS</h2>

                <div className="flex space-x-2 bg-[#111] p-1 rounded-lg">
                    <button onClick={() => handleModeChange('Image')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Image' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Image</button>
                    <button onClick={() => handleModeChange('Video')} className={`flex-1 py-2 rounded-md transition-colors ${mode === 'Video' ? 'bg-white text-black' : 'hover:bg-white/10'}`}>Video</button>
                </div>
                
                {preview ? (
                    <div className="w-full text-center">
                        {mode === 'Image' ? (
                            <img src={preview} alt="Preview" className="max-h-64 mx-auto rounded-lg" />
                        ) : (
                            <video src={preview} controls className="max-h-64 mx-auto rounded-lg" />
                        )}
                        <button onClick={() => { setFile(null); setPreview(null); }} className="mt-2 text-sm text-red-400 hover:underline">
                            Remove {mode}
                        </button>
                    </div>
                ) : <Dropzone />}

                <div>
                    <label htmlFor="prompt" className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">
                        Prompt
                    </label>
                    <textarea
                        id="prompt"
                        rows={3}
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={`e.g., "What is happening in this ${mode.toLowerCase()}?"`}
                        className="w-full bg-[#111] border border-gray-700 rounded-lg px-4 py-3 text-white focus:ring-2 focus:ring-white focus:border-white placeholder-gray-600 transition-all"
                        disabled={isLoading}
                    />
                </div>
                
                <button
                    onClick={handleAnalyze}
                    disabled={isLoading || !file}
                    className="w-full flex items-center justify-center bg-white hover:bg-gray-200 disabled:bg-gray-500 text-black font-bold py-3 px-4 rounded-lg transition-all duration-200 uppercase tracking-wider text-lg transform hover:scale-[1.02] disabled:scale-100"
                >
                    {isLoading ? <Loader /> : <><GenerateIcon /> <span className="ml-2">Analyze {mode}</span></>}
                </button>
            </div>

            {error && (
                <div className="bg-red-900/50 border border-red-700 text-red-300 px-4 py-3 rounded-lg">
                    <p>{error}</p>
                </div>
            )}

            {result && (
                 <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-6 md:p-8 animate-fade-in mt-8 shadow-2xl shadow-black/30">
                    <h3 className="text-xl font-bold text-white mb-4 font-orbitron tracking-wide">ANALYSIS RESULT</h3>
                    <div className="prose prose-invert max-w-none text-gray-300 whitespace-pre-wrap leading-relaxed" dangerouslySetInnerHTML={{ __html: marked.parse(result) }}>
                    </div>
                </div>
            )}
        </div>
    );
};

export default VisionTab;
