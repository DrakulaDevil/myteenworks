import React from 'react';
import { TabName } from '../App';
import { AssistantIcon, ChatIcon, VisionIcon, MediaIcon, AudioIcon } from './icons';

interface TabsProps {
    activeTab: TabName;
    setActiveTab: (tab: TabName) => void;
}

const tabOptions: { name: TabName; icon: React.ReactNode }[] = [
    { name: 'Assistant', icon: <AssistantIcon /> },
    { name: 'Chat', icon: <ChatIcon /> },
    { name: 'Vision', icon: <VisionIcon /> },
    { name: 'Media', icon: <MediaIcon /> },
    { name: 'Audio', icon: <AudioIcon /> },
];

const Tabs: React.FC<TabsProps> = ({ activeTab, setActiveTab }) => {
    return (
        <div className="bg-[#1C1C1C]/80 backdrop-blur-sm border border-gray-800 rounded-xl p-2 flex items-center justify-center md:justify-start space-x-1 md:space-x-2 shadow-lg">
            {tabOptions.map(({ name, icon }) => (
                <button
                    key={name}
                    onClick={() => setActiveTab(name)}
                    className={`flex-1 md:flex-none flex items-center justify-center space-x-2 px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-300 ${
                        activeTab === name
                            ? 'bg-white text-black shadow-md'
                            : 'text-gray-400 hover:bg-white/10 hover:text-white'
                    }`}
                >
                    {icon}
                    <span className="hidden md:inline">{name}</span>
                </button>
            ))}
        </div>
    );
};

export default Tabs;