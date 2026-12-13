
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Modal, NordicButton } from '../components/Shared';
import type { Booking, BookingType } from '../types';
import { bookingsService, uploadBookingImage } from '../firebaseService';

interface BookingsViewProps {
  isEditMode?: boolean;
  onToggleLock?: () => void;
}

const BookingsView: React.FC<BookingsViewProps> = ({ isEditMode, onToggleLock }) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [activeTab, setActiveTab] = useState<BookingType>('flight');
  const [expandedFlightId, setExpandedFlightId] = useState<string | null>(null);
  const [expandedTicketId, setExpandedTicketId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingBooking, setEditingBooking] = useState<Partial<Booking> | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

useEffect(() => {
  const unsubscribe = bookingsService.subscribe(setBookings);
  return () => unsubscribe();
}, []);

  const filteredBookings = useMemo(() => {
    return bookings.filter(b => b.type === activeTab).sort((a, b) => a.date.localeCompare(b.date));
  }, [bookings, activeTab]);

const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
  const file = e.target.files?.[0];
  if (!file || !editingBooking) {
    e.target.value = '';
    return;
  }

  setIsUploadingImage(true);
  setImageUploadError('');

  try {
    const bookingId = editingBooking.id || `new-${Date.now()}`;
    const url = await uploadBookingImage(bookingId, file);

    setEditingBooking(current => current ? {
      ...current,
      details: {
        ...current.details,
        image: url,
      },
    } : current);
  } catch (err) {
    console.error('Image upload failed:', err);
    const message = err instanceof Error ? err.message : String(err);
    setImageUploadError(
      message.includes('storage/unauthorized')
        ? '圖片上傳遭 Firebase Storage 拒絕。請確認 Storage Rules 允許已登入使用者寫入 bookings 路徑。'
        : `圖片上傳失敗：${message}`
    );
  } finally {
    setIsUploadingImage(false);
    e.target.value = '';
  }
};

const handleSave = async () => {
  if (!editingBooking?.title || isUploadingImage) return;

  const today = new Date().toISOString().split('T')[0];
  const checkInDate = editingBooking.details?.checkInDate || editingBooking.date || today;
  const bookingData: Partial<Booking> = {
    ...editingBooking,
    date: activeTab === 'hotel' ? checkInDate : (editingBooking.date || today),
    details: activeTab === 'hotel'
      ? {
          ...editingBooking.details,
          checkInDate,
          checkOutDate: editingBooking.details?.checkOutDate || '',
        }
      : editingBooking.details,
  };

  if (editingBooking.id) {
    await bookingsService.update(editingBooking.id, bookingData);
  } else {
    await bookingsService.add({
      ...bookingData,
      type: activeTab,
      date: bookingData.date || today,
    });
  }

  setShowAddModal(false);
  setEditingBooking(null);
  setImageUploadError('');
};

const deleteBooking = async (id: string) => {
  await bookingsService.delete(id);
};

  const openGoogleMaps = (address: string) => {
    if (!address) return;
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank');
  };

  const renderWalletFlight = (flight: Booking, idx: number) => {
    const isExpanded = expandedFlightId === flight.id;
    const isAnyExpanded = expandedFlightId !== null;
    
    const headerExposure = 75; 
    let translateY = idx * headerExposure; 
    let opacity = 1;

    if (isAnyExpanded) {
      if (isExpanded) {
        translateY = 0;
      } else {
        translateY = 1000;
        opacity = 0;
      }
    }

    return (
      <div 
        key={flight.id}
        onClick={() => setExpandedFlightId(isExpanded ? null : flight.id)}
        className="absolute w-full left-0 right-0 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
        style={{ 
          transform: `translateY(${translateY}px)`,
          zIndex: isExpanded ? 50 : 10 + idx,
          opacity: opacity,
        }}
      >
        <div   className="rounded-[2rem] overflow-hidden shadow-xl relative border border-black/5 transition-all duration-500"   style={{ backgroundColor: 'var(--trip-surface)' }} >
          <div   className="px-8 py-3 text-white"   style={{ backgroundColor: 'var(--trip-primary)' }} >
            <div className="flex justify-between items-center">
              <div className="flex flex-col">
                <div className="text-[8px] font-bold tracking-[0.3em] opacity-50 uppercase">BOARDING PASS</div>
                <div className="text-xl font-bold tracking-tight">{flight.title}</div>
              </div>
              <div className="flex items-center gap-3">
                <div className="bg-[var(--trip-surface)]/40 px-3 py-1 rounded-full flex items-center gap-2 border border-white/5">
                  <span className="text-[10px] font-bold tracking-wider">{flight.date}</span>
                  <i className="fa-solid fa-plane text-[8px] -rotate-45"></i>
                </div>
                {isEditMode && (
                  <div className="flex gap-3">
                    <button onClick={(e) => { e.stopPropagation(); setEditingBooking(flight); setShowAddModal(true); }} className="hover:text-[var(--trip-primary)] transition-colors opacity-60">
                    <i className="fa-solid fa-pen text-xs"></i>
                  </button>
                  
                  <button onClick={(e) => { e.stopPropagation(); deleteBooking(flight.id); }} className="hover:text-[var(--trip-accent)] transition-colors opacity-60">
                    <i className="fa-solid fa-trash-can text-xs"></i>
                  </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="px-10 py-4 relative">
            <div className="absolute left-[-12px] top-[-12px] w-6 h-6 rounded-full bg-[var(--trip-background)] shadow-inner border border-black/5"></div>
            <div className="absolute right-[-12px] top-[-12px] w-6 h-6 rounded-full bg-[var(--trip-background)] shadow-inner border border-black/5"></div>
            <div className="flex justify-between items-center">
              <div className="text-left min-w-[80px]">
                <div className="text-3xl font-bold text-[var(--trip-text)] tracking-tighter leading-none">{flight.details.from || '---'}</div>
                <div className="text-base font-bold text-[var(--trip-text)]/70 mt-1">{flight.details.depTime || '--:--'}</div>
                <div className="text-[8px] text-[var(--trip-text)]/40 font-bold uppercase tracking-[0.15em] mt-2">DEPARTURE</div>
              </div>
              <div className="flex-grow flex flex-col items-center justify-center px-6 pt-1">
                <div className="text-[9px] text-[var(--trip-text)]/20 font-bold mb-2 tracking-widest uppercase">FLIGHT</div>
                <div className="w-full border-t border-dashed border-[var(--trip-primary)]/20 relative flex items-center justify-center">
                  <i className="fa-solid fa-plane text-white/80 text-base bg-[var(--trip-primary)] px-2 -rotate-45 absolute top-[-9px]"></i>
                  {flight.details.voucherUrl && (
                    <a 
                      href={flight.details.voucherUrl} 
                      target="_blank" 
                      rel="noreferrer" 
                      onClick={(e) => e.stopPropagation()} 
                      className="absolute top-[12px] text-[var(--trip-primary)]/60 hover:text-[var(--trip-primary)] transition-colors"
                      title="查看憑證"
                    >
                      <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                    </a>
                  )}
                </div>
              </div>
              <div className="text-right min-w-[80px]">
                <div className="text-3xl font-bold text-[var(--trip-text)] tracking-tighter leading-none">{flight.details.to || '---'}</div>
                <div className="text-base font-bold text-[var(--trip-text)]/70 mt-1">{flight.details.arrTime || '--:--'}</div>
                <div className="text-[8px] text-[var(--trip-text)]/40 font-bold uppercase tracking-[0.15em] mt-2">ARRIVAL</div>
              </div>
            </div>
            <div className="w-full h-px bg-[var(--trip-primary)]/10 my-3"></div>
            <div className="flex justify-between items-center px-1 pb-1">
              <div className="flex flex-col">
                <span className="text-[8px] font-bold text-[var(--trip-text)]/30 uppercase tracking-widest block">TERMINAL</span>
                <span className="text-sm font-bold text-[var(--trip-text)]/60">{flight.details.terminal || '--'}</span>
              </div>
              <div className="text-right flex flex-col items-center">
                <span className="text-[8px] font-bold text-[var(--trip-text)]/30 uppercase tracking-widest block">CLASS</span>
                <span className="text-sm font-bold text-[var(--trip-text)]/60">{flight.details.cabinClass || '--'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderWalletTicket = (ticket: Booking, idx: number) => {
    const isExpanded = expandedTicketId === ticket.id;
    const isAnyExpanded = expandedTicketId !== null;
    
    const headerExposure = 110; 
    let translateY = idx * headerExposure; 
    let opacity = 1;

    if (isAnyExpanded) {
      if (isExpanded) {
        translateY = 0;
      } else {
        translateY = 1000;
        opacity = 0;
      }
    }

    return (
      <div 
        key={ticket.id}
        onClick={() => setExpandedTicketId(isExpanded ? null : ticket.id)}
        className="absolute w-full left-0 right-0 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
        style={{ 
          transform: `translateY(${translateY}px)`,
          zIndex: isExpanded ? 50 : 10 + idx,
          opacity: opacity,
        }}
      >
        <div   className="rounded-[2rem] overflow-hidden shadow-xl border border-black/5 transition-all duration-500 relative flex flex-col"   style={{ backgroundColor: 'var(--trip-surface)' }} >
          <div className="flex items-stretch min-h-[150px]">
            <div   className="w-[85px] flex flex-col items-center justify-center py-6 gap-3 relative border-r border-dashed border-white/30"   style={{ backgroundColor: 'var(--trip-primary)' }} >
              <i className="fa-solid fa-train text-white text-2xl"></i>
              <div className="flex-grow flex items-center justify-center">
                <div className="[writing-mode:vertical-lr] rotate-180 text-white font-bold text-[8px] tracking-[0.3em] uppercase leading-none">
                  TRANSIT TICKET
                </div>
              </div>
            </div>

            <div className="flex-grow p-5 flex flex-col justify-between">
              <div className="flex justify-between items-start">
                <h3 className="text-xl font-bold text-[var(--trip-primary)] tracking-tight leading-none pt-1">{ticket.title}</h3>
                {isEditMode && (
                  <div className="flex gap-2">
                    <button 
                      onClick={(e) => { e.stopPropagation(); setEditingBooking(ticket); setShowAddModal(true); }}
                      className="w-7 h-7 rounded-full bg-[var(--trip-primary)]/10 text-[var(--trip-primary)] flex items-center justify-center hover:bg-[var(--trip-primary)]/20 transition-all"
                    >
                      <i className="fa-solid fa-pen text-[9px]"></i>
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); deleteBooking(ticket.id); }}
                      className="w-7 h-7 rounded-full bg-[var(--trip-accent)]/10 text-[var(--trip-accent)] flex items-center justify-center hover:bg-[var(--trip-accent)]/20 transition-all"
                    >
                      <i className="fa-solid fa-trash-can text-[9px]"></i>
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-2 flex flex-col">
                <div className="flex justify-between items-end mb-0.5 px-1">
                  <div className="flex flex-col">
                    <span className="text-[6px] font-bold text-[var(--trip-text)] uppercase tracking-widest opacity-60 mb-0.5">DEPARTURE</span>
                    <span className="text-sm font-bold text-[var(--trip-primary)] leading-none">{ticket.details.from || '---'}</span>
                  </div>
                  <div className="flex flex-col text-right items-end">
                    <span className="text-[6px] font-bold text-[var(--trip-text)] uppercase tracking-widest opacity-60 mb-0.5">ARRIVAL</span>
                    <span className="text-sm font-bold text-[var(--trip-primary)] leading-none">{ticket.details.to || '---'}</span>
                  </div>
                </div>

                <div className="flex justify-between items-center py-1">
                   <div className="text-xl font-bold text-[var(--trip-text)]">{ticket.details.depTime || '--:--'}</div>
                   <div className="flex-grow mx-3 flex flex-col items-center justify-center">
                      <div className="w-full flex items-center gap-1">
                         <div className="flex-grow h-px border-t border-dashed border-[var(--trip-primary)]/30"></div>
                         <i className="fa-solid fa-chevron-right text-[var(--trip-text)]/30 text-[7px]"></i>
                         <div className="flex-grow h-px border-t border-dashed border-[var(--trip-primary)]/30"></div>
                      </div>
                   </div>
                   <div className="text-xl font-bold text-[var(--trip-text)]">{ticket.details.arrTime || '--:--'}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-black/5 flex justify-between items-center mt-2 px-0.5">
                <span className="text-[10px] font-bold text-[var(--trip-text)]">{ticket.date}</span>
                <span className="text-[8px] font-bold text-[var(--trip-text)] uppercase tracking-widest">
                  SEAT: {ticket.details.seat || '--'}
                </span>
              </div>
            </div>
          </div>

          <div   className={`overflow-hidden transition-all duration-500 ${isExpanded ? 'max-h-[300px] border-t border-black/5' : 'max-h-0'}`}   style={{ backgroundColor: 'var(--trip-surface)' }} >
            <div className="p-6">
              <div   className="p-5 rounded-3xl border border-black/5"   style={{ backgroundColor: 'var(--trip-background)' }} >
                <span className="text-[8px] font-bold text-[var(--trip-text)] uppercase tracking-widest block mb-2 opacity-60">乘車備註</span>
                <p className="text-sm text-[var(--trip-text)]/70 font-bold leading-relaxed">
                  {ticket.details.info || '尚未輸入詳細乘車資訊'}
                </p>
                
                <div className="mt-4">
                  {ticket.details.voucherUrl && (
                    <div className="pt-3">
                      <a 
                        href={ticket.details.voucherUrl} 
                        target="_blank" 
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-[9px] font-bold text-[var(--trip-primary)] border border-[var(--trip-primary)]/20 px-4 py-2 rounded-full hover:bg-[var(--trip-primary)] hover:text-white transition-all inline-flex items-center gap-2 shadow-sm"
                      >
                        <i className="fa-solid fa-file-invoice"></i>
                        查看車票憑證
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderGenericCard = (booking: Booking) => {
    const typeLabel = booking.type === 'hotel' ? 'HOTEL' : 'ACTIVITY';
    const dateLabel = booking.type === 'hotel' ? 'CHECK-IN' : 'DATE';

    return (
      <div   key={booking.id}   className="rounded-[2rem] overflow-hidden shadow-lg mb-6 border border-black/5 animate-in fade-in slide-in-from-bottom-2 flex flex-col"   style={{ backgroundColor: 'var(--trip-surface)' }} >
        <div className="h-36 relative overflow-hidden group">
          <img 
            src={booking.details.image || "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&q=80&w=800"} 
            className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" 
            alt={booking.title} 
          />
          <div className="absolute top-4 left-4 bg-[var(--trip-primary)]/90 backdrop-blur-md px-3 py-1 rounded-full text-[8px] font-bold uppercase tracking-[0.2em] text-white shadow-lg border border-white/10">
            {typeLabel}
          </div>
          {isEditMode && (
            <div className="absolute top-4 right-4 flex gap-2">
              <button 
                onClick={() => { setEditingBooking(booking); setShowAddModal(true); }}
                className="w-8 h-8 rounded-full text-[var(--trip-text)] flex items-center justify-center transition-all shadow-md" style={{ backgroundColor: 'var(--trip-background)' }}
              >
                <i className="fa-solid fa-pen text-[10px]"></i>
              </button>
              <button 
                onClick={() => deleteBooking(booking.id)}
                className="w-8 h-8 rounded-full bg-[var(--trip-accent)]/90 text-white flex items-center justify-center hover:bg-[var(--trip-accent)] transition-all shadow-md"
              >
                <i className="fa-solid fa-trash-can text-[10px]"></i>
              </button>
            </div>
          )}
        </div>

        <div className="p-5 flex flex-col gap-4">
          <div className="flex justify-between items-start gap-3">
            <div className="flex-grow">
              <h3 className="text-xl font-bold text-[var(--trip-text)] tracking-tight mb-1 line-clamp-1">{booking.title}</h3>
              {booking.details.address && (
                <div 
                  onClick={() => openGoogleMaps(booking.details.address!)}
                  className="flex items-center gap-1.5 text-[var(--trip-text)]/50 text-[11px] font-bold cursor-pointer hover:text-[var(--trip-primary)] transition-colors"
                >
                  <i className="fa-solid fa-location-dot text-[9px]"></i>
                  <span className="truncate border-b border-transparent hover:border-[var(--trip-primary)]/30">{booking.details.address}</span>
                </div>
              )}
            </div>
            {booking.details.voucherUrl && (
              <a 
                href={booking.details.voucherUrl} 
                target="_blank" 
                rel="noreferrer"
                className="flex-shrink-0 text-[10px] font-bold text-[var(--trip-text)] border border-[var(--trip-text)]/20 px-3 py-1.5 rounded-full hover:bg-[var(--trip-primary)] hover:text-white transition-all flex items-center gap-1.5 shadow-sm"
              >
                查看憑證
                <i className="fa-solid fa-arrow-up-right-from-square text-[8px]"></i>
              </a>
            )}
          </div>

          {booking.type === 'hotel' ? (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-2xl border border-black/5" style={{ backgroundColor: 'var(--trip-background)' }}>
              <div className="flex flex-col gap-1">
                <span className="text-[8px] font-bold text-[var(--trip-text)] uppercase tracking-widest opacity-60">CHECK-IN 入住</span>
                <span className="text-sm font-bold text-[var(--trip-text)]">{booking.details.checkInDate || booking.date || '--'}</span>
                <span className="text-xs font-bold text-[var(--trip-primary)]">{booking.details.checkIn || '--:--'}</span>
              </div>
              <div className="flex flex-col gap-1 text-right">
                <span className="text-[8px] font-bold text-[var(--trip-text)] uppercase tracking-widest opacity-60">CHECK-OUT 退房</span>
                <span className="text-sm font-bold text-[var(--trip-text)]">{booking.details.checkOutDate || '--'}</span>
                <span className="text-xs font-bold text-[var(--trip-primary)]">{booking.details.checkOut || '--:--'}</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between p-3 rounded-2xl border border-black/5" style={{ backgroundColor: 'var(--trip-background)' }}>
              <div className="flex flex-col">
                <span className="text-[8px] font-bold text-[var(--trip-text)] uppercase tracking-widest opacity-60 mb-0.5">{dateLabel}</span>
                <span className="text-sm font-bold text-[var(--trip-text)]">{booking.date}</span>
              </div>
              {booking.type === 'activity' && booking.details.time && (
                <div className="flex flex-col text-right">
                  <span className="text-[8px] font-bold text-[var(--trip-text)] uppercase tracking-widest opacity-60 mb-0.5">TIME</span>
                  <span className="text-sm font-bold text-[var(--trip-text)]">{booking.details.time}</span>
                </div>
              )}
            </div>
          )}

          {booking.details.info && (
            <div className="px-1">
              <p className="text-[11px] text-[var(--trip-text)]/60 font-medium leading-relaxed line-clamp-2 italic">
                {booking.details.info}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="pb-36 px-4 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500 overflow-x-hidden">
      <div className="pt-2 flex justify-between items-start">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl font-bold text-[var(--trip-text)] tracking-tight">行程預訂</h1>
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
        {isEditMode && (
          <button 
            onClick={() => {
              setEditingBooking({ details: {}, date: new Date().toISOString().split('T')[0] });
              setShowAddModal(true);
            }}
            className="w-12 h-12 text-white rounded-[1.5rem] shadow-lg flex items-center justify-center text-xl active:scale-90 transition-all border-2 border-white" style={{ backgroundColor: 'var(--trip-accent)' }}
          >
            <i className="fa-solid fa-plus"></i>
          </button>
        )}
      </div>
      
      <div className="px-1 -mt-4">
        <p className="text-[var(--trip-text)] font-bold italic text-xs">集結所有旅遊憑證與驚喜</p>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar py-2">
        {(['flight', 'hotel', 'activity', 'ticket'] as BookingType[]).map(id => (
          <button 
            key={id}
            onClick={() => { setActiveTab(id); setExpandedFlightId(null); setExpandedTicketId(null); }}
            className={`px-7 py-3 rounded-full whitespace-nowrap text-[11px] font-bold transition-all uppercase tracking-widest ${activeTab === id ? 'bg-[var(--trip-primary)] text-white shadow-lg' : 'bg-[var(--trip-background)] text-[var(--trip-text)] border-2 border-[var(--trip-primary)]'}`}
          >
            {id === 'flight' ? '機票' : id === 'hotel' ? '飯店' : id === 'activity' ? '行程' : '交通票'}
          </button>
        ))}
      </div>

      <div className="min-h-[500px] relative">
        {activeTab === 'flight' ? (
          <div className="relative" style={{ height: filteredBookings.length > 0 ? `${Math.max(450, filteredBookings.length * 75 + 200)}px` : '400px' }}>
            {filteredBookings.length > 0 ? (
              filteredBookings.map((flight, idx) => renderWalletFlight(flight, idx))
            ) : (
              <div className="py-24 text-center text-[var(--trip-text)]/20 border-2 border-dashed border-[var(--trip-primary)] rounded-[2.5rem] bg-[var(--trip-surface)]/40">
                <i className="fa-solid fa-plane-departure text-6xl mb-4 opacity-10"></i>
                <p className="text-xs font-bold uppercase tracking-widest">目前尚無航班記錄</p>
              </div>
            )}
          </div>
        ) : activeTab === 'ticket' ? (
          <div className="relative" style={{ height: filteredBookings.length > 0 ? `${Math.max(450, filteredBookings.length * 110 + 350)}px` : '400px' }}>
             {filteredBookings.length > 0 ? (
                filteredBookings.map((ticket, idx) => renderWalletTicket(ticket, idx))
             ) : (
                <div className="py-24 text-center text-[var(--trip-text)]/20 border-2 border-dashed border-[var(--trip-primary)] rounded-[2.5rem] bg-[var(--trip-surface)]/40">
                  <i className="fa-solid fa-train text-6xl mb-4 opacity-10"></i>
                  <p className="text-xs font-bold uppercase tracking-widest">目前尚無交通票記錄</p>
                </div>
             )}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredBookings.length > 0 ? (
              filteredBookings.map(renderGenericCard)
            ) : (
              <div className="py-24 text-center text-[var(--trip-text)]/20 border-2 border-dashed border-[var(--trip-primary)] rounded-[2.5rem] bg-[var(--trip-surface)]/40">
                <i className="fa-solid fa-box-open text-6xl mb-4 opacity-10"></i>
                <p className="text-xs font-bold uppercase tracking-widest">目前尚無預訂記錄</p>
              </div>
            )}
          </div>
        )}
      </div>

      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title={`新增${activeTab === 'flight' ? '機票' : activeTab === 'hotel' ? '飯店' : activeTab === 'activity' ? '行程' : '交通票'}`}>
        {editingBooking && (
          <div className="space-y-3 pb-6">
            <div className="space-y-1">
              <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">
                {activeTab === 'flight' ? '航空公司/航班' : activeTab === 'hotel' ? '飯店名稱' : activeTab === 'activity' ? '活動/景點名稱' : '交通名稱'}
              </label>
              <input 
                type="text" 
                value={editingBooking.title || ''}
                onChange={(e) => setEditingBooking({ ...editingBooking, title: e.target.value })}
                className="w-full h-[56px] p-4 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] outline-none shadow-sm"
                placeholder="輸入名稱 (如：新幹線、特急號)..."
              />
            </div>

            {activeTab === 'ticket' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">日期</label>
                  <input 
                    type="date" 
                    value={editingBooking.date || ''}
                    onChange={(e) => setEditingBooking({ ...editingBooking, date: e.target.value })}
                    className="w-full h-[48px] p-4 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)]"
                  />
                </div>
                <div className="space-y-1">
                    <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">出發時間</label>
                    <input 
                      type="time" 
                      value={editingBooking.details?.depTime || ''} 
                      onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, depTime: e.target.value}})} 
                      className="w-full h-[48px] p-4 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)]" 
                    />
                </div>
              </div>
            ) : activeTab === 'activity' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">日期</label>
                  <input 
                    type="date" 
                    value={editingBooking.date || ''}
                    onChange={(e) => setEditingBooking({ ...editingBooking, date: e.target.value })}
                    className="w-full h-[56px] p-4 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)]"
                  />
                </div>
                <div className="space-y-1">
                    <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">行程時間</label>
                    <input 
                      type="time" 
                      value={editingBooking.details?.time || ''} 
                      onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, time: e.target.value}})} 
                      className="w-full h-[56px] p-4 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)]" 
                    />
                </div>
              </div>
            ) : activeTab === 'hotel' ? (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">CHECK-IN 入住日期</label>
                  <input
                    type="date"
                    value={editingBooking.details?.checkInDate || editingBooking.date || ''}
                    onChange={(e) => setEditingBooking({
                      ...editingBooking,
                      date: e.target.value,
                      details: { ...editingBooking.details, checkInDate: e.target.value },
                    })}
                    className="w-full h-[56px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">CHECK-OUT 退房日期</label>
                  <input
                    type="date"
                    value={editingBooking.details?.checkOutDate || ''}
                    min={editingBooking.details?.checkInDate || editingBooking.date || undefined}
                    onChange={(e) => setEditingBooking({
                      ...editingBooking,
                      details: { ...editingBooking.details, checkOutDate: e.target.value },
                    })}
                    className="w-full h-[56px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-xs"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">日期</label>
                <input
                  type="date"
                  value={editingBooking.date || ''}
                  onChange={(e) => setEditingBooking({ ...editingBooking, date: e.target.value })}
                  className="w-full h-[56px] p-4 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)]"
                />
              </div>
            )}

            {activeTab === 'flight' && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                   <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">出發地</label>
                   <input placeholder="TPE" value={editingBooking.details?.from || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, from: e.target.value.toUpperCase()}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                   <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">目的地</label>
                   <input placeholder="NRT" value={editingBooking.details?.to || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, to: e.target.value.toUpperCase()}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                   <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">起飛</label>
                   <input type="time" value={editingBooking.details?.depTime || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, depTime: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                   <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">抵達</label>
                   <input type="time" value={editingBooking.details?.arrTime || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, arrTime: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                   <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">航班號</label>
                   <input placeholder="JL802" value={editingBooking.details?.flightNo || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, flightNo: e.target.value.toUpperCase()}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                   <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">艙等</label>
                   <input placeholder="經濟" value={editingBooking.details?.cabinClass || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, cabinClass: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="col-span-2 space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">憑證連結 (網址 / PDF)</label>
                  <input placeholder="https://..." value={editingBooking.details?.voucherUrl || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, voucherUrl: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
              </div>
            )}

            {activeTab === 'hotel' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">入住時間</label>
                    <input type="time" value={editingBooking.details?.checkIn || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, checkIn: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">退房時間</label>
                    <input type="time" value={editingBooking.details?.checkOut || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, checkOut: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">飯店地址 (Google Map)</label>
                  <input placeholder="輸入地址..." value={editingBooking.details?.address || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, address: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">憑證連結 (網址)</label>
                  <input placeholder="https://..." value={editingBooking.details?.voucherUrl || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, voucherUrl: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">飯店資訊 / 備註</label>
                  <textarea placeholder="房型、聯絡電話等..." value={editingBooking.details?.info || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, info: e.target.value}})} className="w-full p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm min-h-[80px]" />
                </div>
              </>
            )}

            {activeTab === 'activity' && (
              <>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">集合/活動地點 (Google Map)</label>
                  <input placeholder="輸入集合地點..." value={editingBooking.details?.address || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, address: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">憑證連結 (網址)</label>
                  <input placeholder="https://..." value={editingBooking.details?.voucherUrl || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, voucherUrl: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">行程細節 / 備註</label>
                  <textarea placeholder="詳細行程資訊..." value={editingBooking.details?.info || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, info: e.target.value}})} className="w-full p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm min-h-[80px]" />
                </div>
              </>
            )}

            {activeTab === 'ticket' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">出發站</label>
                    <input placeholder="如：東京" value={editingBooking.details?.from || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, from: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">抵達站</label>
                    <input placeholder="如：京都" value={editingBooking.details?.to || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, to: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">抵達時間</label>
                    <input type="time" value={editingBooking.details?.arrTime || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, arrTime: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">車次 / 座位</label>
                    <input placeholder="如：2車12A" value={editingBooking.details?.seat || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, seat: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">憑證連結 (網址)</label>
                  <input placeholder="https://..." value={editingBooking.details?.voucherUrl || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, voucherUrl: e.target.value}})} className="w-full h-[48px] p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm" />
                </div>
                <div className="space-y-1">
                  <label className="text-[8px] font-bold text-[var(--trip-text)] uppercase pl-1">乘車備註 / 詳細資訊</label>
                  <textarea placeholder="轉乘資訊、乘車提醒等..." value={editingBooking.details?.info || ''} onChange={(e) => setEditingBooking({...editingBooking, details: {...editingBooking.details, info: e.target.value}})} className="w-full p-3 bg-[var(--trip-background)] border-2 border-[var(--trip-primary)] rounded-2xl font-bold text-[var(--trip-text)] text-sm min-h-[80px]" />
                </div>
              </>
            )}

            {(activeTab === 'hotel' || activeTab === 'activity') && (
              <div className="space-y-1.5">
                <label className="text-[9px] font-bold text-[var(--trip-text)] uppercase tracking-widest pl-1">照片上傳</label>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploadingImage}
                  className="w-full h-36 border-2 border-dashed border-[var(--trip-primary)] rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden shadow-inner disabled:opacity-60"
                  style={{ backgroundColor: 'var(--trip-background)' }}
                >
                  {isUploadingImage ? (
                    <>
                      <i className="fa-solid fa-spinner animate-spin text-xl text-[var(--trip-primary)] mb-2"></i>
                      <span className="text-[9px] font-bold text-[var(--trip-primary)]">圖片上傳中...</span>
                    </>
                  ) : editingBooking.details?.image ? (
                    <>
                      <img src={editingBooking.details.image} className="w-full h-full object-cover" alt="照片預覽" />
                      <span className="absolute sr-only">點擊更換照片</span>
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-camera text-xl text-[var(--trip-primary)] mb-1"></i>
                      <span className="text-[9px] font-bold text-[var(--trip-primary)] uppercase tracking-widest">點擊選擇照片</span>
                    </>
                  )}
                </button>
                <input type="file" ref={fileInputRef} onChange={handleImageUpload} accept="image/*" className="hidden" />
                {imageUploadError && (
                  <p className="text-[10px] leading-relaxed font-bold text-[var(--trip-accent)] px-1">{imageUploadError}</p>
                )}
                {editingBooking.details?.image && !isUploadingImage && (
                  <p className="text-[9px] text-[var(--trip-text)]/50 px-1">已選擇照片，儲存預訂後會保留。</p>
                )}
              </div>
            )}

            <NordicButton onClick={handleSave} disabled={isUploadingImage} className="w-full py-4 bg-[var(--trip-primary)] text-white font-bold mt-2 shadow-xl border-none tracking-widest uppercase text-xs">
              儲存預訂資訊
            </NordicButton>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default BookingsView;
