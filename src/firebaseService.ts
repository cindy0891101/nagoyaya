import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  collection,
  addDoc,
  deleteDoc,
  onSnapshot,
  updateDoc,
  setDoc,
  getDocs,
  getDoc,
  enableIndexedDbPersistence,
} from 'firebase/firestore';
import {
  getAuth,
  signInAnonymously,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  listAll,
  deleteObject,
} from 'firebase/storage';
import type { Member } from './types';
import { compressImage } from './imageUtils';

const firebaseConfig = {
  apiKey: "AIzaSyC9qgtxnZ6qj0KCP0GLRi_rrnAOqkisEno",
  authDomain: "fi-travel.firebaseapp.com",
  projectId: "fi-travel",
  storageBucket: "fi-travel.firebasestorage.app",
  messagingSenderId: "158292900207",
  appId: "1:158292900207:web:8370af893d06ca2188109a",
  measurementId: "G-48QXT2NBKY"
};

// 預設旅行：保留原本的北歐旅行資料
let currentTripId = 'trip_2025_nordic_master';

// 設定目前使用的旅行
export const setCurrentTripId = (tripId: string) => {
  if (!tripId || !tripId.trim()) {
    throw new Error('Trip ID cannot be empty');
  }

  currentTripId = tripId;
};

// 取得目前使用的旅行 ID
export const getCurrentTripId = () => currentTripId;

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const storage = getStorage(app);

const auth = getAuth(app);

let authReadyPromise: Promise<void> | null = null;

async function ensureAuthReady(): Promise<void> {
  if (auth.currentUser) return;
  if (authReadyPromise) return authReadyPromise;

  authReadyPromise = new Promise<void>((resolve, reject) => {
    let unsubscribe = () => {};
    let signInStarted = false;

    unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (user) {
          unsubscribe();
          authReadyPromise = null;
          resolve();
          return;
        }

        if (!signInStarted) {
          signInStarted = true;
          signInAnonymously(auth).catch((error) => {
            unsubscribe();
            authReadyPromise = null;
            reject(error);
          });
        }
      },
      (error) => {
        unsubscribe();
        authReadyPromise = null;
        reject(error);
      }
    );
  });

  return authReadyPromise;
}
enableIndexedDbPersistence(db).catch((err) => {
  console.warn('IndexedDB persistence failed:', err.code);
});

export async function uploadMemberAvatar(
  memberId: string,
  file: File,
  currentMembers: Member[]
) {
  // 先記錄目前旅行，避免上傳過程中切換旅行造成資料寫錯
  const tripId = currentTripId;

  await ensureAuthReady();

  const safeFile = await compressImage(file);

  console.log('Uploading avatar:', {
    originalSizeMB: (file.size / 1024 / 1024).toFixed(2),
    compressedSizeMB: (safeFile.size / 1024 / 1024).toFixed(2),
    type: safeFile.type,
  });

  const avatarRef = ref(
    storage,
    `trips/${tripId}/avatars/${memberId}_${Date.now()}.jpg`
  );

  await uploadBytes(avatarRef, safeFile);

  const url = await getDownloadURL(avatarRef);

  const updatedMembers = currentMembers.map(m =>
    m.id === memberId ? { ...m, avatar: url } : m
  );

  await updateDoc(
    doc(db, 'trips', tripId),
    { members: updatedMembers }
  );

  return url;
}

type TripFieldListener = {
  field: string;
  callback: (data: any) => void;
};

type TripFieldSubscription = {
  unsubscribe: () => void;
  listeners: Set<TripFieldListener>;
};

// 同一趟旅行的主文件共用一個即時監聽，再分發各欄位資料。
const tripFieldSubscriptions = new Map<string, TripFieldSubscription>();

export const dbService = {
  initAuth: () => ensureAuthReady(),

  subscribeField: (field: string, cb: (data: any) => void) => {
    const tripId = currentTripId;
    const listener: TripFieldListener = { field, callback: cb };
    let cancelled = false;
    let attached = false;

    const attachListener = () => {
      if (cancelled) return;

      let subscription = tripFieldSubscriptions.get(tripId);
      if (!subscription) {
        const listeners = new Set<TripFieldListener>([listener]);
        const unsubscribe = onSnapshot(
          doc(db, 'trips', tripId),
          (snap) => {
            const tripData = snap.exists() ? snap.data() : {};
            listeners.forEach((item) => item.callback(tripData[item.field]));
          },
          (error) => {
            console.error(`讀取旅行 ${tripId} 即時資料失敗：`, error);
          }
        );

        subscription = { unsubscribe, listeners };
        tripFieldSubscriptions.set(tripId, subscription);
      } else {
        subscription.listeners.add(listener);
      }
      attached = true;
    };

    void ensureAuthReady().then(attachListener).catch((error) => {
      console.error(`初始化旅行 ${tripId} 即時資料失敗：`, error);
    });

    return () => {
      cancelled = true;
      if (!attached) return;

      const current = tripFieldSubscriptions.get(tripId);
      if (!current) return;

      current.listeners.delete(listener);
      if (current.listeners.size === 0) {
        current.unsubscribe();
        tripFieldSubscriptions.delete(tripId);
      }
    };
  },

  updateField: async (field: string, value: any) => {
    const tripId = currentTripId;
    await ensureAuthReady();
    const ref = doc(db, 'trips', tripId);

    try {
      await updateDoc(ref, { [field]: value });
    } catch {
      await setDoc(ref, { [field]: value }, { merge: true });
    }
  },
};
// 預訂圖片上傳：先確認匿名登入，再依旅行 ID 分開存放圖片
export const uploadBookingImage = async (
  bookingId: string,
  file: File
): Promise<string> => {
  const tripId = currentTripId;
  await ensureAuthReady();

  const safeFile = await compressImage(file);
  const imageRef = ref(
    storage,
    `bookings/${tripId}/${bookingId}_${Date.now()}.jpg`
  );

  await uploadBytes(imageRef, safeFile);
  return getDownloadURL(imageRef);
};

export const bookingsService = {
  subscribe: (cb: (data: any[]) => void) => {
    const tripId = currentTripId;
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    void ensureAuthReady().then(() => {
      if (cancelled) return;

      const colRef = collection(db, 'trips', tripId, 'bookings');
      unsubscribe = onSnapshot(colRef, (snap) => {
        const list = snap.docs.map(d => ({
          id: d.id,
          ...d.data(),
        }));
        cb(list);
      }, (error) => {
        console.error(`讀取旅行 ${tripId} 預訂資料失敗：`, error);
      });
    }).catch((error) => {
      console.error(`初始化旅行 ${tripId} 預訂資料失敗：`, error);
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  },

  add: async (booking: any) => {
    const tripId = currentTripId;
    await ensureAuthReady();

    const colRef = collection(
      db,
      'trips',
      tripId,
      'bookings'
    );

    await addDoc(colRef, booking);
  },

  update: async (id: string, booking: any) => {
    const tripId = currentTripId;
    await ensureAuthReady();

    const docRef = doc(
      db,
      'trips',
      tripId,
      'bookings',
      id
    );

    await updateDoc(docRef, booking);
  },

  delete: async (id: string) => {
    const tripId = currentTripId;
    await ensureAuthReady();

    const docRef = doc(
      db,
      'trips',
      tripId,
      'bookings',
      id
    );

    await deleteDoc(docRef);
  },
};

// ================================
// 旅行目錄管理
// ================================

export interface TripTheme {
  background: string;
  surface: string;
  primary: string;
  accent: string;
  text: string;
  nav: string;
}

export interface TripSummary {
  id: string;
  name: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
  createdAt?: number;
  theme: TripTheme;
}


const toTripSummary = (id: string, data: Record<string, any>): TripSummary => ({
  id,
  name: data.name || (id === 'trip_2025_nordic_master' ? '北歐之旅' : '未命名旅行'),
  destination: data.destination || '',
  startDate: data.startDate || '',
  endDate: data.endDate || '',
  createdAt: data.createdAt || 0,
  theme: {
    background: data.theme?.background || '#E7DDD3',
    surface: data.theme?.surface || '#D2C2B2',
    primary: data.theme?.primary || '#577C8E',
    accent: data.theme?.accent || '#DC8670',
    text: data.theme?.text || '#2B2C2B',
    nav: data.theme?.nav || '#2B2C2B',
  },
});

// 只讀取指定旅行的基本資料，避免重開 App 時先下載所有旅行文件。
export const getTrip = async (tripId: string): Promise<TripSummary | null> => {
  await ensureAuthReady();
  const snapshot = await getDoc(doc(db, 'trips', tripId));
  return snapshot.exists() ? toTripSummary(snapshot.id, snapshot.data()) : null;
};

// 取得所有旅行
export const getTrips = async (): Promise<TripSummary[]> => {
  await ensureAuthReady();

  const tripsRef = collection(db, 'trips');
  const snapshot = await getDocs(tripsRef);

  return snapshot.docs.map((tripDoc) =>
    toTripSummary(tripDoc.id, tripDoc.data())
  );
};
// 建立新旅行
export const createTrip = async (trip: {
  name: string;
  destination?: string;
  startDate?: string;
  endDate?: string;
}): Promise<string> => {
  await ensureAuthReady();

  const newTripRef = doc(collection(db, 'trips'));

  await setDoc(newTripRef, {
    name: trip.name,
    destination: trip.destination || '',
    startDate: trip.startDate || '',
    endDate: trip.endDate || '',
    createdAt: Date.now(),

    // 每趟旅行預設主題色
    theme: {
      background: '#E7DDD3',
      surface: '#D2C2B2',
      primary: '#577C8E',
      accent: '#DC8670',
      text: '#2B2C2B',
      nav: '#2B2C2B',
    },
  });

  return newTripRef.id;
};
// 修改旅行基本資料（保留原 ID、主題及其他欄位）
export const updateTrip = async (
  tripId: string,
  trip: {
    name: string;
    destination?: string;
    startDate?: string;
    endDate?: string;
  }
): Promise<void> => {
  await ensureAuthReady();

  const tripRef = doc(db, 'trips', tripId);

  await updateDoc(tripRef, {
    name: trip.name,
    destination: trip.destination || '',
    startDate: trip.startDate || '',
    endDate: trip.endDate || '',
  });
};

// 刪除旅行及其已知的子集合、頭像檔案
export const deleteTrip = async (tripId: string): Promise<void> => {
  await ensureAuthReady();

  // 1. 刪除該旅行底下的預訂資料
  const bookingsRef = collection(db, 'trips', tripId, 'bookings');
  const bookingsSnapshot = await getDocs(bookingsRef);

  for (const bookingDoc of bookingsSnapshot.docs) {
    await deleteDoc(bookingDoc.ref);
  }

  // 2. 刪除該旅行底下的成員頭像
  const avatarsRef = ref(storage, `trips/${tripId}/avatars`);
  const avatars = await listAll(avatarsRef);

  for (const avatar of avatars.items) {
    await deleteObject(avatar);
  }

  // 3. 最後刪除旅行主文件
  await deleteDoc(doc(db, 'trips', tripId));
};







