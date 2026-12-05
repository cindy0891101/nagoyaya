
import React, { useState } from 'react';
import {NordicCard, Modal, NordicButton } from '../components/Shared';
import type { Member } from '../types';

interface MembersViewProps {
  members: Member[];
  onAddMember: (name: string) => void;
  onUpdateAvatar: (id: string, file: File) => void;
  onDeleteMember: (id: string) => void;
  onUpdateMemberInfo: (id: string, name: string, title: string) => void;
  isEditMode: boolean;
  onToggleLock?: () => void;
  driveUrl: string;
  onUpdateDriveUrl: (url: string) => void;
}

const MembersView: React.FC<MembersViewProps> = ({ 
  members, 
  onAddMember, 
  onUpdateAvatar, 
  onDeleteMember,
  onUpdateMemberInfo,
  isEditMode,
  onToggleLock,
  driveUrl,
  onUpdateDriveUrl
}) => {
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showEditMemberModal, setShowEditMemberModal] = useState(false);
  const [showDriveModal, setShowDriveModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [editNameValue, setEditNameValue] = useState('');
  const [editTitleValue, setEditTitleValue] = useState('');
  const [driveUrlInput, setDriveUrlInput] = useState(driveUrl);
  const [currentEditId, setCurrentEditId] = useState<string | null>(null);

  const handleAdd = () => {
    if (newName.trim()) {
      onAddMember(newName.trim());
      setNewName('');
      setShowInviteModal(false);
    }
  };

  const handleUpdateMemberSubmit = () => {
    if (currentEditId && editNameValue.trim()) {
      onUpdateMemberInfo(currentEditId, editNameValue.trim(), editTitleValue.trim());
      setShowEditMemberModal(false);
      setCurrentEditId(null);
    }
  };


const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {

  const file = e.target.files?.[0];
  const memberId = e.currentTarget.dataset.memberId;

  if (!file || !memberId) {
    alert('❌ 找不到成員 ID，未上傳');
    return;
  }

  onUpdateAvatar(memberId, file);
  e.target.value = '';
};

  const handleDriveClick = () => {
    if (driveUrl) {
      window.open(driveUrl, '_blank');
    } else if (!isEditMode) {
      alert('尚未設定雲端連結，請聯絡管理員設定。');
    }
  };

  const handleSaveDriveUrl = () => {
    onUpdateDriveUrl(driveUrlInput);
    setShowDriveModal(false);
  };

  return (
    <div className="pb-24 px-4 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="pt-2 flex items-center gap-2">
        <h1 className="text-3xl font-bold text-[var(--trip-primary)]">成員清單</h1>
        {onToggleLock && (
          <button 
            onClick={onToggleLock}
            className="opacity-0 hover:opacity-100 active:opacity-100 focus:opacity-100 transition-opacity p-2 -ml-1"
            title={isEditMode ? "鎖定視圖" : "開啟編輯"}
          >
            <i className={`fa-solid ${isEditMode ? 'fa-lock-open text-[var(--trip-accent)]' : 'fa-lock text-[var(--trip-text)]/20'}`}></i>
          </button>
        )}
      </div>
      
      <div className="px-1 -mt-4">
        <p className="text-[var(--trip-text)] font-bold text-xs italic">旅伴們一起快樂出遊</p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        {members.map(member => (
          <NordicCard key={member.id} className="text-center py-5 relative group overflow-visible">
            {isEditMode && (
              <button 
                onClick={(e) => { e.stopPropagation(); onDeleteMember(member.id); }}
                className="absolute -top-1.5 -right-1.5 w-6 h-6 bg-[var(--trip-accent)] text-white rounded-full flex items-center justify-center shadow-md active:scale-90 transition-all z-10"
              >
                <i className="fa-solid fa-trash-can text-[9px]"></i>
              </button>
            )}
            <div className="relative inline-block mb-2">
              <img
                src={member.avatar}
                alt={member.name}
                className="w-16 h-16 rounded-full border-[3px] border-[var(--trip-accent)] shadow-inner object-cover"
              />
            
              {/* 相機 icon（只顯示） */}
              <div className="absolute bottom-0 right-0 bg-[var(--trip-primary)] text-white w-6 h-6 rounded-full flex items-center justify-center border-2 border-[var(--trip-background)] shadow-md pointer-events-none">
                <i className="fa-solid fa-camera text-[8px]"></i>
              </div>
            
              {/* 🔥 iOS 可用的 file input */}
              <input
                  type="file"
                  accept="*/*"
                  data-member-id={member.id}
                  className="absolute bottom-0 right-0 w-6 h-6 opacity-0 cursor-pointer"
                  onChange={handleFileChange}
                />
            </div>
            <div onClick={() => { if (isEditMode) { setCurrentEditId(member.id); setEditNameValue(member.name); setEditTitleValue(member.title || ''); setShowEditMemberModal(true); } }} className={`group/name flex flex-col items-center ${isEditMode ? 'cursor-pointer' : ''}`}>
              <h3 className="text-sm font-bold text-[var(--trip-primary)] flex items-center gap-1">{member.name}{isEditMode && <i className="fa-solid fa-pen text-[8px] opacity-0 group-hover/name:opacity-100 transition-opacity"></i>}</h3>
              <span className="text-[8px] text-[var(--trip-text)] font-bold uppercase tracking-widest block mt-0.5 opacity-60">{member.title || 'Buddy'}</span>
            </div>
          </NordicCard>
        ))}
        <NordicCard onClick={() => setShowInviteModal(true)} className="border-2 border-dashed border-[var(--trip-accent)] bg-[var(--trip-surface)]/40 flex flex-col items-center justify-center py-5 hover:bg-[var(--trip-surface)] hover:border-[var(--trip-primary)] transition-all shadow-sm">
          <div className="w-10 h-10 rounded-full border-2 border-[var(--trip-accent)] border-dashed flex items-center justify-center mb-1"><i className="fa-solid fa-user-plus text-[var(--trip-accent)] text-xs"></i></div>
          <span className="text-[10px] font-bold text-[var(--trip-accent)]">邀請旅伴</span>
        </NordicCard>
      </div>

      <div className="mt-8 space-y-4">
        <h3 className="font-bold text-[var(--trip-primary)] px-2 flex justify-between items-center">群組共同檔案{isEditMode && (<button onClick={() => { setDriveUrlInput(driveUrl); setShowDriveModal(true); }} className="text-[10px] bg-[var(--trip-primary)]/10 px-3 py-1 rounded-full text-[var(--trip-primary)] hover:bg-[var(--trip-primary)] hover:text-white transition-all"><i className="fa-solid fa-link mr-1"></i> 設定連結</button>)}</h3>
        <NordicCard onClick={handleDriveClick} className={`flex items-center gap-4 group transition-all ${driveUrl ? 'hover:border-[var(--trip-primary)]' : ''}`}>
          <div className="w-12 h-12 rounded-xl bg-[var(--trip-accent)]/20 text-[var(--trip-accent)] flex items-center justify-center text-xl group-hover:scale-110 transition-transform"><i className="fa-brands fa-google-drive"></i></div>
          <div className="flex-grow"><h4 className="font-bold text-[var(--trip-primary)]">共享雲端硬碟</h4><p className="text-xs text-[var(--trip-text)] font-bold">{driveUrl ? '點擊查看所有的行程照片' : '尚未設定雲端連結'}</p></div>
          <i className={`fa-solid ${driveUrl ? 'fa-arrow-up-right-from-square' : 'fa-chevron-right'} text-[var(--trip-text)] text-xs`}></i>
        </NordicCard>
      </div>

      <Modal isOpen={showInviteModal} onClose={() => setShowInviteModal(false)} title="邀請新旅伴">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">旅伴姓名</label>
            <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="輸入姓名..." className="w-full p-4 bg-[var(--trip-surface)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-primary)] outline-none shadow-sm" autoFocus />
          </div>
          <NordicButton onClick={handleAdd} className="w-full py-4">確定加入</NordicButton>
        </div>
      </Modal>

      <Modal isOpen={showEditMemberModal} onClose={() => setShowEditMemberModal(false)} title="修改成員資訊">
        <div className="space-y-5">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">成員姓名</label>
            <input type="text" value={editNameValue} onChange={(e) => setEditNameValue(e.target.value)} className="w-full p-4 bg-[var(--trip-surface)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-primary)] outline-none shadow-sm" autoFocus />
          </div>
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">成員稱號</label>
            <input type="text" value={editTitleValue} onChange={(e) => setEditTitleValue(e.target.value)} placeholder="例如：專業導航、美食專家..." className="w-full p-4 bg-[var(--trip-surface)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-primary)] outline-none shadow-sm" />
          </div>
          <div className="pt-2">
            <NordicButton onClick={handleUpdateMemberSubmit} className="w-full py-4">儲存資訊</NordicButton>
            <button onClick={() => { if(currentEditId) { onDeleteMember(currentEditId); setShowEditMemberModal(false); } }} className="w-full py-3 mt-2 text-[var(--trip-accent)] font-bold text-[10px] uppercase tracking-widest hover:underline"><i className="fa-solid fa-user-minus mr-2"></i> 移除此成員</button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showDriveModal} onClose={() => setShowDriveModal(false)} title="設定雲端連結">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-[10px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">Google Drive 網址</label>
            <textarea value={driveUrlInput} onChange={(e) => setDriveUrlInput(e.target.value)} placeholder="貼上您的共享資料夾網址..." className="w-full p-4 bg-[var(--trip-surface)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-primary)] outline-none min-h-[100px] shadow-sm" autoFocus />
          </div>
          <p className="text-[10px] text-[var(--trip-text)] italic px-1">設定完成後，全體旅伴點擊卡片即可開啟此連結。</p>
          <NordicButton onClick={handleSaveDriveUrl} className="w-full py-4">儲存連結設定</NordicButton>
        </div>
      </Modal>
    </div>
  );
};

export default MembersView;
