import React, { useState, useEffect } from 'react';
import Header from './components/Header';
import Login from './components/Login';
import Tabs from './components/Tabs';
import AssistantTab from './components/AssistantTab';
import ChatTab from './components/ChatTab';
import VisionTab from './components/VisionTab';
import MediaGenTab from './components/MediaGenTab';
import AudioTab from './components/AudioTab';

export type TabName = 'Assistant' | 'Chat' | 'Vision' | 'Media' | 'Audio';

const App: React.FC = () => {
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [username, setUsername] = useState<string | null>(null);
    const [isIncognito, setIsIncognito] = useState(false);
    const [activeTab, setActiveTab] = useState<TabName>('Assistant');

    useEffect(() => {
        const storedUser = localStorage.getItem('chrisEduUser');
        if (storedUser) {
            setUsername(storedUser);
            setIsLoggedIn(true);
        }
    }, []);

    const handleLogin = (user: string) => {
        localStorage.setItem('chrisEduUser', user);
        setUsername(user);
        setIsLoggedIn(true);
    };

    const handleLogout = () => {
        localStorage.removeItem('chrisEduUser');
        setUsername(null);
        setIsLoggedIn(false);
    };

    const toggleIncognito = () => {
        setIsIncognito(prev => !prev);
    }

    if (!isLoggedIn) {
        return <Login onLogin={handleLogin} />;
    }

    return (
        <div className="text-white min-h-screen antialiased">
            <Header 
                isLoggedIn={isLoggedIn} 
                username={username} 
                onLogout={handleLogout}
                isIncognito={isIncognito}
                onToggleIncognito={toggleIncognito}
            />
            <main className="container mx-auto p-4 md:p-6 lg:p-8">
                <div className="w-full max-w-5xl mx-auto">
                    <Tabs activeTab={activeTab} setActiveTab={setActiveTab} />
                    <div className="mt-8">
                        {activeTab === 'Assistant' && <AssistantTab isIncognito={isIncognito} />}
                        {activeTab === 'Chat' && <ChatTab isIncognito={isIncognito} />}
                        {activeTab === 'Vision' && <VisionTab />}
                        {activeTab === 'Media' && <MediaGenTab />}
                        {activeTab === 'Audio' && <AudioTab />}
                    </div>
                </div>
            </main>
        </div>
    );
};

export default App;