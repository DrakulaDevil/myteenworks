import React, { useState } from 'react';
import { ChrisEduLogoIcon } from './icons';

interface LoginProps {
    onLogin: (username: string) => void;
}

const Login: React.FC<LoginProps> = ({ onLogin }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !password.trim()) {
            setError('Please enter both email and password.');
            return;
        }
        setError('');
        // In a real app, you'd validate against a backend.
        // Here, we'll just extract a username from the email.
        const username = email.split('@')[0];
        onLogin(username);
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-2xl p-8 md:p-10 space-y-8 shadow-2xl shadow-black/30 animate-fade-in">
                <div className="flex flex-col items-center space-y-4">
                    <ChrisEduLogoIcon />
                    <h1 className="text-3xl font-bold tracking-wider uppercase font-orbitron text-gray-200">
                        ChrisEdu Login
                    </h1>
                </div>

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div>
                        <label htmlFor="email" className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">
                            Email
                        </label>
                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="student@university.edu"
                            className="w-full bg-transparent border-b-2 border-gray-700 focus:border-white outline-none py-2 text-white transition-colors"
                            required
                        />
                    </div>
                    <div>
                        <label htmlFor="password" className="block text-sm font-medium text-gray-400 mb-2 uppercase tracking-wider">
                            Password
                        </label>
                        <input
                            id="password"
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full bg-transparent border-b-2 border-gray-700 focus:border-white outline-none py-2 text-white transition-colors"
                            required
                        />
                    </div>
                    
                    {error && <p className="text-sm text-red-400 text-center">{error}</p>}

                    <button
                        type="submit"
                        className="w-full bg-white hover:bg-gray-200 text-black font-bold py-3 px-4 rounded-lg transition-all duration-200 uppercase tracking-wider text-lg transform hover:scale-[1.02]"
                    >
                        Login
                    </button>
                </form>
            </div>
        </div>
    );
};

export default Login;