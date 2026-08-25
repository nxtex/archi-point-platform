import { db } from '@/lib/firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  type DocumentData,
  type QueryConstraint,
} from 'firebase/firestore';

// ============================================================================
// Types (doivent correspondre à src/data/types.ts)
// ============================================================================

export interface Employee {
  id?: string;
  firstName: string;
  lastName: string;
  email: string;
  role: 'admin' | 'manager' | 'employee';
  position?: string;
  phone?: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Project {
  id?: string;
  name: string;
  description?: string;
  status: 'active' | 'paused' | 'completed';
  location?: { lat: number; lng: number; address: string };
  managerId?: string;
  teamIds: string[];
  startDate?: number;
  endDate?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Task {
  id?: string;
  projectId: string;
  title: string;
  description?: string;
  assignedTo?: string[];
  status: 'todo' | 'in_progress' | 'done';
  priority: 'low' | 'medium' | 'high';
  dueDate?: number;
  createdAt: number;
  updatedAt: number;
}

export interface Presence {
  id?: string;
  userId: string;
  projectId?: string;
  timestamp: number;
  type: 'clock_in' | 'clock_out' | 'break_start' | 'break_end';
  location?: { lat: number; lng: number; accuracy: number };
  notes?: string;
  createdAt: number;
}

export interface Conge {
  id?: string;
  userId: string;
  type: 'vacation' | 'sick' | 'personal' | 'maternity' | 'paternity';
  startDate: number;
  endDate: number;
  status: 'pending' | 'approved' | 'rejected';
  reason?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Paie {
  id?: string;
  userId: string;
  month: number; // timestamp du 1er du mois
  year: number;
  baseSalary: number;
  bonuses?: number;
  deductions?: number;
  netSalary: number;
  status: 'draft' | 'validated' | 'paid';
  createdAt: number;
  updatedAt: number;
}

export interface Document {
  id?: string;
  title: string;
  type: 'contract' | 'invoice' | 'report' | 'other';
  url: string;
  uploadedBy: string;
  relatedTo?: { type: 'employee' | 'project'; id: string };
  createdAt: number;
}

export interface Notification {
  id?: string;
  userId: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'error' | 'success';
  read: boolean;
  createdAt: number;
}

// ============================================================================
// Helpers gén ériques
// ============================================================================

const createTimestamp = () => Date.now();

async function getCollection<T extends DocumentData>(
  collectionName: string,
  constraints: QueryConstraint[] = []
): Promise<T[]> {
  const colRef = collection(db, collectionName);
  const q = query(colRef, ...constraints);
  const snapshot = await getDocs(q);
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() } as T));
}

async function getDocument<T extends DocumentData>(
  collectionName: string,
  id: string
): Promise<T | null> {
  const docRef = doc(db, collectionName, id);
  const snapshot = await getDoc(docRef);
  return snapshot.exists() ? ({ id: snapshot.id, ...snapshot.data() } as T) : null;
}

async function createDocument<T extends DocumentData>(
  collectionName: string,
  data: Omit<T, 'id' | 'createdAt' | 'updatedAt'>
): Promise<T> {
  const docRef = doc(collection(db, collectionName));
  const newDoc = {
    ...data,
    createdAt: createTimestamp(),
    updatedAt: createTimestamp(),
  };
  await setDoc(docRef, newDoc);
  return { id: docRef.id, ...newDoc } as T;
}

async function updateDocument<T extends DocumentData>(
  collectionName: string,
  id: string,
  data: Partial<Omit<T, 'id' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  const docRef = doc(db, collectionName, id);
  await updateDoc(docRef, {
    ...data,
    updatedAt: createTimestamp(),
  });
}

async function deleteDocument(collectionName: string, id: string): Promise<void> {
  const docRef = doc(db, collectionName, id);
  await deleteDoc(docRef);
}

// ============================================================================
// Services par entité·¶
// ============================================================================

export const employees = {
  getAll: () => getCollection<Employee>('employees', [orderBy('lastName', 'asc')]),
  getById: (id: string) => getDocument<Employee>('employees', id),
  getByEmail: (email: string) =>
    getCollection<Employee>('employees', [where('email', '==', email), limit(1)]),
  create: (data: Omit<Employee, 'id' | 'createdAt' | 'updatedAt'>) =>
    createDocument<Employee>('employees', data),
  update: (id: string, data: Partial<Employee>) =>
    updateDocument<Employee>('employees', id, data),
  delete: (id: string) => deleteDocument('employees', id),
};

export const projects = {
  getAll: () => getCollection<Project>('projects', [orderBy('createdAt', 'desc')]),
  getById: (id: string) => getDocument<Project>('projects', id),
  getByStatus: (status: Project['status']) =>
    getCollection<Project>('projects', [where('status', '==', status)]),
  create: (data: Omit<Project, 'id' | 'createdAt' | 'updatedAt'>) =>
    createDocument<Project>('projects', data),
  update: (id: string, data: Partial<Project>) =>
    updateDocument<Project>('projects', id, data),
  delete: (id: string) => deleteDocument('projects', id),
};

export const tasks = {
  getAll: () => getCollection<Task>('tasks', [orderBy('createdAt', 'desc')]),
  getByProject: (projectId: string) =>
    getCollection<Task>('tasks', [where('projectId', '==', projectId)]),
  getById: (id: string) => getDocument<Task>('tasks', id),
  create: (data: Omit<Task, 'id' | 'createdAt' | 'updatedAt'>) =>
    createDocument<Task>('tasks', data),
  update: (id: string, data: Partial<Task>) =>
    updateDocument<Task>('tasks', id, data),
  delete: (id: string) => deleteDocument('tasks', id),
};

export const presences = {
  getAll: () => getCollection<Presence>('presences', [orderBy('timestamp', 'desc')]),
  getByUser: (userId: string) =>
    getCollection<Presence>('presences', [where('userId', '==', userId), orderBy('timestamp', 'desc')]),
  getById: (id: string) => getDocument<Presence>('presences', id),
  create: (data: Omit<Presence, 'id' | 'createdAt'>) =>
    createDocument<Presence>('presences', data),
  update: (id: string, data: Partial<Presence>) =>
    updateDocument<Presence>('presences', id, data),
  delete: (id: string) => deleteDocument('presences', id),
};

export const conges = {
  getAll: () => getCollection<Conge>('conges', [orderBy('startDate', 'desc')]),
  getByUser: (userId: string) =>
    getCollection<Conge>('conges', [where('userId', '==', userId), orderBy('startDate', 'desc')]),
  getById: (id: string) => getDocument<Conge>('conges', id),
  create: (data: Omit<Conge, 'id' | 'createdAt' | 'updatedAt'>) =>
    createDocument<Conge>('conges', data),
  update: (id: string, data: Partial<Conge>) =>
    updateDocument<Conge>('conges', id, data),
  delete: (id: string) => deleteDocument('conges', id),
};

export const paie = {
  getAll: () => getCollection<Paie>('paie', [orderBy('month', 'desc')]),
  getByUser: (userId: string) =>
    getCollection<Paie>('paie', [where('userId', '==', userId), orderBy('month', 'desc')]),
  getById: (id: string) => getDocument<Paie>('paie', id),
  create: (data: Omit<Paie, 'id' | 'createdAt' | 'updatedAt'>) =>
    createDocument<Paie>('paie', data),
  update: (id: string, data: Partial<Paie>) =>
    updateDocument<Paie>('paie', id, data),
  delete: (id: string) => deleteDocument('paie', id),
};

export const documents = {
  getAll: () => getCollection<Document>('documents', [orderBy('createdAt', 'desc')]),
  getById: (id: string) => getDocument<Document>('documents', id),
  getByType: (type: Document['type']) =>
    getCollection<Document>('documents', [where('type', '==', type)]),
  create: (data: Omit<Document, 'id' | 'createdAt'>) =>
    createDocument<Document>('documents', data),
  update: (id: string, data: Partial<Document>) =>
    updateDocument<Document>('documents', id, data),
  delete: (id: string) => deleteDocument('documents', id),
};

export const notifications = {
  getAll: () => getCollection<Notification>('notifications', [orderBy('createdAt', 'desc')]),
  getByUser: (userId: string) =>
    getCollection<Notification>('notifications', [where('userId', '==', userId), orderBy('createdAt', 'desc')]),
  getById: (id: string) => getDocument<Notification>('notifications', id),
  create: (data: Omit<Notification, 'id' | 'createdAt'>) =>
    createDocument<Notification>('notifications', data),
  update: (id: string, data: Partial<Notification>) =>
    updateDocument<Notification>('notifications', id, data),
  delete: (id: string) => deleteDocument('notifications', id),
};
