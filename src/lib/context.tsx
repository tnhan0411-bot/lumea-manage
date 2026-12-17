import React, { createContext, useContext, useState, useEffect } from 'react';
import { initializeApp } from 'firebase/app';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, onSnapshot, setDoc, getDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { 
  Room, Tenant, Issue, Invoice, Contract, Expense, User, ElectricityRecord, CleaningSchedule, Task, MaintenanceLog, PaymentMethod,
  MaintenanceDeviceBranch, MAINTENANCE_DEVICES,
  DailyChecklistItem, DailyChecklistState, DailyChecklistGroupId, DailyChecklistGroupMeta,
  WeeklyChecklistSnapshot,
  RoomCleaningTaskCheck, RoomCleaningStepKey, RoomCleaningStepDef, ROOM_CLEANING_STEPS, isRoomCleaningStepDone,
  INITIAL_ROOMS, INITIAL_TENANTS, INITIAL_ISSUES, INITIAL_TASKS, INITIAL_INVOICES, INITIAL_CONTRACTS, INITIAL_EXPENSES, INITIAL_USERS, INITIAL_ELECTRICITY, INITIAL_CLEANING_SCHEDULES, INITIAL_MAINTENANCE_LOGS, INITIAL_DAILY_CHECKLIST,
  calculateRentForMonth,
  toLocalIsoDate, getMondayOfWeek, getSundayOfWeek, shiftWeek
} from './utils';
import { calculateNextCleaningDate } from './scheduleHelper';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
}, firebaseConfig.firestoreDatabaseId);


interface AppState {
  user: User | null;
  role: User['role'] | null;
  actualUserRole: User['role'] | null;
  roleModeOverride: 'landlord' | 'technician' | null;
  managerPin: string;
  switchRoleMode: (targetRole: 'landlord' | 'technician', pin?: string) => { ok: boolean; error?: string };
  updateManagerPin: (newPin: string) => Promise<void>;
  currentTenantId: string | null;
  rooms: Room[];
  tenants: Tenant[];
  issues: Issue[];
  invoices: Invoice[];
  contracts: Contract[];
  expenses: Expense[];
  usersList: User[];
  electricityRecords: ElectricityRecord[];
  cleaningSchedules: CleaningSchedule[];
  tasks: Task[];
  maintenanceLogs: MaintenanceLog[];
  maintenanceDevices: MaintenanceDeviceBranch[];
  uiTitles: Record<string, string>;
  getUiTitle: (key: string, defaultValue: string) => string;
  updateUiTitle: (key: string, title: string) => Promise<void>;
  isLoaded: boolean;
  appName: string;
  setAppName: (name: string) => void;
  customMonths: Record<string, string>;
  updateCustomMonth: (month: string, name: string) => Promise<void>;
  login: (email: string, pass: string) => boolean;
  logout: () => void;
  addUser: (user: User) => void;
  updateUser: (id: string, updates: Partial<User>) => void;
  deleteUser: (id: string) => void;
  addIssue: (issue: Issue) => void;
  updateIssue: (id: string, status: Issue['status']) => void;
  editIssue: (id: string, updates: Partial<Issue>) => void;
  payInvoice: (id: string, paymentMethod?: PaymentMethod, paymentDate?: string) => Promise<void>;
  addInvoice: (invoice: Invoice) => Promise<void>;
  updateRoom: (id: string, updates: Partial<Room>) => Promise<void>;
  addRoom: (room: Room) => Promise<void>;
  deleteRoom: (id: string) => Promise<void>;
  checkoutRoom: (id: string) => void;
  updateTenant: (id: string, updates: Partial<Tenant>) => void;
  addExpense: (expense: Expense) => void;
  updateContract: (id: string, updates: Partial<Contract>) => void;
  addTenant: (tenant: Tenant) => void;
  deleteTenant: (id: string) => void;
  updateExpense: (id: string, updates: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  deleteExpensesBatch: (ids: string[]) => Promise<void>;
  addContract: (contract: Contract) => void;
  deleteContract: (id: string) => void;
  updateInvoice: (id: string, updates: Partial<Invoice>) => Promise<void>;
  deleteInvoice: (id: string) => Promise<void>;
  deleteInvoicesBatch: (ids: string[]) => Promise<void>;
  deleteIssue: (id: string) => void;
  addElectricityRecord: (record: ElectricityRecord) => Promise<void>;
  updateElectricityRecord: (id: string, updates: Partial<ElectricityRecord>) => Promise<void>;
  deleteElectricityRecord: (id: string) => Promise<void>;
  deleteElectricityRecordsBatch: (ids: string[]) => Promise<void>;
  payElectricity: (id: string, paymentMethod?: 'cash' | 'transfer', paymentDate?: string) => Promise<void>;
  addCleaningSchedule: (schedule: CleaningSchedule) => void;
  updateCleaningSchedule: (id: string, updates: Partial<CleaningSchedule>) => void;
  deleteCleaningSchedule: (id: string) => void;
  addTask: (task: Task) => void;
  updateTask: (id: string, updates: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  deleteTasksBatch: (ids: string[]) => Promise<void>;
  addMaintenanceLog: (log: MaintenanceLog) => Promise<void>;
  updateMaintenanceLog: (id: string, updates: Partial<MaintenanceLog>) => Promise<void>;
  deleteMaintenanceLog: (id: string) => Promise<void>;
  deleteMaintenanceLogsBatch: (ids: string[]) => Promise<void>;
  addMaintenanceDevice: (device: MaintenanceDeviceBranch) => Promise<void>;
  updateMaintenanceDevice: (id: string, updates: Partial<MaintenanceDeviceBranch>) => Promise<void>;
  deleteMaintenanceDevice: (id: string) => Promise<void>;
  dailyChecklist: DailyChecklistState;
  getWeekChecklistSnapshot: (weekStart: string) => WeeklyChecklistSnapshot | null;
  createOrCopyWeekSchedule: (
    targetWeekStart: string,
    options: { mode: 'copy_previous' | 'fresh_template'; sourceWeekStart?: string }
  ) => Promise<void>;
  toggleDailyChecklistItem: (id: string, weekStart?: string) => Promise<void>;
  updateDailyChecklistItem: (id: string, updates: Partial<DailyChecklistItem>, weekStart?: string) => Promise<void>;
  addDailyChecklistItem: (item: DailyChecklistItem, weekStart?: string) => Promise<void>;
  deleteDailyChecklistItem: (id: string, weekStart?: string) => Promise<void>;
  deleteDailyChecklistItemsBatch: (ids: string[], weekStart?: string) => Promise<void>;
  updateDailyChecklistMeta: (updates: {
    mainTitle?: string;
    mainSubtitle?: string;
    roomSectionTitle?: string;
    roomSectionSubtitle?: string;
    groupMeta?: Partial<Record<DailyChecklistGroupId, DailyChecklistGroupMeta>>;
    roomSteps?: RoomCleaningStepDef[];
  }) => Promise<void>;
  addRoomCleaningStep: (step: RoomCleaningStepDef) => Promise<void>;
  updateRoomCleaningStep: (key: string, updates: Partial<RoomCleaningStepDef>) => Promise<void>;
  deleteRoomCleaningStep: (key: string) => Promise<void>;
  toggleRoomCleaningStep: (roomId: string, step: RoomCleaningStepKey, weekStart?: string) => Promise<void>;
  completeAllRoomCleaningSteps: (roomId: string, weekStart?: string) => Promise<void>;
  updateRoomCleaningNote: (roomId: string, note: string, hasIssue?: boolean, weekStart?: string) => Promise<void>;
  toggleExtraCleaningRoom: (roomId: string, weekStart?: string) => Promise<void>;
  resetDailyChecklist: (options?: { clearCompletedExtra?: boolean; clearAllExtra?: boolean }, weekStart?: string) => Promise<void>;
  checkMonthlyBilling: () => { pendingRooms: Room[], generateAll: () => void };
}

const AppContext = createContext<AppState | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [isLoaded, setIsLoaded] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [rooms, setRooms] = useState<Room[]>(INITIAL_ROOMS);
  const [tenants, setTenants] = useState<Tenant[]>(INITIAL_TENANTS);
  const [issues, setIssues] = useState<Issue[]>(INITIAL_ISSUES);
  const [invoices, setInvoices] = useState<Invoice[]>(INITIAL_INVOICES);
  const [contracts, setContracts] = useState<Contract[]>(INITIAL_CONTRACTS);
  const [expenses, setExpenses] = useState<Expense[]>(INITIAL_EXPENSES);
  const [usersList, setUsersList] = useState<User[]>(INITIAL_USERS);
  const [electricityRecords, setElectricityRecords] = useState<ElectricityRecord[]>(INITIAL_ELECTRICITY);
  const [cleaningSchedules, setCleaningSchedules] = useState<CleaningSchedule[]>(INITIAL_CLEANING_SCHEDULES);
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [maintenanceLogs, setMaintenanceLogs] = useState<MaintenanceLog[]>(INITIAL_MAINTENANCE_LOGS);
  const [maintenanceDevices, setMaintenanceDevices] = useState<MaintenanceDeviceBranch[]>(MAINTENANCE_DEVICES);
  const [dailyChecklist, setDailyChecklist] = useState<DailyChecklistState>(INITIAL_DAILY_CHECKLIST);
  const [appName, setAppNameState] = useState<string>('Căn Hộ Nam Cầu Trần Thị Lý');
  const [customMonths, setCustomMonths] = useState<Record<string, string>>({});
  const [uiTitles, setUiTitles] = useState<Record<string, string>>({});
  const [managerPin, setManagerPin] = useState<string>('042011');
  const [roleModeOverride, setRoleModeOverride] = useState<'landlord' | 'technician' | null>(() => {
    try {
      const saved = localStorage.getItem('lumea_role_mode_v1');
      return saved === 'landlord' || saved === 'technician' ? saved : null;
    } catch {
      return null;
    }
  });
 
  // Persistence: Load from Firestore on mount
  useEffect(() => {
    // Attempt to restore user from localStorage immediately to prevent flicker
    const savedUser = localStorage.getItem('lumea_user_v2');
    if (savedUser && savedUser !== "null") {
      try {
        const parsed = JSON.parse(savedUser);
        if (parsed && parsed.id) setUser(parsed);
      } catch (e) {
        console.error("Error parsing saved user", e);
      }
    }

    const unsub = onSnapshot(doc(db, 'state', 'global'), (docSnap) => {
      try {
        if (docSnap.exists()) {
          const data = docSnap.data();
          
          // Sanitization function
          const safeStr = (v: any) => (typeof v === 'string' ? v : '');

          if (data.rooms) setRooms(data.rooms);
          if (data.tenants) setTenants(data.tenants);
          if (data.cleaningSchedules) setCleaningSchedules(data.cleaningSchedules);
          if (data.tasks) setTasks(data.tasks);
          if (Array.isArray(data.maintenanceLogs)) {
            setMaintenanceLogs(data.maintenanceLogs);
          } else {
            setMaintenanceLogs(INITIAL_MAINTENANCE_LOGS);
            setDoc(doc(db, 'state', 'global'), { maintenanceLogs: INITIAL_MAINTENANCE_LOGS }, { merge: true }).catch(err => console.error('Error seeding maintenanceLogs:', err));
          }
          if (Array.isArray(data.maintenanceDevices) && data.maintenanceDevices.length > 0) {
            setMaintenanceDevices(data.maintenanceDevices);
          } else {
            setMaintenanceDevices(MAINTENANCE_DEVICES);
          }
          if (data.dailyChecklist && Array.isArray(data.dailyChecklist.items)) {
            setDailyChecklist(data.dailyChecklist);
          } else {
            setDailyChecklist(INITIAL_DAILY_CHECKLIST);
            setDoc(doc(db, 'state', 'global'), { dailyChecklist: INITIAL_DAILY_CHECKLIST }, { merge: true }).catch(err => console.error('Error seeding dailyChecklist:', err));
          }
          if (data.appName) setAppNameState(data.appName);
          if (data.customMonths) setCustomMonths(data.customMonths);
          if (data.uiTitles && typeof data.uiTitles === 'object') setUiTitles(data.uiTitles);
          if (typeof data.managerPin === 'string' && data.managerPin.trim().length >= 4) {
            setManagerPin(data.managerPin.trim());
          }
          if (data.issues) {
            setIssues(data.issues.map((i: any) => ({
              ...i,
              createdAt: safeStr(i.createdAt),
              dueDate: safeStr(i.dueDate)
            })));
          }
          if (data.invoices) {
            setInvoices(data.invoices.map((i: any) => ({
              ...i,
              month: safeStr(i.month),
              issueDate: safeStr(i.issueDate),
              dueDate: safeStr(i.dueDate),
              paymentDate: safeStr(i.paymentDate)
            })));
          }
          if (data.electricityRecords) {
            setElectricityRecords(data.electricityRecords.map((e: any) => ({
              ...e,
              month: safeStr(e.month),
              paymentDate: safeStr(e.paymentDate)
            })));
          }
          if (data.contracts) setContracts(data.contracts);
          if (data.expenses) {
            setExpenses(data.expenses.map((e: any) => ({
              ...e,
              date: safeStr(e.date)
            })));
          }
          if (data.usersList) {
            setUsersList(data.usersList);
          }
        } else {
          // Init remote document first time
          const updatedUsers = INITIAL_USERS.map(u => ({
            ...u,
          }));
          setDoc(doc(db, 'state', 'global'), {
            rooms: INITIAL_ROOMS,
            tenants: INITIAL_TENANTS,
            issues: INITIAL_ISSUES,
            invoices: INITIAL_INVOICES,
            electricityRecords: INITIAL_ELECTRICITY,
            contracts: INITIAL_CONTRACTS,
            expenses: INITIAL_EXPENSES,
            usersList: updatedUsers,
            tasks: INITIAL_TASKS,
            maintenanceLogs: INITIAL_MAINTENANCE_LOGS,
            dailyChecklist: INITIAL_DAILY_CHECKLIST
          });
        }
      } catch (e) {
        console.error("Error loading initial data", e);
      } finally {
        setIsLoaded(true);
      }
    }, (error) => {
      console.error("Snapshot error:", error);
      setIsLoaded(true);
    });

    return () => unsub();
  }, []);

  // Sync current user to local storage
  useEffect(() => {
    if (!isLoaded) return;
    
    if (user) {
      localStorage.setItem('lumea_user_v2', JSON.stringify(user));
      
      // Sync current user if it changed in usersList (only essential fields)
      const latestUser = usersList.find(u => u.id === user.id);
      if (latestUser) {
        const hasChanged = 
          latestUser.name !== user.name || 
          latestUser.email !== user.email || 
          latestUser.role !== user.role ||
          latestUser.password !== user.password;
          
        if (hasChanged) {
          setUser(latestUser);
        }
      }
    } else {
      localStorage.removeItem('lumea_user_v2');
    }
  }, [user, usersList, isLoaded]);
 
  const login = (email: string, pass: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    const foundUser = usersList.find(
      u => (u.email || '').trim().toLowerCase() === normalizedEmail && u.password === pass
    );
    if (foundUser) {
      setUser(foundUser);
      setRoleModeOverride(null);
      localStorage.removeItem('lumea_role_mode_v1');
      return true;
    }
    return false;
  };
 
  const logout = () => {
    setUser(null);
    setRoleModeOverride(null);
    localStorage.removeItem('lumea_user_v2');
    localStorage.removeItem('lumea_role_mode_v1');
  };

  const switchRoleMode = (targetRole: 'landlord' | 'technician', pin?: string): { ok: boolean; error?: string } => {
    if (!user || (user.role !== 'landlord' && user.role !== 'technician')) {
      return { ok: false, error: 'Tài khoản này không hỗ trợ chuyển chế độ.' };
    }
    if (targetRole === 'technician') {
      setRoleModeOverride('technician');
      try {
        localStorage.setItem('lumea_role_mode_v1', 'technician');
      } catch {
        // ignore storage error
      }
      return { ok: true };
    }
    const expectedPin = (managerPin || '042011').trim();
    if ((pin || '').trim() !== expectedPin) {
      return { ok: false, error: 'Mã PIN Quản lý không chính xác.' };
    }
    setRoleModeOverride('landlord');
    try {
      localStorage.setItem('lumea_role_mode_v1', 'landlord');
    } catch {
      // ignore storage error
    }
    return { ok: true };
  };

  const updateManagerPin = async (newPin: string) => {
    const clean = newPin.trim();
    if (clean.length < 4) return;
    setManagerPin(clean);
    await syncToDb('managerPin', clean);
  };

  const addUser = (u: User) => {
    const newItems = [...usersList, u];
    setUsersList(newItems);
    syncToDb('usersList', newItems);
  };
  const updateUser = (id: string, updates: Partial<User>) => {
    const newItems = usersList.map(u => u.id === id ? { ...u, ...updates } : u);
    setUsersList(newItems);
    syncToDb('usersList', newItems);
    if (user?.id === id) {
      setUser({ ...user, ...updates });
    }
  };
  const deleteUser = (id: string) => {
    const newItems = usersList.filter(u => u.id !== id);
    setUsersList(newItems);
    syncToDb('usersList', newItems);
  };

  const setAppName = (name: string) => {
    setAppNameState(name);
    syncToDb('appName', name);
  };

  const updateCustomMonth = async (month: string, name: string) => {
    const updated = { ...customMonths, [month]: name };
    setCustomMonths(updated);
    await syncToDb('customMonths', updated);
  };

  const getUiTitle = (key: string, defaultValue: string) => {
    const v = uiTitles[key];
    return typeof v === 'string' && v.trim() ? v : defaultValue;
  };

  const updateUiTitle = async (key: string, title: string) => {
    const clean = title.trim();
    const updated = { ...uiTitles };
    if (clean) {
      updated[key] = clean;
    } else {
      delete updated[key];
    }
    setUiTitles(updated);
    await syncToDb('uiTitles', updated);
  };

  const syncToDb = async (key: string, data: any) => {
    try {
      // Remove undefined values from objects within arrays to prevent Firestore errors
      const sanitizedData = JSON.parse(JSON.stringify(data, (_, value) => 
        value === undefined ? null : value
      ));
      await setDoc(doc(db, 'state', 'global'), { [key]: sanitizedData }, { merge: true });
    } catch (e) {
      console.error(`Error syncing ${key} to DB:`, e);
      throw e;
    }
  };

  const addIssue = async (issue: Issue) => {
    const newItems = [issue, ...issues];
    setIssues(newItems);
    await syncToDb('issues', newItems);
  };
  const updateIssue = async (id: string, status: Issue['status']) => {
    const newItems = issues.map(i => i.id === id ? { ...i, status } : i);
    setIssues(newItems);
    await syncToDb('issues', newItems);
  };
  const editIssue = async (id: string, updates: Partial<Issue>) => {
    const newItems = issues.map(i => i.id === id ? { ...i, ...updates } : i);
    setIssues(newItems);
    await syncToDb('issues', newItems);
  };
  const deleteIssue = async (id: string) => {
    const newItems = issues.filter(i => i.id !== id);
    setIssues(newItems);
    await syncToDb('issues', newItems);
  };
  const payInvoice = async (id: string, paymentMethod?: PaymentMethod, paymentDate?: string) => {
    const newItems = invoices.map(i => i.id === id ? { 
      ...i, 
      status: 'paid' as const,
      paymentMethod: paymentMethod || 'cash',
      paymentDate: paymentDate || new Date().toISOString().split('T')[0]
    } : i);
    setInvoices(newItems);
    await syncToDb('invoices', newItems);
  };
  const addInvoice = async (invoice: Invoice) => {
    const newItems = [invoice, ...invoices];
    setInvoices(newItems);
    await syncToDb('invoices', newItems);
  };
  const updateInvoice = async (id: string, updates: Partial<Invoice>) => {
    const newItems = invoices.map(i => i.id === id ? { ...i, ...updates } : i);
    setInvoices(newItems);
    await syncToDb('invoices', newItems);
  };
  const deleteInvoice = async (id: string) => {
    const newItems = invoices.filter(i => i.id !== id);
    setInvoices(newItems);
    await syncToDb('invoices', newItems);
  };
  const deleteInvoicesBatch = async (ids: string[]) => {
    const idSet = new Set(ids);
    const newItems = invoices.filter(i => !idSet.has(i.id));
    setInvoices(newItems);
    await syncToDb('invoices', newItems);
  };

  const updateRoom = async (id: string, updates: Partial<Room>) => {
    let wasRecurringSettingAddedOrChanged = false;
    let newRecurringConfig = updates.recurringCleaning;
    const prevRoom = rooms.find(r => r.id === id);

    const newItems = rooms.map(r => {
      if (r.id === id) {
         if (updates.recurringCleaning && JSON.stringify(r.recurringCleaning) !== JSON.stringify(updates.recurringCleaning)) {
            wasRecurringSettingAddedOrChanged = true;
         }
         return { ...r, ...updates };
      }
      return r;
    });

    if (wasRecurringSettingAddedOrChanged && newRecurringConfig && newRecurringConfig.daysOfWeek.length > 0) {
      // Create or update schedule
      const existingPending = cleaningSchedules.find(cs => cs.roomId === id && cs.status !== 'completed');
      if (!existingPending) {
         const nextDate = calculateNextCleaningDate(newRecurringConfig.daysOfWeek, newRecurringConfig.time);
         if (nextDate) {
            const nextSchedule: CleaningSchedule = {
               id: `cs-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
               roomId: id,
               scheduledDate: nextDate.date,
               scheduledTime: nextDate.time,
               status: 'pending',
               createdAt: new Date().toISOString()
            };
            const newSchedules = [nextSchedule, ...cleaningSchedules];
            setCleaningSchedules(newSchedules);
            await syncToDb('cleaningSchedules', newSchedules);
         }
      }
    }

    setRooms(newItems);
    await syncToDb('rooms', newItems);

    // Keep maintenance logs roomNumber synced if room number was renamed
    if (updates.number && prevRoom && updates.number !== prevRoom.number) {
      const hasMatchingLogs = maintenanceLogs.some(
        m => m.roomId === id || m.roomNumber === prevRoom.number
      );
      if (hasMatchingLogs) {
        const updatedLogs = maintenanceLogs.map(m =>
          m.roomId === id || m.roomNumber === prevRoom.number
            ? { ...m, roomId: id, roomNumber: updates.number! }
            : m
        );
        setMaintenanceLogs(updatedLogs);
        await syncToDb('maintenanceLogs', updatedLogs);
      }
    }
  };

  const addRoom = async (room: Room) => {
    const newItems = [...rooms, room];
    setRooms(newItems);
    await syncToDb('rooms', newItems);
  };
  const deleteRoom = async (id: string) => {
    const newItems = rooms.filter(r => r.id !== id);
    setRooms(newItems);
    await syncToDb('rooms', newItems);
  };

  const checkoutRoom = async (id: string) => {
    const newRooms = rooms.map(r => r.id === id ? { 
      ...r, 
      status: 'available' as const, 
      leaseStart: null, 
      leaseEnd: null,
      isExtended: false
    } : r);
    setRooms(newRooms as any);
    await syncToDb('rooms', newRooms);
    
    // Also remove tenant from this room (but keep the tenant record)
    const newTenants = tenants.map(t => t.roomId === id ? { ...t, roomId: "" } : t);
    setTenants(newTenants);
    await syncToDb('tenants', newTenants);
  };

  const updateTenant = async (id: string, updates: Partial<Tenant>) => {
    const currentTenant = tenants.find(t => t.id === id);
    if (currentTenant) {
      if (updates.visaExpiry && updates.visaExpiry !== currentTenant.visaExpiry) {
        updates.visaHandled = false;
      }
      if (updates.secondaryVisaExpiry && updates.secondaryVisaExpiry !== currentTenant.secondaryVisaExpiry) {
        updates.secondaryVisaHandled = false;
      }
    }
    const newItems = tenants.map(t => t.id === id ? { ...t, ...updates } : t);
    setTenants(newItems);
    await syncToDb('tenants', newItems);
  };

  const addTenant = async (tenant: Tenant) => {
    const newItems = [...tenants, tenant];
    setTenants(newItems);
    await syncToDb('tenants', newItems);
  };
  const deleteTenant = async (id: string) => {
    const newItems = tenants.filter(t => t.id !== id);
    setTenants(newItems);
    await syncToDb('tenants', newItems);
  };

  const addExpense = async (expense: Expense) => {
    const newItems = [expense, ...expenses];
    setExpenses(newItems);
    await syncToDb('expenses', newItems);
  };
  const updateExpense = async (id: string, updates: Partial<Expense>) => {
    const newItems = expenses.map(e => e.id === id ? { ...e, ...updates } : e);
    setExpenses(newItems);
    await syncToDb('expenses', newItems);
  };
  const deleteExpense = async (id: string) => {
    const newItems = expenses.filter(e => e.id !== id);
    setExpenses(newItems);
    await syncToDb('expenses', newItems);
  };
  const deleteExpensesBatch = async (ids: string[]) => {
    const idSet = new Set(ids);
    const newItems = expenses.filter(e => !idSet.has(e.id));
    setExpenses(newItems);
    await syncToDb('expenses', newItems);
  };
  
  const addContract = async (contract: Contract) => {
    const newItems = [contract, ...contracts];
    setContracts(newItems);
    await syncToDb('contracts', newItems);
  };
  const updateContract = async (id: string, updates: Partial<Contract>) => {
    const newItems = contracts.map(c => c.id === id ? { ...c, ...updates } : c);
    setContracts(newItems);
    await syncToDb('contracts', newItems);
  };
  const deleteContract = async (id: string) => {
    const newItems = contracts.filter(c => c.id !== id);
    setContracts(newItems);
    await syncToDb('contracts', newItems);
  };

  const checkMonthlyBilling = () => {
    const now = new Date();
    
    // Instead of a single 'currentMonth', we calculate target month per room based on leaseStart

    const getTargetMonthStr = (room: Room) => {
       let cycleDay = 1;
       if (room.leaseStart) {
          const lDate = new Date(room.leaseStart);
          if (!isNaN(lDate.getTime())) {
             cycleDay = lDate.getDate();
          }
       }
       
       let targetDate = new Date(now.getFullYear(), now.getMonth(), 1);
       if (now.getDate() < cycleDay) {
          targetDate.setMonth(targetDate.getMonth() - 1);
       }
       return `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, '0')}`;
    };

    const pendingBillingRooms = rooms.filter(room => {
      if (room.status !== 'occupied') return false;
      const targetMonthStr = getTargetMonthStr(room);
      return !invoices.some(inv => inv.roomId === room.id && inv.month === targetMonthStr);
    });

    const generateAll = () => {
      const newInvoices: Invoice[] = pendingBillingRooms.map(room => {
        const tenant = tenants.find(t => t.roomId === room.id);
        const targetMonthStr = getTargetMonthStr(room);
        let calculatedRent = calculateRentForMonth(room.price, room.leaseStart, room.leaseEnd, targetMonthStr);

        let cycleDay = 1;
        if (room.leaseStart) {
           const lDate = new Date(room.leaseStart);
           if (!isNaN(lDate.getTime())) cycleDay = lDate.getDate();
        }

        const [y, m] = targetMonthStr.split('-');
        let due = new Date(parseInt(y), parseInt(m) - 1, cycleDay);
        due.setDate(due.getDate() + 5); // 5 days after cycle date

        return {
          id: `inv-${room.id}-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
          roomId: room.id,
          tenantId: tenant?.id || 'unknown',
          month: targetMonthStr,
          rent: calculatedRent,
          water: 0,
          other: 0,
          total: calculatedRent,
          status: 'pending',
          dueDate: due.toISOString().split('T')[0],
          issueDate: now.toISOString().split('T')[0]
        };
      });
      const newItems = [...newInvoices, ...invoices];
      setInvoices(newItems);
      syncToDb('invoices', newItems);
    };

    return { pendingRooms: pendingBillingRooms, generateAll };
  };

  const addElectricityRecord = async (record: ElectricityRecord) => {
    const newItems = [record, ...electricityRecords];
    setElectricityRecords(newItems);
    await syncToDb('electricityRecords', newItems);
  };
  const updateElectricityRecord = async (id: string, updates: Partial<ElectricityRecord>) => {
    const newItems = electricityRecords.map(e => e.id === id ? { ...e, ...updates } : e);
    setElectricityRecords(newItems);
    await syncToDb('electricityRecords', newItems);
  };
  const deleteElectricityRecord = async (id: string) => {
    const newItems = electricityRecords.filter(e => e.id !== id);
    setElectricityRecords(newItems);
    await syncToDb('electricityRecords', newItems);
  };
  const deleteElectricityRecordsBatch = async (ids: string[]) => {
    const idSet = new Set(ids);
    const newItems = electricityRecords.filter(e => !idSet.has(e.id));
    setElectricityRecords(newItems);
    await syncToDb('electricityRecords', newItems);
  };
  const payElectricity = async (id: string, paymentMethod?: 'cash' | 'transfer', paymentDate?: string) => {
    const newItems = electricityRecords.map(e => e.id === id ? { 
      ...e, 
      status: 'paid' as const,
      paymentMethod: paymentMethod || 'cash',
      paymentDate: paymentDate || new Date().toISOString().split('T')[0]
    } : e);
    setElectricityRecords(newItems);
    await syncToDb('electricityRecords', newItems);
  };

  const addCleaningSchedule = async (schedule: CleaningSchedule) => {
    const newItems = [schedule, ...cleaningSchedules];
    setCleaningSchedules(newItems);
    await syncToDb('cleaningSchedules', newItems);
  };

  const updateCleaningSchedule = async (id: string, updates: Partial<CleaningSchedule>) => {
    let newItems = cleaningSchedules.map(c => c.id === id ? { ...c, ...updates } : c);
    
    // Auto scheduling next clean if completed
    if (updates.status === 'completed') {
       const completedSchedule = cleaningSchedules.find(c => c.id === id);
       if (completedSchedule) {
          const room = rooms.find(r => r.id === completedSchedule.roomId);
          if (room && room.recurringCleaning && room.recurringCleaning.daysOfWeek.length > 0) {
             const nextDate = calculateNextCleaningDate(room.recurringCleaning.daysOfWeek, room.recurringCleaning.time, completedSchedule.scheduledDate);
             if (nextDate) {
                const nextSchedule: CleaningSchedule = {
                   id: `cs-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
                   roomId: room.id,
                   scheduledDate: nextDate.date,
                   scheduledTime: nextDate.time,
                   status: 'pending',
                   createdAt: new Date().toISOString()
                };
                newItems = [nextSchedule, ...newItems];
             }
          }
       }
    }

    setCleaningSchedules(newItems);
    await syncToDb('cleaningSchedules', newItems);
  };

  const deleteCleaningSchedule = async (id: string) => {
    const newItems = cleaningSchedules.filter(c => c.id !== id);
    setCleaningSchedules(newItems);
    await syncToDb('cleaningSchedules', newItems);
  };

  const addTask = async (task: Task) => {
    const newItems = [task, ...tasks];
    setTasks(newItems);
    await syncToDb('tasks', newItems);
  };

  const updateTask = async (id: string, updates: Partial<Task>) => {
    const newItems = tasks.map(t => {
      if (t.id === id) {
        const merged = { ...t, ...updates };
        // auto-detect if all items are checked and status was not updated explicitly
        if (merged.items.length > 0 && merged.items.every(item => item.isCompleted)) {
           if (merged.status !== 'completed') {
               merged.status = 'completed';
           }
        } else if (merged.items.length > 0 && merged.items.some(item => item.isCompleted)) {
           if (merged.status !== 'in-progress') {
              merged.status = 'in-progress';
           }
        } else if (merged.items.length > 0) {
           merged.status = 'pending';
        }
        return merged;
      }
      return t;
    });
    
    setTasks(newItems);
    await syncToDb('tasks', newItems);
  };

  const deleteTask = async (id: string) => {
    const newItems = tasks.filter(t => t.id !== id);
    setTasks(newItems);
    await syncToDb('tasks', newItems);
  };

  const deleteTasksBatch = async (ids: string[]) => {
    const idSet = new Set(ids);
    const newItems = tasks.filter(t => !idSet.has(t.id));
    setTasks(newItems);
    await syncToDb('tasks', newItems);
  };

  const addMaintenanceLog = async (log: MaintenanceLog) => {
    const newItems = [log, ...maintenanceLogs];
    setMaintenanceLogs(newItems);
    await syncToDb('maintenanceLogs', newItems);
  };

  const updateMaintenanceLog = async (id: string, updates: Partial<MaintenanceLog>) => {
    const newItems = maintenanceLogs.map(m =>
      m.id === id ? { ...m, ...updates, updatedAt: new Date().toISOString() } : m
    );
    setMaintenanceLogs(newItems);
    await syncToDb('maintenanceLogs', newItems);
  };

  const deleteMaintenanceLog = async (id: string) => {
    const newItems = maintenanceLogs.filter(m => m.id !== id);
    setMaintenanceLogs(newItems);
    await syncToDb('maintenanceLogs', newItems);
  };

  const deleteMaintenanceLogsBatch = async (ids: string[]) => {
    const idSet = new Set(ids);
    const newItems = maintenanceLogs.filter(m => !idSet.has(m.id));
    setMaintenanceLogs(newItems);
    await syncToDb('maintenanceLogs', newItems);
  };

  const addMaintenanceDevice = async (device: MaintenanceDeviceBranch) => {
    const newDevices = [...maintenanceDevices, device];
    setMaintenanceDevices(newDevices);
    await syncToDb('maintenanceDevices', newDevices);
  };

  const updateMaintenanceDevice = async (id: string, updates: Partial<MaintenanceDeviceBranch>) => {
    const newDevices = maintenanceDevices.map(d => (d.id === id ? { ...d, ...updates } : d));
    setMaintenanceDevices(newDevices);
    await syncToDb('maintenanceDevices', newDevices);
  };

  const deleteMaintenanceDevice = async (id: string) => {
    const newDevices = maintenanceDevices.filter(d => d.id !== id);
    setMaintenanceDevices(newDevices);
    await syncToDb('maintenanceDevices', newDevices);
  };

  const currentWeekKey = getMondayOfWeek();

  const buildSnapshotFromLegacy = (weekStart: string, state: DailyChecklistState): WeeklyChecklistSnapshot => ({
    weekStartDate: weekStart,
    weekEndDate: getSundayOfWeek(weekStart),
    createdAt: state.lastResetAt || new Date().toISOString(),
    items: (state.items && state.items.length > 0 ? state.items : INITIAL_DAILY_CHECKLIST.items).map(it => ({ ...it })),
    roomCleaningChecks: { ...(state.roomCleaningChecks || {}) },
    extraCleaningRoomIds: [...(state.extraCleaningRoomIds || [])],
  });

  const getWeekChecklistSnapshot = (weekStart: string): WeeklyChecklistSnapshot | null => {
    const existing = dailyChecklist.weeklyChecklists?.[weekStart];
    if (existing) return existing;
    if (weekStart === currentWeekKey) {
      return buildSnapshotFromLegacy(weekStart, dailyChecklist);
    }
    return null;
  };

  const mutateWeekChecklist = async (
    weekStart: string | undefined,
    mutator: (snap: WeeklyChecklistSnapshot) => WeeklyChecklistSnapshot
  ) => {
    const targetWeek = weekStart || currentWeekKey;
    const baseSnap =
      getWeekChecklistSnapshot(targetWeek) ||
      {
        weekStartDate: targetWeek,
        weekEndDate: getSundayOfWeek(targetWeek),
        createdAt: new Date().toISOString(),
        items: INITIAL_DAILY_CHECKLIST.items
          .filter(it => it.groupId !== 'extra_today')
          .map(it => ({ ...it, isCompleted: false, completedAt: undefined, completedBy: undefined, note: undefined, hasIssue: false })),
        roomCleaningChecks: {},
        extraCleaningRoomIds: [],
      };
    const updatedSnap = mutator(baseSnap);
    const nextWeekly = {
      ...(dailyChecklist.weeklyChecklists || {}),
      [targetWeek]: updatedSnap,
    };
    const isEditingCurrentWeek = targetWeek === currentWeekKey;
    const nextState: DailyChecklistState = {
      ...dailyChecklist,
      ...(isEditingCurrentWeek
        ? {
            items: updatedSnap.items,
            roomCleaningChecks: updatedSnap.roomCleaningChecks,
            extraCleaningRoomIds: updatedSnap.extraCleaningRoomIds,
          }
        : {}),
      weeklyChecklists: nextWeekly,
    };
    setDailyChecklist(nextState);
    await syncToDb('dailyChecklist', nextState);
  };

  const createOrCopyWeekSchedule = async (
    targetWeekStart: string,
    options: { mode: 'copy_previous' | 'fresh_template'; sourceWeekStart?: string }
  ) => {
    const nowIso = new Date().toISOString();
    let nextSnap: WeeklyChecklistSnapshot;

    if (options.mode === 'copy_previous') {
      const prevWeek = options.sourceWeekStart || shiftWeek(targetWeekStart, -1);
      const sourceSnap =
        getWeekChecklistSnapshot(prevWeek) ||
        buildSnapshotFromLegacy(prevWeek, dailyChecklist);

      const clonedItems: DailyChecklistItem[] = sourceSnap.items.map(it => ({
        ...it,
        id: it.id.startsWith('dc-') && !it.id.includes('-copy-')
          ? it.id
          : `dc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        isCompleted: false,
        completedAt: undefined,
        completedBy: undefined,
        hasIssue: false,
        note: it.groupId === 'extra_today' ? it.note : undefined,
        appliedRooms: it.groupId === 'cleaning_devices' ? [] : it.appliedRooms,
      }));

      nextSnap = {
        weekStartDate: targetWeekStart,
        weekEndDate: getSundayOfWeek(targetWeekStart),
        createdAt: nowIso,
        copiedFromWeek: prevWeek,
        items: clonedItems,
        roomCleaningChecks: {},
        extraCleaningRoomIds: [...(sourceSnap.extraCleaningRoomIds || [])],
      };
    } else {
      const templateItems: DailyChecklistItem[] = INITIAL_DAILY_CHECKLIST.items
        .filter(it => it.groupId !== 'extra_today')
        .map(it => ({
          ...it,
          isCompleted: false,
          completedAt: undefined,
          completedBy: undefined,
          hasIssue: false,
          note: undefined,
          appliedRooms: [],
        }));
      nextSnap = {
        weekStartDate: targetWeekStart,
        weekEndDate: getSundayOfWeek(targetWeekStart),
        createdAt: nowIso,
        items: templateItems,
        roomCleaningChecks: {},
        extraCleaningRoomIds: [],
      };
    }

    const nextWeekly = {
      ...(dailyChecklist.weeklyChecklists || {}),
      [targetWeekStart]: nextSnap,
    };
    const isEditingCurrentWeek = targetWeekStart === currentWeekKey;
    const nextState: DailyChecklistState = {
      ...dailyChecklist,
      ...(isEditingCurrentWeek
        ? {
            items: nextSnap.items,
            roomCleaningChecks: nextSnap.roomCleaningChecks,
            extraCleaningRoomIds: nextSnap.extraCleaningRoomIds,
          }
        : {}),
      weeklyChecklists: nextWeekly,
    };
    setDailyChecklist(nextState);
    await syncToDb('dailyChecklist', nextState);
  };

  const toggleDailyChecklistItem = async (id: string, weekStart?: string) => {
    const nowIso = new Date().toISOString();
    const todayStr = toLocalIsoDate();
    await mutateWeekChecklist(weekStart, snap => ({
      ...snap,
      items: snap.items.map(item => {
        if (item.id !== id) return item;
        const nextDone = !item.isCompleted;
        return {
          ...item,
          isCompleted: nextDone,
          completedAt: nextDone ? nowIso : undefined,
          completedBy: nextDone ? user?.name || 'Kỹ thuật viên' : undefined,
          lastCompletedDate:
            nextDone && (item.recurrence === 'weekly' || item.recurrence === 'biweekly')
              ? todayStr
              : item.lastCompletedDate,
        };
      }),
    }));
  };

  const updateDailyChecklistItem = async (id: string, updates: Partial<DailyChecklistItem>, weekStart?: string) => {
    await mutateWeekChecklist(weekStart, snap => ({
      ...snap,
      items: snap.items.map(item => (item.id === id ? { ...item, ...updates } : item)),
    }));
  };

  const addDailyChecklistItem = async (item: DailyChecklistItem, weekStart?: string) => {
    await mutateWeekChecklist(weekStart, snap => ({
      ...snap,
      items: [...snap.items, item],
    }));
  };

  const deleteDailyChecklistItem = async (id: string, weekStart?: string) => {
    await mutateWeekChecklist(weekStart, snap => ({
      ...snap,
      items: snap.items.filter(item => item.id !== id),
    }));
  };

  const deleteDailyChecklistItemsBatch = async (ids: string[], weekStart?: string) => {
    const idSet = new Set(ids);
    await mutateWeekChecklist(weekStart, snap => ({
      ...snap,
      items: snap.items.filter(item => !idSet.has(item.id)),
    }));
  };

  const updateDailyChecklistMeta = async (updates: {
    mainTitle?: string;
    mainSubtitle?: string;
    roomSectionTitle?: string;
    roomSectionSubtitle?: string;
    groupMeta?: Partial<Record<DailyChecklistGroupId, DailyChecklistGroupMeta>>;
    roomSteps?: RoomCleaningStepDef[];
  }) => {
    const nextState: DailyChecklistState = {
      ...dailyChecklist,
      ...updates,
      groupMeta: updates.groupMeta
        ? { ...(dailyChecklist.groupMeta || {}), ...updates.groupMeta }
        : dailyChecklist.groupMeta,
    };
    setDailyChecklist(nextState);
    await syncToDb('dailyChecklist', nextState);
  };

  const activeRoomSteps: RoomCleaningStepDef[] =
    dailyChecklist.roomSteps && dailyChecklist.roomSteps.length > 0
      ? dailyChecklist.roomSteps
      : ROOM_CLEANING_STEPS;

  const addRoomCleaningStep = async (step: RoomCleaningStepDef) => {
    const nextSteps = [...activeRoomSteps, step];
    await updateDailyChecklistMeta({ roomSteps: nextSteps });
  };

  const updateRoomCleaningStep = async (key: string, updates: Partial<RoomCleaningStepDef>) => {
    const nextSteps = activeRoomSteps.map(s => (s.key === key ? { ...s, ...updates } : s));
    await updateDailyChecklistMeta({ roomSteps: nextSteps });
  };

  const deleteRoomCleaningStep = async (key: string) => {
    const nextSteps = activeRoomSteps.filter(s => s.key !== key);
    await updateDailyChecklistMeta({ roomSteps: nextSteps });
  };

  const resetDailyChecklist = async (
    options?: { clearCompletedExtra?: boolean; clearAllExtra?: boolean },
    weekStart?: string
  ) => {
    const targetWeek = weekStart || currentWeekKey;
    const nowIso = new Date().toISOString();
    const todayStr = toLocalIsoDate();
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();

    const baseSnap = getWeekChecklistSnapshot(targetWeek) || buildSnapshotFromLegacy(targetWeek, dailyChecklist);
    const nextItems = baseSnap.items
      .filter(item => {
        if (item.groupId !== 'extra_today') return true;
        if (options?.clearAllExtra) return false;
        if (options?.clearCompletedExtra && item.isCompleted) return false;
        return true;
      })
      .map(item => {
        if (item.groupId === 'extra_today') {
          return item;
        }
        if (item.recurrence === 'weekly' || item.recurrence === 'biweekly') {
          const cycleDays = item.recurrence === 'weekly' ? 7 : 14;
          let stillWithinCycle = false;
          if (item.lastCompletedDate) {
            const lastMs = new Date(`${item.lastCompletedDate}T00:00:00`).getTime();
            const diffDays = Math.floor((todayMs - lastMs) / (1000 * 60 * 60 * 24));
            stillWithinCycle = diffDays >= 0 && diffDays < cycleDays;
          }
          return {
            ...item,
            isCompleted: stillWithinCycle ? item.isCompleted : false,
            completedAt: stillWithinCycle ? item.completedAt : undefined,
            completedBy: stillWithinCycle ? item.completedBy : undefined,
          };
        }
        return {
          ...item,
          isCompleted: false,
          completedAt: undefined,
          completedBy: undefined,
          appliedRooms: item.groupId === 'cleaning_devices' ? [] : item.appliedRooms,
          hasIssue: false,
          note: '',
        };
      });

    const updatedSnap: WeeklyChecklistSnapshot = {
      ...baseSnap,
      items: nextItems,
      roomCleaningChecks: {},
      extraCleaningRoomIds: [],
    };
    const nextWeekly = {
      ...(dailyChecklist.weeklyChecklists || {}),
      [targetWeek]: updatedSnap,
    };
    const isEditingCurrentWeek = targetWeek === currentWeekKey;
    const nextState: DailyChecklistState = {
      ...dailyChecklist,
      activeDate: todayStr,
      lastResetAt: nowIso,
      ...(isEditingCurrentWeek
        ? {
            items: updatedSnap.items,
            roomCleaningChecks: updatedSnap.roomCleaningChecks,
            extraCleaningRoomIds: updatedSnap.extraCleaningRoomIds,
          }
        : {}),
      weeklyChecklists: nextWeekly,
    };
    setDailyChecklist(nextState);
    await syncToDb('dailyChecklist', nextState);
  };

  const toggleRoomCleaningStep = async (
    roomId: string,
    step: RoomCleaningStepKey,
    weekStart?: string
  ) => {
    const nowIso = new Date().toISOString();
    await mutateWeekChecklist(weekStart, snap => {
      const checks = snap.roomCleaningChecks || {};
      const prev: RoomCleaningTaskCheck = {
        acFilter: false,
        bathroomDrain: false,
        ceilingFan: false,
        kitchenStove: false,
        kitchenFridge: false,
        kitchenMicrowave: false,
        kitchenHood: false,
        kitchenOther: false,
        ...(checks[roomId] || {}),
      };
      const currentlyDone = isRoomCleaningStepDone(prev, step);
      const nextDone = !currentlyDone;
      const isBuiltIn = ['acFilter', 'bathroomDrain', 'ceilingFan', 'kitchenStove', 'kitchenFridge', 'kitchenMicrowave', 'kitchenHood', 'kitchenOther'].includes(step);
      const updated: RoomCleaningTaskCheck = {
        ...prev,
        ...(isBuiltIn
          ? { [step]: nextDone }
          : { customSteps: { ...(prev.customSteps || {}), [step]: nextDone } }),
      };
      const allDone = activeRoomSteps.length > 0 && activeRoomSteps.every(s => isRoomCleaningStepDone(updated, s.key));
      updated.completedAt = allDone ? nowIso : undefined;
      updated.completedBy = allDone ? user?.name || 'Kỹ thuật viên' : undefined;
      return {
        ...snap,
        roomCleaningChecks: {
          ...checks,
          [roomId]: updated,
        },
      };
    });
  };

  const completeAllRoomCleaningSteps = async (roomId: string, weekStart?: string) => {
    const nowIso = new Date().toISOString();
    await mutateWeekChecklist(weekStart, snap => {
      const checks = snap.roomCleaningChecks || {};
      const prev = checks[roomId];
      const currentlyAllDone =
        activeRoomSteps.length > 0 && activeRoomSteps.every(s => isRoomCleaningStepDone(prev, s.key));
      const nextDone = !currentlyAllDone;
      const nextCustomSteps = { ...(prev?.customSteps || {}) };
      activeRoomSteps.forEach(s => {
        const isBuiltIn = ['acFilter', 'bathroomDrain', 'ceilingFan', 'kitchenStove', 'kitchenFridge', 'kitchenMicrowave', 'kitchenHood', 'kitchenOther'].includes(s.key);
        if (!isBuiltIn) {
          nextCustomSteps[s.key] = nextDone;
        }
      });
      const updated: RoomCleaningTaskCheck = {
        ...prev,
        acFilter: nextDone,
        bathroomDrain: nextDone,
        ceilingFan: nextDone,
        kitchenStove: nextDone,
        kitchenFridge: nextDone,
        kitchenMicrowave: nextDone,
        kitchenHood: nextDone,
        kitchenOther: nextDone,
        customSteps: nextCustomSteps,
        completedAt: nextDone ? nowIso : undefined,
        completedBy: nextDone ? user?.name || 'Kỹ thuật viên' : undefined,
      };
      return {
        ...snap,
        roomCleaningChecks: {
          ...checks,
          [roomId]: updated,
        },
      };
    });
  };

  const updateRoomCleaningNote = async (roomId: string, note: string, hasIssue?: boolean, weekStart?: string) => {
    await mutateWeekChecklist(weekStart, snap => {
      const checks = snap.roomCleaningChecks || {};
      const prev: RoomCleaningTaskCheck = {
        acFilter: false,
        bathroomDrain: false,
        ceilingFan: false,
        kitchenStove: false,
        kitchenFridge: false,
        kitchenMicrowave: false,
        kitchenHood: false,
        kitchenOther: false,
        ...(checks[roomId] || {}),
      };
      return {
        ...snap,
        roomCleaningChecks: {
          ...checks,
          [roomId]: {
            ...prev,
            note: note.trim() || undefined,
            hasIssue: hasIssue !== undefined ? hasIssue : prev.hasIssue,
          },
        },
      };
    });
  };

  const toggleExtraCleaningRoom = async (roomId: string, weekStart?: string) => {
    await mutateWeekChecklist(weekStart, snap => {
      const current = snap.extraCleaningRoomIds || [];
      const exists = current.includes(roomId);
      const next = exists ? current.filter(id => id !== roomId) : [...current, roomId];
      return {
        ...snap,
        extraCleaningRoomIds: next,
      };
    });
  };

  const actualUserRole = user?.role || null;
  const role: User['role'] | null =
    actualUserRole === 'landlord' || actualUserRole === 'technician'
      ? roleModeOverride || actualUserRole
      : actualUserRole;

  useEffect(() => {
    // Initial check for monthly billing
    if (isLoaded && role === 'landlord') {
      const { pendingRooms } = checkMonthlyBilling();
      if (pendingRooms.length > 0) {
        // We could auto-show a notification or just rely on the dashboard
        console.log(`There are ${pendingRooms.length} rooms pending billing for this month.`);
      }
    }
  }, [isLoaded, role, rooms.length, invoices.length]);

  return (
    <AppContext.Provider value={{
      user,
      role,
      actualUserRole,
      roleModeOverride,
      managerPin,
      switchRoleMode,
      updateManagerPin,
      currentTenantId: role === 'tenant' ? 't1' : null,
      rooms,
      tenants,
      issues,
      invoices,
      contracts,
      expenses,
      usersList,
      electricityRecords,
      cleaningSchedules,
      isLoaded,
      appName,
      setAppName,
      customMonths,
      updateCustomMonth,
      uiTitles,
      getUiTitle,
      updateUiTitle,
      login,
      logout,
      addUser,
      updateUser,
      deleteUser,
      addIssue,
      updateIssue,
      editIssue,
      deleteIssue,
      payInvoice,
      addInvoice,
      updateRoom,
      addRoom,
      deleteRoom,
      checkoutRoom,
      updateTenant,
      addTenant,
      deleteTenant,
      addExpense,
      updateExpense,
      deleteExpense,
      deleteExpensesBatch,
      addContract,
      updateContract,
      deleteContract,
      updateInvoice,
      deleteInvoice,
      deleteInvoicesBatch,
      addElectricityRecord,
      updateElectricityRecord,
      deleteElectricityRecord,
      deleteElectricityRecordsBatch,
      payElectricity,
      addCleaningSchedule,
      updateCleaningSchedule,
      deleteCleaningSchedule,
      tasks,
      addTask,
      updateTask,
      deleteTask,
      deleteTasksBatch,
      maintenanceLogs,
      addMaintenanceLog,
      updateMaintenanceLog,
      deleteMaintenanceLog,
      deleteMaintenanceLogsBatch,
      maintenanceDevices,
      addMaintenanceDevice,
      updateMaintenanceDevice,
      deleteMaintenanceDevice,
      dailyChecklist,
      getWeekChecklistSnapshot,
      createOrCopyWeekSchedule,
      toggleDailyChecklistItem,
      updateDailyChecklistItem,
      addDailyChecklistItem,
      deleteDailyChecklistItem,
      deleteDailyChecklistItemsBatch,
      updateDailyChecklistMeta,
      addRoomCleaningStep,
      updateRoomCleaningStep,
      deleteRoomCleaningStep,
      toggleRoomCleaningStep,
      completeAllRoomCleaningSteps,
      updateRoomCleaningNote,
      toggleExtraCleaningRoom,
      resetDailyChecklist,
      checkMonthlyBilling,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
}
