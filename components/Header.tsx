import React from 'react';
import { ChrisEduLogoIcon, LogoutIcon, IncognitoIcon } from './icons';

interface HeaderProps {
    isLoggedIn: boolean;
    username: string | null;
    onLogout: () => void;
    isIncognito: boolean;
    onToggleIncognito: () => void;
}

const Header: React.FC<HeaderProps> = ({ isLoggedIn, username, onLogout, isIncognito, onToggleIncognito }) => (
    <header className={`py-4 px-4 md:px-8 bg-black/50 backdrop-blur-lg border-b border-gray-800 sticky top-0 z-10 transition-all duration-300 ${isIncognito ? 'border-b-white/50' : 'border-gray-800'}`}>
        <div className="container mx-auto flex items-center justify-between">
            <div className="flex items-center space-x-4">
                <ChrisEduLogoIcon />
                <div>
                    <h1 className="text-3xl md:text-4xl font-bold tracking-wider uppercase font-orbitron bg-clip-text text-transparent bg-gradient-to-r from-gray-100 to-gray-400">
                        ChrisEdu
                    </h1>
                    <p className="text-sm md:text-base text-gray-400 text-center italic">
                        "My Notes Are Bakwass Can You Explain Me ?."
                    </p>
                </div>
            </div>
            {isLoggedIn && (
                <div className="flex items-center space-x-4 md:space-x-6">
                    <button 
                        onClick={onToggleIncognito}
                        className={`flex items-center space-x-2 p-2 rounded-full transition-colors duration-200 ${isIncognito ? 'bg-white/20' : 'hover:bg-white/10'}`}
                        title={isIncognito ? "Disable Incognito Mode" : "Enable Incognito Mode"}
                        aria-pressed={isIncognito}
                    >
                        <IncognitoIcon />
                        <span className={`hidden md:inline text-sm ${isIncognito ? 'text-white' : 'text-gray-400'}`}>Incognito</span>
                    </button>
                    <div className="hidden md:flex items-center space-x-4">
                        <span className="text-gray-300">Welcome, {username}</span>
                         <button 
                            onClick={onLogout}
                            className="flex items-center space-x-2 bg-transparent hover:bg-white/10 border border-gray-500 text-white font-bold py-2 px-4 rounded-md transition-all duration-200"
                        >
                            <LogoutIcon />
                            <span className="hidden sm:inline">Logout</span>
                        </button>
                    </div>
                </div>
            )}
        </div>
    </header>
);

export default Header;