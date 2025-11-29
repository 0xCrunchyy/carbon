'use client';

import { MessageList } from './MessageList';
import { InputArea } from './InputArea';
import type { Message, FileAttachment, FrameworkId } from '@carbon/shared/types';

export interface ChatViewProps {
  messages: Message[];
  onSend: (message: string, attachments?: FileAttachment[]) => void;
  onStop?: () => void;
  isLoading?: boolean;
  streamingMessageId?: string;
  collaborators?: number;
  onCollabClick?: () => void;
  currentModel?: string;
  onModelClick?: () => void;
  projectPath?: string;
  detectedFrameworks?: FrameworkId[];
  onLaunchAgent?: (framework: FrameworkId) => void;
}

export function ChatView({
  messages,
  onSend,
  onStop,
  isLoading = false,
  streamingMessageId,
  collaborators = 0,
  onCollabClick,
  currentModel,
  onModelClick,
  projectPath,
  detectedFrameworks = [],
  onLaunchAgent,
}: ChatViewProps) {
  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <MessageList
        messages={messages}
        isStreaming={isLoading}
        streamingMessageId={streamingMessageId}
        onSuggestionClick={onSend}
      />
      <InputArea
        onSend={onSend}
        onStop={onStop}
        isLoading={isLoading}
        collaborators={collaborators}
        onCollabClick={onCollabClick}
        currentModel={currentModel}
        onModelClick={onModelClick}
        projectPath={projectPath}
        detectedFrameworks={detectedFrameworks}
        onLaunchAgent={onLaunchAgent}
      />
    </div>
  );
}
