import SyncStatusBar from './components/SyncStatusBar';
import React, { useState, useEffect } from 'react';
import ScheduleView from './views/ScheduleView';
import BookingsView from './views/BookingsView';
import ExpenseView from './views/ExpenseView';
import PlanningView from './views/PlanningView';
import MembersView from './views/MembersView';
import { Modal, NordicButton } from './components/Shared';
import type { Member } from './types';
import {
  dbService,
  uploadMemberAvatar,
  getTrips,
  createTrip,
  updateTrip,
  deleteTrip,
  getTrip,
  setCurrentTripId,
} from './firebaseService';
import type { TripSummary, TripTheme } from './firebaseService';

const TRIPS_CACHE_KEY = 'travelTripsDirectoryCache';

const readTripsCache = (): TripSummary[] => {
  try {
    const raw = localStorage.getItem(TRIPS_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((trip): trip is TripSummary =>
          Boolean(trip && typeof trip === 'object' && typeof (trip as TripSummary).id === 'string')
        )
      : [];
  } catch {
    return [];
  }
};

const writeTripsCache = (trips: TripSummary[]) => {
  try {
    localStorage.setItem(TRIPS_CACHE_KEY, JSON.stringify(trips));
  } catch (error) {
    console.warn('旅行目錄快取寫入失敗：', error);
  }
};

const App: React.FC = () => {
  // 旅行目錄
  const [trips, setTrips] = useState<TripSummary[]>(() => readTripsCache());
  const [selectedTripId, setSelectedTripId] = useState<string | null>(() => {
    const lastTripId = localStorage.getItem('lastSelectedTripId');
    const hasCachedTrip = readTripsCache().some(trip => trip.id === lastTripId);
    if (lastTripId && hasCachedTrip) {
      setCurrentTripId(lastTripId);
      return lastTripId;
    }
    return null;
  });
  const [isLoadingTrips, setIsLoadingTrips] = useState(() => {
    const lastTripId = localStorage.getItem('lastSelectedTripId');
    const cachedTrips = readTripsCache();
    return lastTripId
      ? !cachedTrips.some(trip => trip.id === lastTripId) && cachedTrips.length === 0
      : cachedTrips.length === 0;
  });
  const [showCreateTrip, setShowCreateTrip] = useState(false);

  const [newTripName, setNewTripName] = useState('');
  const [newTripDestination, setNewTripDestination] = useState('');
  const [newTripStartDate, setNewTripStartDate] = useState('');
  const [newTripEndDate, setNewTripEndDate] = useState('');
  const [isCreatingTrip, setIsCreatingTrip] = useState(false);
  // 首頁旅行目錄管理模式
  const [isDirectoryEditMode, setIsDirectoryEditMode] = useState(false);
  const [showDirectoryLockModal, setShowDirectoryLockModal] = useState(false);
  const [directoryPinInput, setDirectoryPinInput] = useState('');
  
  // 編輯旅行
  const [editingTrip, setEditingTrip] = useState<TripSummary | null>(null);
  const [editTripName, setEditTripName] = useState('');
  const [editTripDestination, setEditTripDestination] = useState('');
  const [editTripStartDate, setEditTripStartDate] = useState('');
  const [editTripEndDate, setEditTripEndDate] = useState('');
  const [isUpdatingTrip, setIsUpdatingTrip] = useState(false);
  
  // 刪除旅行
  const [tripToDelete, setTripToDelete] = useState<TripSummary | null>(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isDeletingTrip, setIsDeletingTrip] = useState(false);
  
  // 原本的頁面狀態
  const [activeTab, setActiveTab] = useState<'schedule' | 'bookings' | 'expense' | 'planning' | 'members'>('schedule');
  const [isEditMode, setIsEditMode] = useState(false);
  const [showLockModal, setShowLockModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [members, setMembers] = useState<Member[]>([]);
  const [sharedDriveUrl, setSharedDriveUrl] = useState<string>('');
  // 旅行主題設定
const [showThemeModal, setShowThemeModal] = useState(false);
const [themeDraft, setThemeDraft] = useState<TripTheme | null>(null);
const [isSavingTheme, setIsSavingTheme] = useState(false);

  // 初始化登入：先恢復上次開啟的旅行，再於背景驗證及更新資料。
  useEffect(() => {
    let cancelled = false;
    const lastTripId = localStorage.getItem('lastSelectedTripId');
    const cachedTrips = readTripsCache();
    const cachedSelectedTrip = cachedTrips.find(trip => trip.id === lastTripId);

    // 有上次旅行快取時立即恢復；沒有快取則等單趟旅行資料取回後再進入。
    if (lastTripId) {
      if (cachedTrips.length > 0) setTrips(cachedTrips);
      if (cachedSelectedTrip) {
        setCurrentTripId(lastTripId);
        setSelectedTripId(lastTripId);
        setIsLoadingTrips(false);
      } else {
        setIsLoadingTrips(cachedTrips.length === 0);
      }
    } else if (cachedTrips.length > 0) {
      // 尚未選擇旅行時，先顯示上次快取的目錄，背景再更新。
      setTrips(cachedTrips);
      setIsLoadingTrips(false);
    }

    const loadInitialData = async () => {
      try {
        await dbService.initAuth();
        if (cancelled) return;

        if (lastTripId) {
          // 恢復旅程只讀取該旅行文件，不先下載所有旅行。
          const selectedTrip = await getTrip(lastTripId);
          if (cancelled) return;

          if (selectedTrip) {
            setCurrentTripId(lastTripId);
            setSelectedTripId(lastTripId);
            setTrips(current => {
              const exists = current.some(trip => trip.id === selectedTrip.id);
              const updated = exists
                ? current.map(trip => trip.id === selectedTrip.id ? selectedTrip : trip)
                : [...current, selectedTrip];
              if (cachedTrips.length > 0) writeTripsCache(updated);
              return updated;
            });
          } else {
            // 上次選擇的旅行已不存在，回到旅行目錄並重新取得完整清單。
            localStorage.removeItem('lastSelectedTripId');
            setSelectedTripId(null);
            const data = await getTrips();
            if (cancelled) return;
            setTrips(data);
            writeTripsCache(data);
          }
        } else {
          const data = await getTrips();
          if (cancelled) return;
          setTrips(data);
          writeTripsCache(data);
        }
      } catch (error) {
        if (lastTripId && cachedSelectedTrip) {
          // 網路暫時無法連線時，保留本機已快取的旅行資料供離線查看。
          console.warn('無法更新上次旅行資料，先使用本機快取：', error);
        } else {
          console.error('讀取旅行資料失敗：', error);
          alert('讀取旅行資料失敗，請確認網路及 Firebase 權限。');
        }
      } finally {
        if (!cancelled) setIsLoadingTrips(false);
      }
    };

    void loadInitialData();
    return () => { cancelled = true; };
  }, []);

  // 選擇旅行
  const handleSelectTrip = (tripId: string) => {
    setCurrentTripId(tripId);
    setSelectedTripId(tripId);

    // 記住這次選擇的旅行
    localStorage.setItem('lastSelectedTripId', tripId);

    setActiveTab('schedule');
    setIsEditMode(false);
    setMembers([]);
    setSharedDriveUrl('');
  };

  // 返回旅行目錄：先顯示快取，再背景更新完整目錄。
  const handleBackToDirectory = () => {
    setSelectedTripId(null);
    setIsEditMode(false);
    setShowLockModal(false);
    setActiveTab('schedule');

    const cachedTrips = readTripsCache();
    if (cachedTrips.length > 0) {
      setTrips(cachedTrips);
      setIsLoadingTrips(false);
    } else {
      setIsLoadingTrips(true);
    }

    void getTrips()
      .then(data => {
        setTrips(data);
        writeTripsCache(data);
      })
      .catch(error => {
        console.error('更新旅行目錄失敗：', error);
      })
      .finally(() => setIsLoadingTrips(false));
  };

  // 新增旅行
  const handleCreateTrip = async () => {
    if (!newTripName.trim()) {
      alert('請輸入旅行名稱');
      return;
    }

    try {
      setIsCreatingTrip(true);

      const newTripId = await createTrip({
        name: newTripName.trim(),
        destination: newTripDestination.trim(),
        startDate: newTripStartDate,
        endDate: newTripEndDate,
      });

      const updatedTrips = await getTrips();
      setTrips(updatedTrips);
      writeTripsCache(updatedTrips);

      setShowCreateTrip(false);
      setNewTripName('');
      setNewTripDestination('');
      setNewTripStartDate('');
      setNewTripEndDate('');

      handleSelectTrip(newTripId);
    } catch (error) {
      console.error('建立旅行失敗：', error);
      alert('建立旅行失敗，請稍後再試。');
    } finally {
      setIsCreatingTrip(false);
    }
  };

  // 依目前旅行重新訂閱資料
  useEffect(() => {
    if (!selectedTripId) return;

    const unsubscribeMembers = dbService.subscribeField('members', (data) => {
      if (data && Array.isArray(data)) {
        setMembers(data);
      } else if (data === undefined) {
        dbService.updateField('members', []);
      }
    });

    const unsubscribeDrive = dbService.subscribeField('sharedDriveUrl', (data) => {
      setSharedDriveUrl(data || '');
    });

    return () => {
      if (typeof unsubscribeMembers === 'function') unsubscribeMembers();
      if (typeof unsubscribeDrive === 'function') unsubscribeDrive();
    };
  }, [selectedTripId]);

  const saveMembersToCloud = (updatedMembers: Member[]) => {
    setMembers(updatedMembers);
    dbService.updateField('members', updatedMembers);
  };

  const handleToggleLock = () => {
    if (isEditMode) {
      setIsEditMode(false);
    } else {
      setShowLockModal(true);
    }
  };

  // 首頁旅行目錄鎖頭
const handleDirectoryLock = () => {
  if (isDirectoryEditMode) {
    setIsDirectoryEditMode(false);
  } else {
    setShowDirectoryLockModal(true);
  }
};

// 驗證首頁管理密碼
const handleVerifyDirectoryPin = () => {
  if (directoryPinInput === '007') {
    setIsDirectoryEditMode(true);
    setShowDirectoryLockModal(false);
    setDirectoryPinInput('');
  } else {
    alert('密碼錯誤！');
    setDirectoryPinInput('');
  }
};

// 開啟旅行編輯視窗
const handleOpenEditTrip = (trip: TripSummary) => {
  setEditingTrip(trip);
  setEditTripName(trip.name || '');
  setEditTripDestination(trip.destination || '');
  setEditTripStartDate(trip.startDate || '');
  setEditTripEndDate(trip.endDate || '');
};

// 儲存旅行修改
const handleUpdateTrip = async () => {
  if (!editingTrip || !editTripName.trim()) {
    alert('請輸入旅行名稱');
    return;
  }

  try {
    setIsUpdatingTrip(true);

    await updateTrip(editingTrip.id, {
      name: editTripName.trim(),
      destination: editTripDestination.trim(),
      startDate: editTripStartDate,
      endDate: editTripEndDate,
    });

    const updatedTrips = await getTrips();
    setTrips(updatedTrips);
    writeTripsCache(updatedTrips);
    setEditingTrip(null);

    alert('旅行資料已更新！');
  } catch (error) {
    console.error('修改旅行失敗：', error);
    alert('修改失敗，請稍後再試。');
  } finally {
    setIsUpdatingTrip(false);
  }
};

// 開啟刪除確認視窗
const handleOpenDeleteTrip = (trip: TripSummary) => {
  setTripToDelete(trip);
  setDeleteConfirmText('');
};

// 確認刪除旅行
const handleConfirmDeleteTrip = async () => {
  if (!tripToDelete || deleteConfirmText !== 'delete') {
    return;
  }

  try {
    setIsDeletingTrip(true);

    await deleteTrip(tripToDelete.id);

    setTrips(prev => {
      const updated = prev.filter(trip => trip.id !== tripToDelete.id);
      writeTripsCache(updated);
      return updated;
    });

    if (localStorage.getItem('lastSelectedTripId') === tripToDelete.id) {
      localStorage.removeItem('lastSelectedTripId');
    }

    setTripToDelete(null);
    setDeleteConfirmText('');

    alert('旅行已刪除。');
  } catch (error) {
    console.error('刪除旅行失敗：', error);
    alert('刪除失敗，請檢查 Firebase 權限或網路連線。');
  } finally {
    setIsDeletingTrip(false);
  }
};

  const handleVerifyPin = () => {
    if (pinInput === '007') {
      setIsEditMode(true);
      setShowLockModal(false);
      setPinInput('');
    } else {
      alert('密碼錯誤！');
      setPinInput('');
    }
  };

  const addMember = (name: string) => {
    const newMember: Member = {
      id: Date.now().toString(),
      name,
      title: 'Adventure Buddy',
      avatar: `https://picsum.photos/seed/${Math.random()}/100/100`
    };
    saveMembersToCloud([...members, newMember]);
  };

  const deleteMember = (id: string) => {
    const nextMembers = members.filter(m => m.id !== id);
    saveMembersToCloud(nextMembers);
  };

  const updateMemberAvatar = async (id: string, file: File) => {
    const url = await uploadMemberAvatar(id, file, members);

    setMembers(prev =>
      prev.map(m =>
        m.id === id ? { ...m, avatar: url } : m
      )
    );
  };

  const updateSharedDriveUrl = (url: string) => {
    setSharedDriveUrl(url);
    dbService.updateField('sharedDriveUrl', url);
  };

  const updateMemberInfo = (id: string, name: string, title: string) => {
    saveMembersToCloud(
      members.map(m =>
        m.id === id ? { ...m, name, title } : m
      )
    );
  };

  // 原本五個功能頁面
  const renderContent = () => {
    switch (activeTab) {
      case 'schedule':
        return <ScheduleView key={selectedTripId} isEditMode={isEditMode} onToggleLock={handleToggleLock} />;
      case 'bookings':
        return <BookingsView key={selectedTripId} isEditMode={isEditMode} onToggleLock={handleToggleLock} />;
      case 'expense':
        return <ExpenseView key={selectedTripId} members={members || []} />;
      case 'planning':
        return <PlanningView key={selectedTripId} members={members || []} />;
      case 'members':
        return (
          <MembersView
            members={members || []}
            onAddMember={addMember}
            onUpdateAvatar={updateMemberAvatar}
            onDeleteMember={deleteMember}
            onUpdateMemberInfo={updateMemberInfo}
            isEditMode={isEditMode}
            onToggleLock={handleToggleLock}
            driveUrl={sharedDriveUrl}
            onUpdateDriveUrl={updateSharedDriveUrl}
          />
        );
      default:
        return <ScheduleView isEditMode={isEditMode} onToggleLock={handleToggleLock} />;
    }
  };

  const navItems = [
    { id: 'schedule', icon: 'fa-calendar-days', label: '行程' },
    { id: 'bookings', icon: 'fa-ticket', label: '預訂' },
    { id: 'expense', icon: 'fa-wallet', label: '記帳' },
    { id: 'planning', icon: 'fa-list-check', label: '準備' },
    { id: 'members', icon: 'fa-user-group', label: '成員' }
  ];

  const currentTrip = trips.find(trip => trip.id === selectedTripId);
  // 旅行主題預設配色
const themePresets: { name: string; theme: TripTheme }[] = [
  {
    name: '奶油風',
    theme: {
      background: '#E7DDD3',
      surface: '#D2C2B2',
      primary: '#577C8E',
      accent: '#DC8670',
      text: '#2B2C2B',
      nav: '#2B2C2B'
    }
  },
  {
    name: '北歐風',
    theme: {
      background: '#EAF0F2',
      surface: '#D5E0E5',
      primary: '#577C8E',
      accent: '#D99A78',
      text: '#263238',
      nav: '#263238'
    }
  },
  {
    name: '森林風',
    theme: {
      background: '#E7EBDD',
      surface: '#D1DCC5',
      primary: '#557A46',
      accent: '#C58B52',
      text: '#28352A',
      nav: '#28352A'
    }
  },
  {
    name: '海洋風',
    theme: {
      background: '#E5EFF3',
      surface: '#C9DFE8',
      primary: '#367C9B',
      accent: '#E29B78',
      text: '#20323A',
      nav: '#20323A'
    }
  }
];

// 開啟主題設定
const handleOpenThemeModal = () => {
  if (!currentTrip) return;

  setThemeDraft({ ...currentTrip.theme });
  setShowThemeModal(true);
};

// 儲存主題設定
const handleSaveTheme = async () => {
  if (!selectedTripId || !themeDraft) return;

  try {
    setIsSavingTheme(true);

    await dbService.updateField('theme', themeDraft);

    setTrips(prev => {
      const updated = prev.map(trip =>
        trip.id === selectedTripId
          ? { ...trip, theme: { ...themeDraft } }
          : trip
      );
      writeTripsCache(updated);
      return updated;
    });

    setShowThemeModal(false);
    alert('主題顏色已儲存！');
  } catch (error) {
    console.error('儲存主題失敗：', error);
    alert('儲存失敗，請稍後再試。');
  } finally {
    setIsSavingTheme(false);
  }
};

  // ======================================
  // 旅行目錄畫面
  // ======================================
  if (!selectedTripId) {
    return (
      <div className="min-h-screen max-w-lg mx-auto bg-cream overflow-x-hidden relative flex flex-col px-5">
       <div className="pt-[calc(env(safe-area-inset-top)+2rem)] pb-6">
  <div className="flex items-start justify-between">
    <div>
      <p className="text-steel text-xs font-bold tracking-[0.25em] mb-2">
        MY TRAVEL COLLECTION
      </p>

      <h1 className="text-3xl font-bold text-ink">
        我的旅行
      </h1>

      <p className="text-steel text-sm mt-2">
        選擇一趟旅行，開始你的旅程
      </p>
    </div>

    <button
      type="button"
      onClick={handleDirectoryLock}
      className="w-10 h-10 rounded-full bg-white/70 text-steel flex items-center justify-center shadow-sm"
      title={isDirectoryEditMode ? '鎖定管理模式' : '管理旅行'}
    >
      <i className={`fa-solid ${isDirectoryEditMode ? 'fa-lock-open' : 'fa-lock'} text-lg`} />
    </button>
  </div>

  {isDirectoryEditMode && (
    <p className="text-xs text-harbor font-bold mt-3">
      <i className="fa-solid fa-pen-to-square mr-1" />
      旅行管理模式已開啟
    </p>
  )}
</div>

        {isLoadingTrips ? (
          <div className="flex-1 flex items-center justify-center text-steel">
            正在讀取旅行資料...
          </div>
        ) : (
          <>
           <div className="space-y-4 pb-8">
  {trips.map((trip) => (
    <div
      key={trip.id}
      className="w-full bg-white rounded-3xl overflow-hidden shadow-sm border border-paper/60"
    >
      <button
        type="button"
        onClick={() => handleSelectTrip(trip.id)}
        className="w-full text-left active:scale-[0.98] transition-all"
      >
        <div className="h-3 bg-harbor" />

        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-ink">
                {trip.name}
              </h2>

              {trip.destination && (
                <p className="text-steel text-sm mt-1">
                  <i className="fa-solid fa-location-dot mr-2" />
                  {trip.destination}
                </p>
              )}
            </div>

            <i className="fa-solid fa-chevron-right text-harbor mt-2" />
          </div>

          {(trip.startDate || trip.endDate) && (
            <p className="text-steel text-xs mt-4">
              <i className="fa-regular fa-calendar mr-2" />
              {trip.startDate || '日期未定'}
              {trip.endDate ? ` ～ ${trip.endDate}` : ''}
            </p>
          )}

          {trip.id === 'trip_2025_nordic_master' && (
            <span className="inline-block mt-4 text-xs font-bold text-harbor bg-cream px-3 py-1 rounded-full">
              原有旅行
            </span>
          )}
        </div>
      </button>

      {isDirectoryEditMode && (
        <div className="flex gap-3 px-5 pb-5">
          <button
            type="button"
            onClick={() => handleOpenEditTrip(trip)}
            className="flex-1 py-3 rounded-xl bg-cream text-harbor font-bold text-sm"
          >
            <i className="fa-solid fa-pen mr-2" />
            編輯
          </button>

          <button
            type="button"
            onClick={() => handleOpenDeleteTrip(trip)}
            className="flex-1 py-3 rounded-xl bg-red-50 text-red-600 font-bold text-sm"
          >
            <i className="fa-solid fa-trash mr-2" />
            刪除
          </button>
        </div>
      )}
    </div>
  ))}

  {isDirectoryEditMode && (
    <button
      type="button"
      onClick={() => setShowCreateTrip(true)}
      className="w-full min-h-32 border-2 border-dashed border-steel/50 rounded-3xl flex flex-col items-center justify-center gap-3 text-steel hover:bg-white/40 transition-colors"
    >
      <i className="fa-solid fa-circle-plus text-3xl" />
      <span className="font-bold">新增一趟旅行</span>
      <span className="text-xs">
        建立獨立的行程、預訂、記帳與成員資料
      </span>
    </button>
  )}
</div>
          </>
        )}

        {/* 首頁管理密碼視窗 */}
{showDirectoryLockModal && (
  <div className="fixed inset-0 z-[110] bg-black/50 flex items-center justify-center p-5">
    <div className="bg-cream w-full max-w-md rounded-3xl p-6 shadow-xl">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold text-ink">
          啟用旅行管理
        </h2>
        <button
          type="button"
          onClick={() => {
            setShowDirectoryLockModal(false);
            setDirectoryPinInput('');
          }}
          className="text-steel text-xl"
        >
          <i className="fa-solid fa-xmark" />
        </button>
      </div>

      <p className="text-steel text-sm mb-4 text-center">
        請輸入管理密碼以開啟新增、編輯及刪除功能
      </p>

      <input
        type="password"
        value={directoryPinInput}
        onChange={e => setDirectoryPinInput(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') handleVerifyDirectoryPin();
        }}
        maxLength={3}
        placeholder="***"
        className="w-full p-4 text-center text-3xl tracking-[0.5em] bg-white border-2 border-paper rounded-2xl"
        autoFocus
      />

      <button
        type="button"
        onClick={handleVerifyDirectoryPin}
        className="w-full mt-4 py-4 rounded-2xl bg-harbor text-white font-bold"
      >
        確認驗證
      </button>
    </div>
  </div>
)}

{/* 編輯旅行視窗 */}
{editingTrip && (
  <div className="fixed inset-0 z-[110] bg-black/50 flex items-center justify-center p-5">
    <div className="bg-cream w-full max-w-md rounded-3xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl font-bold text-ink">編輯旅行</h2>
        <button
          type="button"
          onClick={() => setEditingTrip(null)}
          className="text-steel text-xl"
        >
          <i className="fa-solid fa-xmark" />
        </button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-sm font-bold text-ink mb-2">
            旅行名稱 *
          </label>
          <input
            value={editTripName}
            onChange={e => setEditTripName(e.target.value)}
            className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-ink mb-2">
            目的地
          </label>
          <input
            value={editTripDestination}
            onChange={e => setEditTripDestination(e.target.value)}
            className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-ink mb-2">
            開始日期
          </label>
          <input
            type="date"
            value={editTripStartDate}
            onChange={e => setEditTripStartDate(e.target.value)}
            className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-ink mb-2">
            結束日期
          </label>
          <input
            type="date"
            value={editTripEndDate}
            onChange={e => setEditTripEndDate(e.target.value)}
            className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
          />
        </div>

        <button
          type="button"
          onClick={handleUpdateTrip}
          disabled={isUpdatingTrip || !editTripName.trim()}
          className="w-full py-4 rounded-2xl bg-harbor text-white font-bold disabled:opacity-50"
        >
          {isUpdatingTrip ? '儲存中...' : '儲存修改'}
        </button>
      </div>
    </div>
  </div>
)}

{/* 刪除旅行二次確認視窗 */}
{tripToDelete && (
  <div className="fixed inset-0 z-[120] bg-black/50 flex items-center justify-center p-5">
    <div className="bg-cream w-full max-w-md rounded-3xl p-6 shadow-xl">
      <div className="text-center">
        <i className="fa-solid fa-triangle-exclamation text-3xl text-red-500 mb-3" />

        <h2 className="text-xl font-bold text-ink">
          是否確認刪除？
        </h2>

        <p className="text-sm text-steel mt-3">
          即將刪除「{tripToDelete.name}」。
          <br />
          此操作會一併刪除該旅行的相關資料，且無法復原。
        </p>
      </div>

      <div className="mt-5">
        <label className="block text-sm font-bold text-ink mb-2">
          請輸入小寫 delete 以確認
        </label>

        <input
          type="text"
          value={deleteConfirmText}
          onChange={e => setDeleteConfirmText(e.target.value)}
          placeholder="delete"
          className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
          autoComplete="off"
        />
      </div>

      <div className="flex gap-3 mt-5">
        <button
          type="button"
          onClick={() => {
            setTripToDelete(null);
            setDeleteConfirmText('');
          }}
          disabled={isDeletingTrip}
          className="flex-1 py-3 rounded-xl bg-white text-steel font-bold"
        >
          取消
        </button>

        <button
          type="button"
          onClick={handleConfirmDeleteTrip}
          disabled={isDeletingTrip || deleteConfirmText !== 'delete'}
          className="flex-1 py-3 rounded-xl bg-red-600 text-white font-bold disabled:opacity-40"
        >
          {isDeletingTrip ? '刪除中...' : '確認刪除'}
        </button>
      </div>
    </div>
  </div>
)}
        {showCreateTrip && (
          <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-5">
            <div className="bg-cream w-full max-w-md rounded-3xl p-6 shadow-xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-5">
                <h2 className="text-xl font-bold text-ink">新增旅行</h2>
                <button
                  onClick={() => setShowCreateTrip(false)}
                  className="text-steel text-xl"
                  aria-label="關閉"
                >
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-ink mb-2">旅行名稱 *</label>
                  <input
                    value={newTripName}
                    onChange={e => setNewTripName(e.target.value)}
                    placeholder="例如：日本關西之旅"
                    className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-ink mb-2">目的地</label>
                  <input
                    value={newTripDestination}
                    onChange={e => setNewTripDestination(e.target.value)}
                    placeholder="例如：名古屋、大阪、奈良"
                    className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-ink mb-2">出發日期</label>
                  <input
                    type="date"
                    value={newTripStartDate}
                    onChange={e => setNewTripStartDate(e.target.value)}
                    className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-ink mb-2">結束日期</label>
                  <input
                    type="date"
                    value={newTripEndDate}
                    onChange={e => setNewTripEndDate(e.target.value)}
                    className="w-full p-3 rounded-xl border border-paper bg-white text-ink"
                  />
                </div>

                <button
                  onClick={handleCreateTrip}
                  disabled={isCreatingTrip}
                  className="w-full py-4 rounded-2xl bg-harbor text-white font-bold disabled:opacity-50"
                >
                  {isCreatingTrip ? '建立中...' : '建立旅行'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ======================================
  // 原本旅行功能畫面
  // ======================================
return (
  <div
    className="min-h-screen max-w-lg mx-auto bg-cream overflow-x-hidden relative flex flex-col"
    style={{
      '--trip-background': currentTrip?.theme.background || '#E7DDD3',
      '--trip-surface': currentTrip?.theme.surface || '#D2C2B2',
      '--trip-primary': currentTrip?.theme.primary || '#577C8E',
      '--trip-accent': currentTrip?.theme.accent || '#DC8670',
      '--trip-text': currentTrip?.theme.text || '#2B2C2B',
      '--trip-nav': currentTrip?.theme.nav || '#2B2C2B',
      backgroundColor: currentTrip?.theme.background || '#E7DDD3',
    } as React.CSSProperties}
  >
    <div className="pt-[env(safe-area-inset-top)] flex-shrink-0" />

      {/* 返回旅行目錄 */}
      <div className="px-4 pt-3 pb-1 flex items-center justify-between">
        <button
          onClick={handleBackToDirectory}
          className="text-harbor text-sm font-bold flex items-center gap-2 py-2"
        >
          <i className="fa-solid fa-chevron-left" />
          旅行目錄
        </button>
       <div className="flex items-center gap-2 min-w-0">
  <span className="text-ink text-sm font-bold truncate">
    {currentTrip?.name || '目前旅行'}
  </span>

  <button
    onClick={handleOpenThemeModal}
    className="flex-shrink-0 w-9 h-9 rounded-full flex items-center justify-center"
    style={{
      backgroundColor: 'var(--trip-surface)',
      color: 'var(--trip-text)'
    }}
    title="調整旅行主題"
  >
    <i className="fa-solid fa-palette"></i>
  </button>
</div>
      </div>

      <main className="w-full flex-grow overflow-x-hidden pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {renderContent()}
      </main>

      <Modal isOpen={showLockModal} onClose={() => setShowLockModal(false)} title="啟用編輯權限">
        <div className="space-y-4 text-center overflow-x-hidden">
          <p className="text-steel text-sm font-bold">請輸入編輯密碼以開啟修改功能</p>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            className="w-full p-4 text-center text-3xl tracking-[0.5em] bg-white border-2 border-paper rounded-2xl focus:border-harbor transition-colors"
            placeholder="***"
            maxLength={3}
            autoFocus
          />
          <NordicButton onClick={handleVerifyPin} className="w-full py-4">
            確認驗證
          </NordicButton>
        </div>
</Modal>

{/* 旅行主題設定 Modal */}
<Modal
  isOpen={showThemeModal}
  onClose={() => setShowThemeModal(false)}
  title="旅行主題設定"
>
  {themeDraft && (
    <div className="space-y-5 max-h-[70vh] overflow-y-auto">

      {/* 預設配色 */}
      <div>
        <h3 className="text-sm font-bold text-ink mb-3">
          <i className="fa-solid fa-palette mr-2"></i>
          選擇預設配色
        </h3>

        <div className="grid grid-cols-2 gap-3">
          {themePresets.map((preset) => (
            <button
              key={preset.name}
              onClick={() => setThemeDraft({ ...preset.theme })}
              className="p-3 rounded-2xl border-2 text-left transition-all active:scale-95"
              style={{
                backgroundColor: preset.theme.background,
                borderColor: themeDraft.background === preset.theme.background &&
                  themeDraft.surface === preset.theme.surface &&
                  themeDraft.primary === preset.theme.primary
                    ? preset.theme.primary
                    : '#D2C2B2'
              }}
            >
              <div className="flex gap-1 mb-2">
                <div
                  className="w-7 h-7 rounded-full"
                  style={{ backgroundColor: preset.theme.background }}
                />
                <div
                  className="w-7 h-7 rounded-full"
                  style={{ backgroundColor: preset.theme.surface }}
                />
                <div
                  className="w-7 h-7 rounded-full"
                  style={{ backgroundColor: preset.theme.primary }}
                />
                <div
                  className="w-7 h-7 rounded-full"
                  style={{ backgroundColor: preset.theme.accent }}
                />
              </div>

              <span
                className="text-sm font-bold"
                style={{ color: preset.theme.text }}
              >
                {preset.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* 即時預覽 */}
      <div>
        <h3 className="text-sm font-bold text-ink mb-3">
          <i className="fa-solid fa-eye mr-2"></i>
          即時預覽
        </h3>

        <div
          className="rounded-2xl p-4 space-y-3"
          style={{
            backgroundColor: themeDraft.background,
            color: themeDraft.text
          }}
        >
          <div
            className="rounded-xl p-4"
            style={{ backgroundColor: themeDraft.surface }}
          >
            <div className="font-bold text-base mb-2">
              {currentTrip?.name || '我的旅行'}
            </div>

            <div className="text-xs opacity-70 mb-3">
              行程卡片預覽
            </div>

            <button
              type="button"
              className="w-full py-2 rounded-xl text-sm font-bold"
              style={{
                backgroundColor: themeDraft.primary,
                color: '#FFFFFF'
              }}
            >
              主要按鈕
            </button>
          </div>

          <div
            className="rounded-xl p-3 text-sm font-bold text-center"
            style={{
              backgroundColor: themeDraft.accent,
              color: '#FFFFFF'
            }}
          >
            輔助強調色
          </div>

          <div
            className="rounded-xl p-3 text-center text-xs font-bold"
            style={{
              backgroundColor: themeDraft.nav,
              color: '#FFFFFF'
            }}
          >
            底部導覽列預覽
          </div>
        </div>
      </div>

      {/* 自訂顏色 */}
      <div>
        <h3 className="text-sm font-bold text-ink mb-3">
          <i className="fa-solid fa-sliders mr-2"></i>
          自訂顏色
        </h3>

        <div className="space-y-3">
          {([
            { key: 'background', label: '背景顏色' },
            { key: 'surface', label: '卡片顏色' },
            { key: 'primary', label: '主要按鈕顏色' },
            { key: 'accent', label: '輔助強調顏色' },
            { key: 'text', label: '文字顏色' },
            { key: 'nav', label: '底部導覽列顏色' }
          ] as const).map((field) => (
            <div
              key={field.key}
              className="flex items-center gap-3 p-3 rounded-xl border border-paper bg-white"
            >
              <input
                type="color"
                value={
                  /^#[0-9A-Fa-f]{6}$/.test(themeDraft[field.key])
                    ? themeDraft[field.key]
                    : '#FFFFFF'
                }
                onChange={(e) =>
                  setThemeDraft({
                    ...themeDraft,
                    [field.key]: e.target.value.toUpperCase()
                  })
                }
                className="w-11 h-11 rounded-lg border-0 cursor-pointer"
              />

              <div className="flex-1 min-w-0">
                <label className="block text-xs font-bold text-ink mb-1">
                  {field.label}
                </label>

                <input
                  type="text"
                  value={themeDraft[field.key]}
                  onChange={(e) =>
                    setThemeDraft({
                      ...themeDraft,
                      [field.key]: e.target.value.toUpperCase()
                    })
                  }
                  placeholder="#FFFFFF"
                  className="w-full text-sm font-mono font-bold text-ink bg-cream rounded-lg px-3 py-2 outline-none"
                />
              </div>
            </div>
          ))}
        </div>

        <p className="text-[10px] text-steel mt-2">
          可以使用色彩選擇器，或直接輸入 HEX 色碼，例如 #E7DDD3。
        </p>
      </div>

      {/* 操作按鈕 */}
      <div className="flex gap-3 pt-2">
        <button
          onClick={() => setThemeDraft({ ...themePresets[0].theme })}
          className="flex-1 py-3 rounded-xl border-2 border-paper text-sm font-bold text-ink"
        >
          恢復預設
        </button>

        <button
          onClick={handleSaveTheme}
          disabled={
            isSavingTheme ||
            !Object.values(themeDraft).every(
              (color) => /^#[0-9A-Fa-f]{6}$/.test(color)
            )
          }
          className="flex-1 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40"
          style={{ backgroundColor: 'var(--trip-primary)' }}
        >
          {isSavingTheme ? '儲存中...' : '儲存主題'}
        </button>
      </div>

    </div>
  )}
</Modal>

<nav className="fixed bottom-0 left-0 right-0 glass-nav z-50">
        <div className="max-w-lg mx-auto flex justify-around items-center h-20 px-4">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`flex flex-col items-center justify-center flex-1 transition-all duration-300 relative ${active ? 'text-harbor' : 'text-cream/40'}`}
              >
                {active && (
                  <div className="absolute top-[-12px] w-12 h-1.5 bg-harbor rounded-full animate-in fade-in zoom-in duration-300"></div>
                )}
                <i className={`fa-solid ${item.icon} text-xl mb-1 ${active ? 'scale-110' : ''}`}></i>
                <span className={`text-[10px] font-bold tracking-wider uppercase ${active ? 'opacity-100' : 'opacity-60'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <SyncStatusBar />
    </div>
  );
};

export default App;
