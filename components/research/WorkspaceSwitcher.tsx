import React from 'react';
import type { WorkspaceMode } from '../../types';

interface WorkspaceSwitcherProps {
  workspaceMode: WorkspaceMode;
  onSwitchWorkspace: (mode: WorkspaceMode) => void;
  compact?: boolean;
}

const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = ({
  workspaceMode,
  onSwitchWorkspace,
  compact = false,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Workspace switcher"
      className={`inline-flex rounded-none border border-[#1C1D1F] dark:border-[#F3EFE6]/60 bg-[#EFECE5] dark:bg-[#1C1D20] ${
        compact ? 'text-[10px]' : 'w-full text-[10px]'
      }`}
    >
      <button
        type="button"
        role="tab"
        aria-selected={workspaceMode === 'personal'}
        onClick={() => onSwitchWorkspace('personal')}
        className={`${compact ? 'px-2.5 h-8' : 'flex-1 px-2.5 py-2'} font-mono font-bold uppercase tracking-[0.08em] transition-colors whitespace-nowrap ${
          workspaceMode === 'personal'
            ? 'bg-[#1C1D1F] text-[#F7F5F0] dark:bg-[#F3EFE6] dark:text-[#141416]'
            : 'text-[#5A5D64] hover:text-[#1C1D1F] dark:text-[#A8A29E] dark:hover:text-[#F3EFE6]'
        }`}
      >
        Personal
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={workspaceMode === 'research'}
        onClick={() => onSwitchWorkspace('research')}
        className={`${compact ? 'px-2.5 h-8' : 'flex-1 px-2.5 py-2'} font-mono font-bold uppercase tracking-[0.08em] transition-colors whitespace-nowrap ${
          workspaceMode === 'research'
            ? 'bg-[#0F4C81] text-white dark:bg-[#0284C7] dark:text-white'
            : 'text-[#5A5D64] hover:text-[#1C1D1F] dark:text-[#A8A29E] dark:hover:text-[#F3EFE6]'
        }`}
      >
        Research
      </button>
    </div>
  );
};

export default WorkspaceSwitcher;
