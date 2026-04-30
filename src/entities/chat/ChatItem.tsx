import { memo } from "react";

type ChatItemProps = {
  name: string;
  lastMessage: string;
  isActive: boolean;
  onClick: () => void;
  status: string;
};

const ChatItemBase = ({ name, lastMessage, onClick, isActive, status }: ChatItemProps) => {
  return (
      <div
           onClick={onClick}
           className={`p-3 cursor-pointer border-b border-[#333] ${
           isActive ? "bg-blue-600" : "hover:bg-[#2a2a2a]"
           }`}
        >
      

      <div className="text-white font-semibold">{name}</div>
      <div className="text-gray-400 text-sm">{lastMessage}</div>
      <div className="text-xs text-gray-500">{status}</div>
    </div>
  );
};

export const ChatItem = memo(ChatItemBase);