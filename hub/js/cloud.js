// TMD Training Hub — Firebase data layer.
// Exposes window.TMDCloud for the page script in index.html. On localhost it talks to the
// Firebase emulators (see tests/README.md); everywhere else it uses the live project.

import { app as liveApp } from '../firebase-init.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-app.js';
import {
  getAuth, connectAuthEmulator, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification,
  updateProfile, signOut
} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager, connectFirestoreEmulator,
  doc, collection, collectionGroup, query, where, orderBy, limit, onSnapshot, getDoc, getDocs,
  setDoc, updateDoc, deleteDoc, addDoc, writeBatch, serverTimestamp, increment, Timestamp, arrayUnion
} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-firestore.js';
import {
  getFunctions, connectFunctionsEmulator, httpsCallable
} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-functions.js';
import {
  getStorage, connectStorageEmulator, ref, uploadBytesResumable, getDownloadURL
} from 'https://www.gstatic.com/firebasejs/13.1.0/firebase-storage.js';

const REGION = 'australia-southeast1';
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);

// Local testing runs against the emulators under a demo- project id, which can never reach the live project
const LOCAL_PROJECT = 'demo-tmd-training';
const app = isLocal
  ? initializeApp({ apiKey: 'demo-key', projectId: LOCAL_PROJECT, storageBucket: `${LOCAL_PROJECT}.appspot.com` }, 'local-emulators')
  : liveApp;

const auth = getAuth(app);
const db = isLocal
  ? initializeFirestore(app, {})
  : initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
const functions = getFunctions(app, REGION);
const storage = getStorage(app);

if (isLocal) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  connectStorageEmulator(storage, '127.0.0.1', 9199);
}

// Marker the page uses for "set this to the server's time"
const NOW = Symbol('now');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const AUTH_MESSAGES = {
  'auth/invalid-credential': 'That email or password is not right.',
  'auth/invalid-login-credentials': 'That email or password is not right.',
  'auth/wrong-password': 'That email or password is not right.',
  'auth/user-not-found': 'That email or password is not right.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/email-already-in-use': 'An account with that email already exists. Sign in instead.',
  'auth/weak-password': 'Use a password of at least 8 characters.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes and try again.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
  'auth/user-disabled': 'This account has been disabled. Contact your trainer.'
};

function friendlyError(err) {
  const code = err && err.code ? String(err.code) : '';
  if (AUTH_MESSAGES[code]) return new Error(AUTH_MESSAGES[code]);
  if (code.startsWith('functions/')) {
    if (code === 'functions/unavailable' || code === 'functions/internal') {
      return new Error('The server could not be reached. Check your connection and try again.');
    }
    return new Error(err.message || 'Something went wrong. Try again.');
  }
  if (code === 'permission-denied') return new Error('You do not have permission to do that.');
  if (code === 'unavailable') return new Error('You are offline. Your changes will save when you reconnect.');
  return new Error((err && err.message) || 'Something went wrong. Try again.');
}

// Firestore Timestamps -> ISO strings, so the page keeps working with plain values
function toPlain(value) {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(toPlain);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = toPlain(v);
    return out;
  }
  return value;
}

// Swaps the NOW marker for the server's time at any depth (e.g. inside a review's assignment map)
function prepareWrite(value) {
  if (value === NOW) return serverTimestamp();
  if (Array.isArray(value)) return value.map(prepareWrite);
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = prepareWrite(v);
    return out;
  }
  return value;
}

function callable(name) {
  const fn = httpsCallable(functions, name);
  return async (data) => {
    try {
      return (await fn(data)).data;
    } catch (err) {
      throw friendlyError(err);
    }
  };
}

const fns = {
  syncRole: callable('syncRole'),
  joinCohort: callable('joinCohort'),
  adminListAccounts: callable('adminListAccounts'),
  adminUpdateAccount: callable('adminUpdateAccount'),
  adminSetTrainer: callable('adminSetTrainer'),
  startDailyQuiz: callable('startDailyQuiz'),
  submitDailyQuiz: callable('submitDailyQuiz'),
  submitAssignment: callable('submitAssignment'),
  submitFinalExam: callable('submitFinalExam'),
  checkIn: callable('checkIn')
};

async function guard(promise) {
  try {
    return await promise;
  } catch (err) {
    throw friendlyError(err);
  }
}

// ---------------------------------------------------------------------------
// Sign-in state
// ---------------------------------------------------------------------------
const authListeners = new Set();
let authState = null; // { user, uid, email, name, emailVerified, role, trainerNeedsVerification, error }

async function resolveAuthState(user) {
  if (!user) return { user: null, role: null };
  const base = { user, uid: user.uid, email: user.email, name: user.displayName || '', emailVerified: user.emailVerified };
  try {
    const res = await fns.syncRole();
    const token = await user.getIdTokenResult(res.changed);
    return { ...base, role: token.claims.role || null, trainerNeedsVerification: !!res.trainerNeedsVerification };
  } catch (err) {
    return { ...base, role: null, error: err.message };
  }
}

// Several sign-in changes can overlap (sign-up, then join); only the latest one is published
let authSequence = 0;
async function publishAuthState(user) {
  const sequence = ++authSequence;
  const state = await resolveAuthState(user);
  if (sequence !== authSequence) return;
  authState = state;
  authListeners.forEach(cb => cb(authState));
}

onAuthStateChanged(auth, user => { publishAuthState(user); });

// ---------------------------------------------------------------------------
// Live data
// ---------------------------------------------------------------------------

// One trainee's profile, 20 day records and assessment. cb gets { profile, days, assessment, fromServer }.
function watchTrainee(uid, cb) {
  const state = { profile: null, days: {}, assessment: {}, loaded: { profile: false, days: false, assessment: false } };
  const emit = (fromServer) => {
    if (state.loaded.profile && state.loaded.days && state.loaded.assessment) {
      cb({ profile: state.profile, days: state.days, assessment: state.assessment, fromServer });
    }
  };
  const onError = err => console.warn('Live update stopped:', err);
  const unsubs = [
    onSnapshot(doc(db, 'trainees', uid), snap => {
      state.profile = snap.exists() ? toPlain(snap.data()) : null;
      state.loaded.profile = true;
      emit(!snap.metadata.hasPendingWrites);
    }, onError),
    onSnapshot(collection(db, 'trainees', uid, 'days'), snap => {
      const days = {};
      snap.forEach(d => { days[d.id] = toPlain(d.data()); });
      state.days = days;
      state.loaded.days = true;
      emit(!snap.metadata.hasPendingWrites);
    }, onError),
    onSnapshot(doc(db, 'assessments', uid), snap => {
      state.assessment = snap.exists() ? toPlain(snap.data()) : {};
      state.loaded.assessment = true;
      emit(!snap.metadata.hasPendingWrites);
    }, onError)
  ];
  return () => unsubs.forEach(u => u());
}

// Every trainee in the cohort (trainer only). cb gets { trainees: [{ id, profile, days, assessment }], fromServer }.
function watchCohort(cb) {
  const state = { profiles: {}, days: {}, assessments: {}, examResults: {}, loaded: 0 };
  const emit = (fromServer) => {
    if (state.loaded < 4) return;
    const trainees = Object.entries(state.profiles).map(([id, profile]) => {
      const assessment = { ...(state.assessments[id] || {}) };
      // The trainer sees which final exam answers were wrong; trainees only see their score
      if (assessment.finalExam && state.examResults[id]) {
        assessment.finalExam = { ...assessment.finalExam, ...state.examResults[id] };
      }
      return { id, profile, days: state.days[id] || {}, assessment };
    });
    cb({ trainees, fromServer });
  };
  const onError = err => console.warn('Live update stopped:', err);
  const firstLoad = new Set();
  const markLoaded = key => { if (!firstLoad.has(key)) { firstLoad.add(key); state.loaded++; } };
  const unsubs = [
    onSnapshot(collection(db, 'trainees'), snap => {
      const profiles = {};
      snap.forEach(d => { profiles[d.id] = toPlain(d.data()); });
      state.profiles = profiles;
      markLoaded('profiles');
      emit(!snap.metadata.hasPendingWrites);
    }, onError),
    onSnapshot(collectionGroup(db, 'days'), snap => {
      const days = {};
      snap.forEach(d => {
        const uid = d.ref.parent.parent.id;
        (days[uid] = days[uid] || {})[d.id] = toPlain(d.data());
      });
      state.days = days;
      markLoaded('days');
      emit(!snap.metadata.hasPendingWrites);
    }, onError),
    onSnapshot(collection(db, 'assessments'), snap => {
      const assessments = {};
      snap.forEach(d => { assessments[d.id] = toPlain(d.data()); });
      state.assessments = assessments;
      markLoaded('assessments');
      emit(!snap.metadata.hasPendingWrites);
    }, onError),
    onSnapshot(collection(db, 'examResults'), snap => {
      const examResults = {};
      snap.forEach(d => { examResults[d.id] = toPlain(d.data()); });
      state.examResults = examResults;
      markLoaded('examResults');
      emit(!snap.metadata.hasPendingWrites);
    }, onError)
  ];
  return () => unsubs.forEach(u => u());
}

// Cohort settings everyone can read, plus the private settings for a trainer
function watchConfig(includePrivate, cb) {
  const state = { cohort: {}, private: {} };
  const unsubs = [
    onSnapshot(doc(db, 'config', 'cohort'), snap => {
      state.cohort = snap.exists() ? toPlain(snap.data()) : {};
      cb({ ...state });
    }, err => console.warn('Settings update stopped:', err))
  ];
  if (includePrivate) {
    unsubs.push(onSnapshot(doc(db, 'config', 'private'), snap => {
      state.private = snap.exists() ? toPlain(snap.data()) : {};
      cb({ ...state });
    }, err => console.warn('Settings update stopped:', err)));
  }
  return () => unsubs.forEach(u => u());
}

function watchCourseDays(cb) {
  return onSnapshot(collection(db, 'courseDays'), snap => {
    const days = {};
    snap.forEach(d => { days[d.id] = toPlain(d.data()); });
    cb(days);
  }, err => console.warn('Course content update stopped:', err));
}

// ---------------------------------------------------------------------------
// Course files (decks, slide images, standards, handouts, recording) in Storage under course/<path>
// ---------------------------------------------------------------------------
const COURSE_PREFIX = 'course/';
const courseUrlCache = new Map();

// Signed-in cohort members get a link to the file; null when it has not been uploaded.
// On localhost the files are served straight from the project folder.
async function courseFileUrl(path) {
  const clean = String(path || '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (isLocal) return encodeURI(clean);
  if (courseUrlCache.has(clean)) return courseUrlCache.get(clean);
  const pending = getDownloadURL(ref(storage, COURSE_PREFIX + clean)).catch(err => {
    courseUrlCache.delete(clean);
    if (err && err.code === 'storage/object-not-found') return null;
    if (err && err.code === 'storage/unauthorized') throw new Error('Sign in to open course files.');
    throw friendlyError(err);
  });
  courseUrlCache.set(clean, pending);
  return pending;
}

const CONTENT_TYPES = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  mp4: 'video/mp4',
  html: 'text/html',
  txt: 'text/plain'
};

// Admin only: uploads one course file to course/<path>
function uploadCourseFile(path, file, onProgress) {
  const ext = String(path).split('.').pop().toLowerCase();
  const metadata = {
    contentType: CONTENT_TYPES[ext] || file.type || 'application/octet-stream',
    cacheControl: 'private, max-age=86400'
  };
  const task = uploadBytesResumable(ref(storage, COURSE_PREFIX + path), file, metadata);
  return new Promise((resolve, reject) => {
    task.on('state_changed',
      snap => onProgress && onProgress(snap.bytesTransferred / Math.max(1, snap.totalBytes)),
      err => reject(err.code === 'storage/unauthorized' ? new Error('Only the admin can upload course files.') : friendlyError(err)),
      () => { courseUrlCache.delete(path); resolve({ path, size: file.size }); });
  });
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------
window.TMDCloud = {
  isLocal,
  NOW,

  onAuthChange(cb) {
    authListeners.add(cb);
    if (authState) cb(authState);
    return () => authListeners.delete(cb);
  },
  // Re-checks the role, e.g. after the trainer verifies their email (the token must be refreshed to show it)
  async refreshAuth() {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
    }
    await publishAuthState(auth.currentUser);
    return authState;
  },

  signIn: (email, password) => guard(signInWithEmailAndPassword(auth, email.trim(), password)),
  async createAccount({ email, password, name }) {
    const cred = await guard(createUserWithEmailAndPassword(auth, email.trim(), password));
    await updateProfile(cred.user, { displayName: name }).catch(() => {});
    await sendEmailVerification(cred.user).catch(() => {});
    return cred.user;
  },
  async joinCohort(details) {
    const res = await fns.joinCohort(details);
    await auth.currentUser.getIdToken(true);
    await publishAuthState(auth.currentUser);
    return res;
  },
  resetPassword: email => guard(sendPasswordResetEmail(auth, email.trim())),
  resendVerification: () => guard(sendEmailVerification(auth.currentUser)),
  signOut: () => guard(signOut(auth)),

  watchTrainee,
  watchCohort,
  watchConfig,
  watchCourseDays,

  updateTrainee: (uid, patch) => guard(updateDoc(doc(db, 'trainees', uid), prepareWrite(patch))),
  updateAssessment: (uid, patch) => guard(setDoc(doc(db, 'assessments', uid), prepareWrite(patch), { merge: true })),
  updateDay: (uid, day, patch) => guard(setDoc(doc(db, 'trainees', uid, 'days', String(day)), prepareWrite(patch), { merge: true })),
  addStudySeconds: (uid, seconds) => guard(updateDoc(doc(db, 'trainees', uid), {
    studySeconds: increment(seconds), lastActiveAt: serverTimestamp()
  })),
  recordLogin: uid => guard(updateDoc(doc(db, 'trainees', uid), {
    loginCount: increment(1), lastLoginAt: serverTimestamp(), lastActiveAt: serverTimestamp()
  })),
  logActivity: (uid, type, text) => guard(addDoc(collection(db, 'trainees', uid, 'activity'), {
    ts: serverTimestamp(), type: String(type).slice(0, 20), text: String(text).slice(0, 500)
  })),
  async loadActivity(uid, max = 120) {
    const snap = await guard(getDocs(query(collection(db, 'trainees', uid, 'activity'), orderBy('ts', 'desc'), limit(max))));
    return snap.docs.map(d => toPlain(d.data()));
  },

  saveCohortConfig: patch => guard(setDoc(doc(db, 'config', 'cohort'), prepareWrite(patch), { merge: true })),
  savePrivateConfig: patch => guard(setDoc(doc(db, 'config', 'private'), prepareWrite(patch), { merge: true })),
  async getTrainerProfile(uid) {
    const snap = await guard(getDoc(doc(db, 'trainers', uid)));
    return snap.exists() ? toPlain(snap.data()) : {};
  },
  saveTrainerProfile: (uid, patch) => guard(updateDoc(doc(db, 'trainers', uid), { ...prepareWrite(patch), updatedAt: serverTimestamp() })),

  async getQuizBank(id) {
    const snap = await guard(getDoc(doc(db, 'quizBank', String(id))));
    return snap.exists() ? toPlain(snap.data()) : null;
  },
  // Marking guides (trainer only): criteria, model answer and the shared comment bank for one day
  async getMarkingGuide(day) {
    const snap = await guard(getDoc(doc(db, 'markingGuides', String(day))));
    return snap.exists() ? toPlain(snap.data()) : null;
  },
  saveMarkingGuide: (day, data) => guard(setDoc(doc(db, 'markingGuides', String(day)), prepareWrite(data), { merge: true })),
  addToCommentBank: (day, text) => guard(setDoc(doc(db, 'markingGuides', String(day)), { commentBank: arrayUnion(String(text)) }, { merge: true })),
  saveQuizBank: (id, data) => guard(setDoc(doc(db, 'quizBank', String(id)), prepareWrite(data))),
  saveCourseDay: (day, data) => guard(setDoc(doc(db, 'courseDays', String(day)), prepareWrite(data), { merge: true })),
  // Writes course content in batches (each batch holds at most 500 writes)
  async importCourseContent(entries) {
    for (let i = 0; i < entries.length; i += 400) {
      const batch = writeBatch(db);
      entries.slice(i, i + 400).forEach(({ path, data, merge }) => {
        batch.set(doc(db, path), prepareWrite(data), merge ? { merge: true } : {});
      });
      await guard(batch.commit());
    }
  },

  startDailyQuiz: day => fns.startDailyQuiz({ day }),
  submitDailyQuiz: (attemptId, answers) => fns.submitDailyQuiz({ attemptId, answers }),
  submitAssignment: (day, payload) => fns.submitAssignment({ day, ...payload }),
  submitFinalExam: answers => fns.submitFinalExam({ answers }),
  adminListAccounts: () => fns.adminListAccounts({}),
  adminUpdateAccount: (uid, patch) => fns.adminUpdateAccount({ uid, ...patch }),
  adminSetTrainer: (email, trainer) => fns.adminSetTrainer({ email, trainer }),

  courseFileUrl,
  uploadCourseFile,
  async getCourseFiles() {
    const snap = await guard(getDoc(doc(db, 'config', 'courseFiles')));
    return snap.exists() ? toPlain(snap.data()) : {};
  },
  // files: { "<path>": size } for everything uploaded so far
  // Small generic helpers for the add-on modules (live class, attendance, Q&A, certificate)
  watchDoc: (path, cb) => onSnapshot(doc(db, ...path.split('/')),
    snap => cb(snap.exists() ? toPlain(snap.data()) : null), err => console.warn('Watch stopped:', path, err)),
  watchQuery: (collPath, cb, opts = {}) => {
    const parts = [collection(db, ...collPath.split('/'))];
    if (opts.where) parts.push(where(...opts.where));
    if (opts.orderBy) parts.push(orderBy(...[].concat(opts.orderBy)));
    if (opts.limit) parts.push(limit(opts.limit));
    return onSnapshot(query(...parts), snap => cb(snap.docs.map(d => ({ id: d.id, ...toPlain(d.data()) }))),
      err => console.warn('Watch stopped:', collPath, err));
  },
  getDocData: async path => {
    const snap = await guard(getDoc(doc(db, ...path.split('/'))));
    return snap.exists() ? toPlain(snap.data()) : null;
  },
  setDocMerge: (path, data) => guard(setDoc(doc(db, ...path.split('/')), prepareWrite(data), { merge: true })),
  addDocTo: (collPath, data) => guard(addDoc(collection(db, ...collPath.split('/')), prepareWrite(data))),
  deleteDocAt: path => guard(deleteDoc(doc(db, ...path.split('/')))),
  checkIn: (day, code) => fns.checkIn({ day, code }),
  // Alerts for the signed-in person, newest first
  watchNotifications: (uid, cb) => onSnapshot(
    query(collection(db, 'notifications', uid, 'items'), orderBy('createdAt', 'desc'), limit(40)),
    snap => cb(snap.docs.map(d => ({ id: d.id, ...toPlain(d.data()) }))),
    err => console.warn('Alerts stopped:', err)),
  markNotificationRead: (uid, id) => guard(updateDoc(doc(db, 'notifications', uid, 'items', id), { read: true })),
  clearNotification: (uid, id) => guard(deleteDoc(doc(db, 'notifications', uid, 'items', id))),
  saveCourseFiles: files => guard(setDoc(doc(db, 'config', 'courseFiles'), { files, updatedAt: serverTimestamp() })),

  // Uploads one assignment file; resolves to the file record submitAssignment expects
  uploadAssignmentFile(uid, day, file, onProgress) {
    const safeName = file.name.replace(/[^\w.\- ]+/g, '_').slice(-120);
    const path = `assignments/${uid}/${day}/${Date.now()}_${safeName}`;
    const contentType = file.type || 'application/octet-stream';
    const task = uploadBytesResumable(ref(storage, path), file, { contentType });
    return new Promise((resolve, reject) => {
      task.on('state_changed',
        snap => onProgress && onProgress(snap.bytesTransferred / Math.max(1, snap.totalBytes)),
        err => reject(err.code === 'storage/unauthorized'
          ? new Error('That file type or size is not allowed (PDF, Word, PNG, JPG or DWG, under 25 MB).')
          : friendlyError(err)),
        () => resolve({ path, name: file.name, size: file.size, contentType }));
    });
  },
  fileUrl: path => guard(getDownloadURL(ref(storage, path)))
};

window.dispatchEvent(new Event('tmd-cloud-ready'));
